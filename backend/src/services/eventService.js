const Event = require("../models/Event");
const Category = require("../models/Category");
const { paginate } = require("../middlewares/queryHelper");
const { createError } = require("../middlewares/errorHandler");

// Helper interno: verifica que el usuario sea el dueño del evento o administrador
const assertOwnershipOrAdmin = (event, user) => {
  const isOwner = event.organizer.toString() === user.id.toString();
  const isAdmin = user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw createError(403, "No tiene permisos para modificar este evento");
  }
};

const createEvent = async (data, organizerId) => {
  // 1. Verificar que la categoría exista y esté activa
  const category = await Category.findById(data.category);
  if (!category || !category.isActive) {
    throw createError(404, "La categoría seleccionada no existe o está inactiva");
  }

  // 2. Validar que la fecha sea futura
  const eventDate = new Date(data.date);
  if (eventDate <= new Date()) {
    throw createError(400, "La fecha del evento debe ser futura");
  }

  if (data.endDate && new Date(data.endDate) < eventDate) {
    throw createError(400, "La fecha de finalización no puede ser anterior a la de inicio");
  }

  // 3. Crear evento asignando el organizador y los cupos iniciales
  const event = await Event.create({
    ...data,
    date: eventDate,
    endDate: data.endDate ? new Date(data.endDate) : null,
    availableSpots: data.capacity,
    organizer: organizerId,
  });

  return await event.populate([
    { path: "category", select: "name slug" },
    { path: "organizer", select: "name email avatar" },
  ]);
};

const getEventById = async (id) => {
  const event = await Event.findById(id)
    .populate("category", "name slug")
    .populate("organizer", "name email avatar");

  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  return event;
};

const getOrganizerEvents = async (organizerId, queryParams) => {
  const baseFilter = { organizer: organizerId };

  if (queryParams.status) {
    baseFilter.status = queryParams.status;
  }

  return await paginate(Event, queryParams, {
    baseFilter,
    allowedSort: ["title", "date", "price", "capacity", "createdAt"],
    defaultSort: { createdAt: -1 },
    searchFields: ["title", "description", "location"],
  });
};

const updateEvent = async (id, data, user) => {
  const event = await Event.findById(id);
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  assertOwnershipOrAdmin(event, user);

  if (["cancelled", "finished"].includes(event.status)) {
    throw createError(400, `No se puede editar un evento en estado "${event.status}"`);
  }

  // Si cambia la categoría, validar que exista y esté activa
  if (data.category) {
    const category = await Category.findById(data.category);
    if (!category || !category.isActive) {
      throw createError(404, "La categoría seleccionada no existe o está inactiva");
    }
    event.category = data.category;
  }

  // Si cambia la fecha, validar que sea futura
  if (data.date) {
    const newDate = new Date(data.date);
    if (newDate <= new Date()) {
      throw createError(400, "La fecha del evento debe ser futura");
    }
    event.date = newDate;
  }

  if (data.endDate !== undefined) {
    event.endDate = data.endDate ? new Date(data.endDate) : null;
  }

  // Si cambia la capacidad, proteger los cupos ya reservados
  if (data.capacity !== undefined) {
    const reservedSpots = event.capacity - event.availableSpots;
    if (data.capacity < reservedSpots) {
      throw createError(
        400,
        `La capacidad no puede ser menor a los espacios ya reservados (${reservedSpots})`
      );
    }
    event.capacity = data.capacity;
    event.availableSpots = data.capacity - reservedSpots;
  }

  if (data.title !== undefined) event.title = data.title;
  if (data.description !== undefined) event.description = data.description;
  if (data.location !== undefined) event.location = data.location;
  if (data.price !== undefined) event.price = data.price;

  await event.save();

  return await event.populate([
    { path: "category", select: "name slug" },
    { path: "organizer", select: "name email avatar" },
  ]);
};

const publishEvent = async (id, user) => {
  const event = await Event.findById(id);
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  assertOwnershipOrAdmin(event, user);

  if (event.status !== "draft") {
    throw createError(400, `Solo se pueden publicar eventos en borrador (estado actual: "${event.status}")`);
  }

  if (event.date <= new Date()) {
    throw createError(400, "No se puede publicar un evento cuya fecha ya pasó");
  }

  event.status = "published";
  await event.save();
  return event;
};

const cancelEvent = async (id, user) => {
  const event = await Event.findById(id);
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  assertOwnershipOrAdmin(event, user);

  if (["cancelled", "finished"].includes(event.status)) {
    throw createError(400, `El evento ya está en estado "${event.status}"`);
  }

  event.status = "cancelled";
  await event.save();
  return event;
};

module.exports = {
  createEvent,
  getEventById,
  getOrganizerEvents,
  updateEvent,
  publishEvent,
  cancelEvent,
};