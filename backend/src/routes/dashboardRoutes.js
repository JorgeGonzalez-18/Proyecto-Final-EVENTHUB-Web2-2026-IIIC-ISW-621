const express = require("express");
const router = express.Router();
const dashboardController = require("../controllers/dashboardController");

// Rutas del Dashboard del Organizador
router.get("/organizer/summary", dashboardController.getOrganizerSummary);
router.get("/organizer/events/:eventId/stats", dashboardController.getEventStats);

module.exports = router;