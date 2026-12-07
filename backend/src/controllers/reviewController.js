const reviewService = require("../services/reviewService");
const { createError } = require("../middlewares/errorHandler");

// Helper temporal mientras se integra authMiddleware 
const getRequestUser = (req, required = true) => {
  if (req.user) return req.user;

  const userId = req.headers["x-user-id"];
  if (!userId) {
    if (!required) return null;
    throw createError(401, "Usuario no autenticado");
  }
  return {
    id: userId,
    role: req.headers["x-user-role"] || "attendee",
  };
};

exports.createReview = async (req, res) => {
  const user = getRequestUser(req);
  const review = await reviewService.createReview(req.params.eventId, req.body, user);
  return res.status(201).json(review);
};

exports.getEventReviews = async (req, res) => {
  const user = getRequestUser(req, false);
  const result = await reviewService.getEventReviews(req.params.eventId, req.query, user);
  return res.status(200).json(result);
};

exports.updateReview = async (req, res) => {
  const user = getRequestUser(req);
  const review = await reviewService.updateReview(req.params.id, req.body, user);
  return res.status(200).json(review);
};

exports.deleteReview = async (req, res) => {
  const user = getRequestUser(req);
  const result = await reviewService.deleteReview(req.params.id, user);
  return res.status(200).json(result);
};

exports.moderateReview = async (req, res) => {
  const user = getRequestUser(req);
  const result = await reviewService.moderateReview(req.params.id, req.body.isHidden, user);
  return res.status(200).json(result);
};