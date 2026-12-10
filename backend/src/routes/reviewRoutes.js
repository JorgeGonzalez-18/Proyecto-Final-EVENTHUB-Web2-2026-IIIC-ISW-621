const express = require("express");
const router = express.Router();
const reviewController = require("../controllers/reviewController");
const { authenticate } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/roleMiddleware");
const { validateRequest } = require("../middlewares/validateRequest");
const {
  createReviewSchema,
  updateReviewSchema,
  moderateReviewSchema,
} = require("../validators/reviewValidator");

// Consulta pública de reseñas de un evento
router.get("/event/:eventId", reviewController.getEventReviews);

// Rutas protegidas para usuarios autenticados
router.post(
  "/event/:eventId",
  authenticate,
  validateRequest(createReviewSchema),
  reviewController.createReview
);
router.put(
  "/:id",
  authenticate,
  validateRequest(updateReviewSchema),
  reviewController.updateReview
);
router.delete("/:id", authenticate, reviewController.deleteReview);

// Moderación exclusiva para administradores
router.patch(
  "/:id/moderate",
  authenticate,
  authorize("admin"),
  validateRequest(moderateReviewSchema),
  reviewController.moderateReview
);

module.exports = router;