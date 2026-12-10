const eventService = require("../services/eventService");

exports.createEvent = async (req, res) => {
  const event = await eventService.createEvent(req.body, req.user.id);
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
  const result = await eventService.getOrganizerEvents(req.user.id, req.query);
  return res.status(200).json(result);
};

exports.updateEvent = async (req, res) => {
  const event = await eventService.updateEvent(req.params.id, req.body, req.user);
  return res.status(200).json(event);
};

exports.publishEvent = async (req, res) => {
  const event = await eventService.publishEvent(req.params.id, req.user);
  return res.status(200).json({ message: "Evento publicado exitosamente", event });
};

exports.cancelEvent = async (req, res) => {
  const { event, cancelledBookings } = await eventService.cancelEvent(req.params.id, req.user);
  return res
    .status(200)
    .json({ message: "Evento cancelado exitosamente", event, cancelledBookings });
};

exports.uploadEventImages = async (req, res) => {
  const event = await eventService.uploadEventImages(req.params.id, req.files, req.user);
  return res.status(200).json({
    message: "Imágenes actualizadas exitosamente",
    coverImage: event.coverImage,
    gallery: event.gallery,
  });
};

exports.deleteEventImage = async (req, res) => {
  const result = await eventService.deleteEventImage(req.params.id, req.body.key, req.user);
  return res.status(200).json(result);
};