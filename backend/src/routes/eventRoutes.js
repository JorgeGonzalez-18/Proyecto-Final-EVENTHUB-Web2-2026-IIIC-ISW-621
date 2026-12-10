const express = require("express");
const router = express.Router();
const eventController = require("../controllers/eventController");
const { authenticate } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/roleMiddleware");
const { validateRequest } = require("../middlewares/validateRequest");
const {
  createEventSchema,
  updateEventSchema,
  listEventsQuerySchema,
} = require("../validators/eventValidator");
const { uploadEventImages } = require("../middlewares/uploadMiddleware");

// IMPORTANTE: rutas específicas como /mine siempre van ANTES de /:id
router.get("/mine", authenticate, authorize("organizer", "admin"), eventController.getMyEvents);
router.get("/", validateRequest(listEventsQuerySchema), eventController.getEvents);
router.get("/:id", eventController.getEventById);

// Rutas protegidas: organizador o administrador
router.post(
  "/",
  authenticate,
  authorize("organizer", "admin"),
  validateRequest(createEventSchema),
  eventController.createEvent
);
router.put(
  "/:id",
  authenticate,
  authorize("organizer", "admin"),
  validateRequest(updateEventSchema),
  eventController.updateEvent
);
router.patch(
  "/:id/publish",
  authenticate,
  authorize("organizer", "admin"),
  eventController.publishEvent
);
router.patch(
  "/:id/cancel",
  authenticate,
  authorize("organizer", "admin"),
  eventController.cancelEvent
);

// Gestión de imágenes del evento en Amazon S3
router.post(
  "/:id/images",
  authenticate,
  authorize("organizer", "admin"),
  uploadEventImages,
  eventController.uploadEventImages
);
router.delete(
  "/:id/images",
  authenticate,
  authorize("organizer", "admin"),
  eventController.deleteEventImage
);

module.exports = router;