const reviewService = require("../services/reviewService");

exports.createReview = async (req, res) => {
  const review = await reviewService.createReview(req.params.eventId, req.body, req.user);
  return res.status(201).json(review);
};

exports.getEventReviews = async (req, res) => {
  const result = await reviewService.getEventReviews(req.params.eventId, req.query, req.user || null);
  return res.status(200).json(result);
};

exports.updateReview = async (req, res) => {
  const review = await reviewService.updateReview(req.params.id, req.body, req.user);
  return res.status(200).json(review);
};

exports.deleteReview = async (req, res) => {
  const result = await reviewService.deleteReview(req.params.id, req.user);
  return res.status(200).json(result);
};

exports.moderateReview = async (req, res) => {
  const result = await reviewService.moderateReview(req.params.id, req.body.isHidden, req.user);
  return res.status(200).json(result);
};