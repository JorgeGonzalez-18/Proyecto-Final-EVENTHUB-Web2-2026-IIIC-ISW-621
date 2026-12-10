const express = require("express");
const router = express.Router();
const dashboardController = require("../controllers/dashboardController");
const { authenticate } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/roleMiddleware");

// Rutas protegidas del Dashboard del Organizador
router.get(
  "/organizer/summary",
  authenticate,
  authorize("organizer", "admin"),
  dashboardController.getOrganizerSummary
);
router.get(
  "/organizer/events/:eventId/stats",
  authenticate,
  authorize("organizer", "admin"),
  dashboardController.getEventStats
);
router.post(
  "/organizer/events/:eventId/report",
  authenticate,
  authorize("organizer", "admin"),
  dashboardController.generateEventReport
);
router.get(
  "/organizer/reports",
  authenticate,
  authorize("organizer", "admin"),
  dashboardController.listMyReports
);

module.exports = router;