const eventService = require("../services/eventService");
const { createError } = require("../middlewares/errorHandler");

// Helper temporal mientras se integra authMiddleware 
const getRequestUser = (req) => {
  if (req.user) return req.user;

  const userId = req.headers["x-user-id"];
  if (!userId) {
    throw createError(401, "Usuario no autenticado");
  }
  return {
    id: userId,
    role: req.headers["x-user-role"] || "organizer",
  };
};

exports.createEvent = async (req, res) => {
  const user = getRequestUser(req);
  const event = await eventService.createEvent(req.body, user.id);
  return res.status(201).json(event);
};

exports.getEvents = async (req, res) => {
  const result = await eventService.getEvents(req.query);
  return res.status(200).json(result);
};

exports.getEventById = async (req, res) => {
  const event = await eventService.getEventById(req.params.id);
  return res.status(200).json(event);
};

exports.getMyEvents = async (req, res) => {
  const user = getRequestUser(req);
  const result = await eventService.getOrganizerEvents(user.id, req.query);
  return res.status(200).json(result);
};

exports.updateEvent = async (req, res) => {
  const user = getRequestUser(req);
  const event = await eventService.updateEvent(req.params.id, req.body, user);
  return res.status(200).json(event);
};

exports.publishEvent = async (req, res) => {
  const user = getRequestUser(req);
  const event = await eventService.publishEvent(req.params.id, user);
  return res.status(200).json({ message: "Evento publicado exitosamente", event });
};

exports.cancelEvent = async (req, res) => {
  const user = getRequestUser(req);
  const event = await eventService.cancelEvent(req.params.id, user);
  return res.status(200).json({ message: "Evento cancelado exitosamente", event });
};

exports.uploadEventImages = async (req, res) => {
  const user = getRequestUser(req);
  const event = await eventService.uploadEventImages(req.params.id, req.files, user);
  return res.status(200).json({
    message: "Imágenes actualizadas exitosamente",
    coverImage: event.coverImage,
    gallery: event.gallery,
  });
};

exports.deleteEventImage = async (req, res) => {
  const user = getRequestUser(req);
  const result = await eventService.deleteEventImage(req.params.id, req.body.key, user);
  return res.status(200).json(result);
};