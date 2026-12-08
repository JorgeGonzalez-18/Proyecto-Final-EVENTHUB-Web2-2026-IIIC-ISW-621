const express = require("express");
const router = express.Router();
const reviewController = require("../controllers/reviewController");
const { validateRequest } = require("../middlewares/validateRequest");
const {
  createReviewSchema,
  updateReviewSchema,
  moderateReviewSchema,
} = require("../validators/reviewValidator");

// Rutas por evento
router.get("/event/:eventId", reviewController.getEventReviews);
router.post("/event/:eventId", validateRequest(createReviewSchema), reviewController.createReview);

// Rutas sobre una reseña específica
router.put("/:id", validateRequest(updateReviewSchema), reviewController.updateReview);
router.delete("/:id", reviewController.deleteReview);
router.patch("/:id/moderate", validateRequest(moderateReviewSchema), reviewController.moderateReview);

module.exports = router;