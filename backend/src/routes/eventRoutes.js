const express = require("express");
const router = express.Router();
const eventController = require("../controllers/eventController");
const { validateRequest } = require("../middlewares/validateRequest");
const {
  createEventSchema,
  updateEventSchema,
  listEventsQuerySchema,   
} = require("../validators/eventValidator");

// IMPORTANTE: rutas específicas como /mine siempre van ANTES de /:id, tener en cuenta compañeros
router.get("/mine", eventController.getMyEvents);
router.get("/", validateRequest(listEventsQuerySchema), eventController.getEvents);
router.get("/:id", eventController.getEventById);

// Rutas de organizador / admin 
router.post("/", validateRequest(createEventSchema), eventController.createEvent);
router.put("/:id", validateRequest(updateEventSchema), eventController.updateEvent);
router.patch("/:id/publish", eventController.publishEvent);
router.patch("/:id/cancel", eventController.cancelEvent);

module.exports = router;