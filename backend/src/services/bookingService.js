const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Ticket = require("../models/Ticket");
const Event = require("../models/Event");
const { paginate } = require("../middlewares/queryHelper");
const { createError } = require("../middlewares/errorHandler");
const { generateTicketCode } = require("../utils/ticketCode");
const User = require("../models/User");
const {
  sendBookingConfirmationEmail,
  sendBookingCancellationEmail,
  sendEventCancelledEmail,
} = require("./emailService");
// Un asistente no puede cancelar a menos de estas horas del inicio del evento
const CANCELLATION_DEADLINE_HOURS = 24;

const EVENT_SUMMARY_FIELDS = "title date endDate location coverImage price status organizer";

// Helper interno: ejecuta "work" dentro de una transacción de MongoDB.
// withTransaction confirma (commit) si todo sale bien, revierte (abort) si se lanza
// un error y REINTENTA automáticamente ante errores transitorios, como el
// WriteConflict que ocurre cuando dos reservaciones modifican el mismo evento a la vez.
const runInTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const assertValidId = (id, message = "Recurso no encontrado") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createError(404, message);
  }
};

// Helper interno: cuando el descuento atómico no encuentra el evento, averigua
// cuál regla falló para devolver un mensaje claro al usuario
const explainBookingRejection = async (eventId, userId, quantity, session) => {
  const event = await Event.findById(eventId).session(session);

  if (!event) {
    return createError(404, "Evento no encontrado");
  }
  if (event.status !== "published") {
    return createError(400, "El evento no está disponible para reservaciones");
  }
  if (event.date <= new Date()) {
    return createError(400, "El evento ya inició o finalizó");
  }
  if (event.organizer.toString() === userId.toString()) {
    return createError(403, "No puede reservar entradas para su propio evento");
  }
  return createError(
    409,
    event.availableSpots === 0
      ? "El evento está agotado"
      : `No hay suficientes espacios disponibles (quedan ${event.availableSpots})`
  );
};

// Crear una reservación.
// Control de concurrencia: el cupo se descuenta con UNA sola operación atómica
// (findOneAndUpdate) cuyo filtro exige availableSpots >= quantity. MongoDB evalúa
// el filtro y aplica el $inc sobre el documento de forma atómica, así que si dos
// usuarios piden el último espacio al mismo tiempo, solo uno encuentra el evento
// con cupo; el otro recibe null y se le rechaza. Nunca hay sobreventa.
// La transacción garantiza que el descuento, la reservación y las entradas se
// guardan juntos: si algo falla, el cupo descontado se revierte.
const createBooking = async (eventId, quantity, userId) => {
  assertValidId(eventId, "Evento no encontrado");

  try {
    const result = await runInTransaction(async (session) => {
      const now = new Date();

      // 1. Validar reglas y descontar cupos en una sola operación atómica
      const event = await Event.findOneAndUpdate(
        {
          _id: eventId,
          status: "published",
          date: { $gt: now },
          organizer: { $ne: userId },
          availableSpots: { $gte: quantity },
        },
        { $inc: { availableSpots: -quantity } },
        { returnDocument: "after", session }
      );

      if (!event) {
        throw await explainBookingRejection(eventId, userId, quantity, session);
      }

      // 2. Registrar la reservación con el precio vigente
      const [booking] = await Booking.create(
        [
          {
            user: userId,
            event: event._id,
            quantity,
            unitPrice: event.price,
            totalPrice: event.price * quantity,
          },
        ],
        { session }
      );

      // 3. Generar una entrada digital con código firmado por cada espacio
      const tickets = await Ticket.insertMany(
        Array.from({ length: quantity }, () => ({
          booking: booking._id,
          event: event._id,
          user: userId,
          code: generateTicketCode(),
        })),
        { session }
      );

      return { booking, tickets };
    });
    const [userDoc, eventDoc] = await Promise.all([
      User.findById(userId).select("name email"),
      Event.findById(eventId).select("title"),
    ]);
    if (userDoc && eventDoc && result.tickets.length > 0) {
      try {
        await sendBookingConfirmationEmail(userDoc, eventDoc, result.tickets[0].code);
      } catch (emailErr) {
        console.warn("No se pudo enviar correo de confirmación:", emailErr.message);
      }
    }

    return result;
  } catch (err) {
    // Índice único parcial (user + event con status "confirmed")
    if (err.code === 11000 && err.keyPattern && err.keyPattern.user && err.keyPattern.event) {
      throw createError(409, "Ya tiene una reservación activa para este evento");
    }
    throw err;
  }
};

// Cancelar una reservación y liberar sus cupos
const cancelBooking = async (bookingId, user, reason = null) => {
  assertValidId(bookingId, "Reservación no encontrada");

  const booking = await Booking.findById(bookingId).populate("event", "date status");
  if (!booking) {
    throw createError(404, "Reservación no encontrada");
  }

  const isOwner = booking.user.toString() === user.id.toString();
  const isAdmin = user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw createError(403, "No tiene permisos para cancelar esta reservación");
  }

  if (booking.status !== "confirmed") {
    throw createError(400, "Solo se pueden cancelar reservaciones confirmadas");
  }

  // Regla de negocio: el asistente no puede cancelar a menos de 24 h del evento
  // (el administrador sí puede, por ejemplo para atender un reclamo)
  const deadline = new Date(booking.event.date.getTime() - CANCELLATION_DEADLINE_HOURS * 60 * 60 * 1000);
  if (!isAdmin && new Date() > deadline) {
    throw createError(
      400,
      `No se puede cancelar a menos de ${CANCELLATION_DEADLINE_HOURS} horas del inicio del evento`
    );
  }

  const cancelled = await runInTransaction(async (session) => {
    // 1. Si alguna entrada ya se usó en puerta, la reservación no se puede cancelar
    const usedTickets = await Ticket.countDocuments({ booking: booking._id, status: "used" }).session(session);
    if (usedTickets > 0) {
      throw createError(400, "No se puede cancelar: una o más entradas ya fueron utilizadas");
    }

    // 2. Cambiar el estado de forma atómica: el filtro status "confirmed" evita que
    //    dos cancelaciones simultáneas liberen los cupos dos veces
    const cancelled = await Booking.findOneAndUpdate(
      { _id: booking._id, status: "confirmed" },
      { status: "cancelled", cancelledAt: new Date(), cancellationReason: reason },
      { returnDocument: "after", session }
    );
    if (!cancelled) {
      throw createError(409, "La reservación ya fue cancelada");
    }

    // 3. Invalidar las entradas
    await Ticket.updateMany(
      { booking: booking._id, status: "valid" },
      { status: "cancelled" },
      { session }
    );

    // 4. Liberar los cupos en el evento
    await Event.updateOne(
      { _id: booking.event._id },
      { $inc: { availableSpots: cancelled.quantity } },
      { session }
    );

    return cancelled;
  });
  const [userDoc, eventDoc] = await Promise.all([
    User.findById(booking.user).select("name email"),
    Event.findById(booking.event._id).select("title"),
  ]);
  if (userDoc && eventDoc) {
    try {
      await sendBookingCancellationEmail(userDoc, eventDoc);
    } catch (emailErr) {
      console.warn("No se pudo enviar correo de cancelación:", emailErr.message);
    }
  }

  return cancelled;
};

// Cuando el organizador cancela un evento: anula todas sus reservaciones confirmadas,
// invalida las entradas, devuelve los cupos y avisa a cada asistente.
// Cada reservación se cancela con su propio filtro atómico (status "confirmed"),
// así una cancelación simultánea del asistente no libera los cupos dos veces.
const cancelEventBookings = async (event, reason = "Evento cancelado por el organizador") => {
  const bookings = await Booking.find({ event: event._id, status: "confirmed" }).populate(
    "user",
    "name email"
  );

  const cancelledBookings = [];
  let releasedSpots = 0;

  for (const booking of bookings) {
    const cancelled = await Booking.findOneAndUpdate(
      { _id: booking._id, status: "confirmed" },
      { status: "cancelled", cancelledAt: new Date(), cancellationReason: reason },
      { returnDocument: "after" }
    );
    if (!cancelled) continue;

    releasedSpots += cancelled.quantity;
    cancelledBookings.push(booking);
  }

  if (cancelledBookings.length > 0) {
    await Ticket.updateMany(
      { booking: { $in: cancelledBookings.map((b) => b._id) }, status: "valid" },
      { status: "cancelled" }
    );
    await Event.updateOne({ _id: event._id }, { $inc: { availableSpots: releasedSpots } });
  }

  await Promise.allSettled(
    cancelledBookings
      .filter((b) => b.user)
      .map((b) =>
        sendEventCancelledEmail(b.user, event).catch((emailErr) => {
          console.warn("No se pudo enviar aviso de evento cancelado:", emailErr.message);
        })
      )
  );

  return { cancelledBookings: cancelledBookings.length, releasedSpots };
};

// Historial de reservaciones del asistente (paginado, filtro opcional por estado)
const getMyBookings = async (userId, queryParams) => {
  const baseFilter = { user: userId };
  if (queryParams.status) {
    baseFilter.status = queryParams.status;
  }

  return await paginate(Booking, queryParams, {
    baseFilter,
    defaultSort: { createdAt: -1 },
    allowedSort: ["createdAt", "totalPrice"],
    populate: { path: "event", select: EVENT_SUMMARY_FIELDS },
  });
};

// Detalle de una reservación con sus entradas.
// Pueden verla: el asistente dueño, el organizador del evento o un administrador.
const getBookingById = async (bookingId, user) => {
  assertValidId(bookingId, "Reservación no encontrada");

  // Los permisos se revisan con los ObjectId SIN popular: si el usuario o el
  // evento referenciado fue eliminado, populate devolvería null
  const booking = await Booking.findById(bookingId).populate("event", EVENT_SUMMARY_FIELDS);
  if (!booking) {
    throw createError(404, "Reservación no encontrada");
  }

  const userId = user.id.toString();
  const isOwner = booking.user.toString() === userId;
  const isOrganizer = Boolean(booking.event) && booking.event.organizer.toString() === userId;
  const isAdmin = user.role === "admin";
  if (!isOwner && !isOrganizer && !isAdmin) {
    throw createError(403, "No tiene permisos para ver esta reservación");
  }

  await booking.populate("user", "name email");
  const tickets = await Ticket.find({ booking: booking._id }).select("code status usedAt createdAt");
  return { booking, tickets };
};

// Reservaciones de un evento (solo su organizador o un administrador)
const getEventBookings = async (eventId, user, queryParams) => {
  assertValidId(eventId, "Evento no encontrado");

  const event = await Event.findById(eventId).select("organizer");
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  const isOwner = event.organizer.toString() === user.id.toString();
  if (!isOwner && user.role !== "admin") {
    throw createError(403, "No tiene permisos para ver las reservaciones de este evento");
  }

  const baseFilter = { event: event._id };
  if (queryParams.status) {
    baseFilter.status = queryParams.status;
  }

  return await paginate(Booking, queryParams, {
    baseFilter,
    defaultSort: { createdAt: -1 },
    allowedSort: ["createdAt", "quantity", "totalPrice"],
    populate: { path: "user", select: "name email avatar" },
  });
};

module.exports = {
  CANCELLATION_DEADLINE_HOURS,
  createBooking,
  cancelBooking,
  cancelEventBookings,
  getMyBookings,
  getBookingById,
  getEventBookings,
};
