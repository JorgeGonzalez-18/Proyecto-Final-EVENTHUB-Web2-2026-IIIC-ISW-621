const mongoose = require("mongoose");
const Event = require("../models/Event");
const Category = require("../models/Category");
const { paginate } = require("../middlewares/queryHelper");
const { createError } = require("../middlewares/errorHandler");
const { deleteFromS3, getPublicFileUrl } = require("../config/s3");
const bookingService = require("./bookingService");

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

const getEvents = async (queryParams) => {
  const baseFilter = { status: "published" };

  // 1. Filtro por categoría (acepta ObjectId o slug, ej: ?category=tecnologia)
  if (queryParams.category) {
    if (mongoose.Types.ObjectId.isValid(queryParams.category)) {
      baseFilter.category = queryParams.category;
    } else {
      const cat = await Category.findOne({
        slug: queryParams.category.toLowerCase().trim(),
        isActive: true,
      });
      if (!cat) {
        return {
          data: [],
          pagination: {
            total: 0,
            page: Math.max(1, parseInt(queryParams.page, 10) || 1),
            limit: Math.max(1, Math.min(100, parseInt(queryParams.limit, 10) || 10)),
            totalPages: 0,
            hasNextPage: false,
            hasPrevPage: false,
          },
        };
      }
      baseFilter.category = cat._id;
    }
  }

  // 2. Filtro por ubicación (búsqueda parcial sin importar mayúsculas)
  if (queryParams.location) {
    baseFilter.location = { $regex: queryParams.location.trim(), $options: "i" };
  }

  // 3. Filtro por rango de fechas o solo eventos próximos
  const dateFilter = {};
  if (queryParams.upcoming === "true") {
    dateFilter.$gte = new Date();
  }
  if (queryParams.startDate) {
    const start = new Date(queryParams.startDate);
    dateFilter.$gte = dateFilter.$gte && dateFilter.$gte > start ? dateFilter.$gte : start;
  }
  if (queryParams.endDate) {
    dateFilter.$lte = new Date(queryParams.endDate);
  }
  if (Object.keys(dateFilter).length > 0) {
    baseFilter.date = dateFilter;
  }

  // 4. Filtro por precio (gratis o rango min/max)
  if (queryParams.free === "true") {
    baseFilter.price = 0;
  } else {
    const priceFilter = {};
    if (queryParams.minPrice !== undefined) {
      priceFilter.$gte = Number(queryParams.minPrice);
    }
    if (queryParams.maxPrice !== undefined) {
      priceFilter.$lte = Number(queryParams.maxPrice);
    }
    if (Object.keys(priceFilter).length > 0) {
      baseFilter.price = priceFilter;
    }
  }

  // 5. Solo eventos con cupos disponibles
  if (queryParams.onlyAvailable === "true") {
    baseFilter.availableSpots = { $gt: 0 };
  }

  return await paginate(Event, queryParams, {
    baseFilter,
    allowedSort: ["date", "price", "title", "averageRating", "availableSpots", "createdAt"],
    defaultSort: { date: 1 },
    searchFields: ["title", "description", "location"],
    populate: [
      { path: "category", select: "name slug" },
      { path: "organizer", select: "name avatar" },
    ],
  });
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
    populate: [{ path: "category", select: "name slug" }],
  });
};

// Cambia la capacidad con una sola operación atómica.
// Se usa $inc sobre capacity y availableSpots con el mismo delta, de modo que las
// reservaciones que entren al mismo tiempo no se pierdan (un save() con el valor
// leído antes podría sobrescribir el descuento de otra reservación y causar sobreventa).
// El filtro exige que availableSpots + delta no quede negativo.
const updateCapacityAtomically = async (event, newCapacity) => {
  const delta = newCapacity - event.capacity;
  if (delta === 0) return;

  const updated = await Event.findOneAndUpdate(
    {
      _id: event._id,
      capacity: event.capacity,
      availableSpots: { $gte: -delta },
    },
    { $inc: { capacity: delta, availableSpots: delta } },
    { returnDocument: "after" }
  );

  if (updated) return;

  const fresh = await Event.findById(event._id).select("capacity availableSpots");
  if (fresh && fresh.capacity !== event.capacity) {
    throw createError(409, "La capacidad del evento cambió mientras se editaba, intente de nuevo");
  }
  const reservedSpots = fresh ? fresh.capacity - fresh.availableSpots : 0;
  throw createError(
    400,
    `La capacidad no puede ser menor a los espacios ya reservados (${reservedSpots})`
  );
};

const updateEvent = async (id, data, user) => {
  let event = await Event.findById(id);
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  assertOwnershipOrAdmin(event, user);

  if (["cancelled", "finished"].includes(event.status)) {
    throw createError(400, `No se puede editar un evento en estado "${event.status}"`);
  }

  // 1. Validaciones previas (no escriben nada)
  if (data.category) {
    const category = await Category.findById(data.category);
    if (!category || !category.isActive) {
      throw createError(404, "La categoría seleccionada no existe o está inactiva");
    }
  }

  if (data.date && new Date(data.date) <= new Date()) {
    throw createError(400, "La fecha del evento debe ser futura");
  }

  const effectiveDate = data.date ? new Date(data.date) : event.date;
  const effectiveEndDate =
    data.endDate !== undefined ? (data.endDate ? new Date(data.endDate) : null) : event.endDate;
  if (effectiveEndDate && effectiveEndDate < effectiveDate) {
    throw createError(400, "La fecha de finalización no puede ser anterior a la de inicio");
  }

  // 2. Capacidad: operación atómica independiente del resto de campos
  if (data.capacity !== undefined) {
    await updateCapacityAtomically(event, data.capacity);
    // Se recarga para que save() no reescriba capacity/availableSpots con valores viejos
    event = await Event.findById(id);
  }

  // 3. Resto de campos (save() solo envía los campos modificados)
  if (data.category) event.category = data.category;
  if (data.date) event.date = new Date(data.date);
  if (data.endDate !== undefined) {
    event.endDate = data.endDate ? new Date(data.endDate) : null;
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

  // Cambio de estado atómico: a partir de aquí ninguna reservación nueva puede
  // entrar, porque createBooking exige status "published" en el mismo filtro
  const cancelled = await Event.findOneAndUpdate(
    { _id: event._id, status: { $nin: ["cancelled", "finished"] } },
    { status: "cancelled" },
    { returnDocument: "after" }
  );
  if (!cancelled) {
    throw createError(409, "El evento cambió de estado mientras se cancelaba");
  }

  const { cancelledBookings } = await bookingService.cancelEventBookings(cancelled);

  const updated = await Event.findById(event._id);
  return { event: updated, cancelledBookings };
};

// Helper interno para limpiar archivos subidos a S3 si falla una validación
const cleanupUploadedFiles = async (files) => {
  if (!files) return;
  const allFiles = [
    ...(files.coverImage || []),
    ...(files.gallery || []),
  ];
  await Promise.allSettled(allFiles.map((file) => deleteFromS3(file.key)));
};

const uploadEventImages = async (id, files, user) => {
  const coverFiles = files?.coverImage || [];
  const galleryFiles = files?.gallery || [];

  if (coverFiles.length === 0 && galleryFiles.length === 0) {
    throw createError(400, "Debe subir al menos una imagen (coverImage o gallery)");
  }

  try {
    const event = await Event.findById(id);
    if (!event) {
      throw createError(404, "Evento no encontrado");
    }

    assertOwnershipOrAdmin(event, user);

    if (["cancelled", "finished"].includes(event.status)) {
      throw createError(400, `No se pueden modificar imágenes de un evento "${event.status}"`);
    }

    // Validar máximo de 8 imágenes en galería
    if (event.gallery.length + galleryFiles.length > 8) {
      throw createError(400, "La galería del evento no puede superar las 8 imágenes");
    }

    // Si se sube nueva portada, guardar referencia de la anterior para borrarla de S3
    const oldCoverKey = event.coverImage?.key || null;

    if (coverFiles.length > 0) {
      const cover = coverFiles[0];
      event.coverImage = {
        url: getPublicFileUrl(cover),
        key: cover.key,
      };
    }

    if (galleryFiles.length > 0) {
      const newGalleryImages = galleryFiles.map((file) => ({
        url: getPublicFileUrl(file),
        key: file.key,
      }));
      event.gallery.push(...newGalleryImages);
    }

    await event.save();

    // Eliminar la portada anterior de S3 solo después de guardar bien en MongoDB
    if (coverFiles.length > 0 && oldCoverKey) {
      await deleteFromS3(oldCoverKey).catch(() => {});
    }

    return event;
  } catch (error) {
    await cleanupUploadedFiles(files);
    throw error;
  }
};

const deleteEventImage = async (id, imageKey, user) => {
  if (!imageKey) {
    throw createError(400, "Debe indicar el campo 'key' de la imagen a eliminar");
  }

  const event = await Event.findById(id);
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  assertOwnershipOrAdmin(event, user);

  let found = false;

  if (event.coverImage && event.coverImage.key === imageKey) {
    event.coverImage = null;
    found = true;
  } else {
    const initialLength = event.gallery.length;
    event.gallery = event.gallery.filter((img) => img.key !== imageKey);
    if (event.gallery.length < initialLength) {
      found = true;
    }
  }

  if (!found) {
    throw createError(404, "Imagen no encontrada en este evento");
  }

  await deleteFromS3(imageKey);
  await event.save();

  return {
    message: "Imagen eliminada exitosamente",
    coverImage: event.coverImage,
    gallery: event.gallery,
  };
};

module.exports = {
  createEvent,
  getEvents,
  getEventById,
  getOrganizerEvents,
  updateEvent,
  publishEvent,
  cancelEvent,
  uploadEventImages,
  deleteEventImage,
};