const mongoose = require("mongoose");
const Review = require("../models/Review");
const Event = require("../models/Event");
const { paginate } = require("../middlewares/queryHelper");
const { createError } = require("../middlewares/errorHandler");

// Recalcula averageRating y ratingsCount del evento usando agregación de MongoDB
const recalculateEventRating = async (eventId) => {
  const objectId = new mongoose.Types.ObjectId(eventId);

  const stats = await Review.aggregate([
    { $match: { event: objectId, isHidden: false } },
    {
      $group: {
        _id: "$event",
        averageRating: { $avg: "$rating" },
        ratingsCount: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    await Event.findByIdAndUpdate(eventId, {
      averageRating: Number(stats[0].averageRating.toFixed(2)),
      ratingsCount: stats[0].ratingsCount,
    });
  } else {
    await Event.findByIdAndUpdate(eventId, {
      averageRating: 0,
      ratingsCount: 0,
    });
  }
};

// Valida que el usuario tenga una reserva válida en el evento (se activa automáticamente con el modelo Booking de Alejandro)
const verifyUserAttendedEvent = async (eventId, userId) => {
  if (!mongoose.models.Booking) {
    // En el Commit 9 conectaremos directamente el modelo Booking cuando esté en main
    return true;
  }

  const Booking = mongoose.models.Booking;
  const booking = await Booking.findOne({
    event: eventId,
    user: userId,
    status: { $in: ["confirmed", "completed", "checked_in"] },
  });

  if (!booking) {
    throw createError(
      403,
      "Solo los usuarios con una reservación válida pueden calificar este evento"
    );
  }
  return true;
};

const createReview = async (eventId, data, user) => {
  const event = await Event.findById(eventId);
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  if (!["published", "finished"].includes(event.status)) {
    throw createError(400, "Solo se pueden calificar eventos publicados o finalizados");
  }

  if (event.organizer.toString() === user.id.toString()) {
    throw createError(403, "El organizador no puede calificar su propio evento");
  }

  await verifyUserAttendedEvent(eventId, user.id);

  const existingReview = await Review.findOne({ event: eventId, user: user.id });
  if (existingReview) {
    throw createError(409, "Ya has publicado una reseña para este evento");
  }

  const review = await Review.create({
    event: eventId,
    user: user.id,
    rating: data.rating,
    comment: data.comment,
  });

  await recalculateEventRating(eventId);

  return await review.populate("user", "name avatar");
};

const getEventReviews = async (eventId, queryParams, user = null) => {
  const event = await Event.findById(eventId);
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  const baseFilter = { event: eventId };

  // Los usuarios normales solo ven reseñas visibles; el admin puede pedir includeHidden=true
  if (!(user && user.role === "admin" && queryParams.includeHidden === "true")) {
    baseFilter.isHidden = false;
  }

  const paginated = await paginate(Review, queryParams, {
    baseFilter,
    allowedSort: ["rating", "createdAt"],
    defaultSort: { createdAt: -1 },
    populate: [{ path: "user", select: "name avatar" }],
  });

  return {
    ...paginated,
    summary: {
      averageRating: event.averageRating,
      ratingsCount: event.ratingsCount,
    },
  };
};

const updateReview = async (reviewId, data, user) => {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw createError(404, "Reseña no encontrada");
  }

  if (review.user.toString() !== user.id.toString()) {
    throw createError(403, "Solo puedes editar tus propias reseñas");
  }

  if (data.rating !== undefined) review.rating = data.rating;
  if (data.comment !== undefined) review.comment = data.comment;

  await review.save();
  await recalculateEventRating(review.event);

  return await review.populate("user", "name avatar");
};

const deleteReview = async (reviewId, user) => {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw createError(404, "Reseña no encontrada");
  }

  const isOwner = review.user.toString() === user.id.toString();
  const isAdmin = user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw createError(403, "No tienes permisos para eliminar esta reseña");
  }

  const eventId = review.event;
  await Review.findByIdAndDelete(reviewId);
  await recalculateEventRating(eventId);

  return { message: "Reseña eliminada exitosamente" };
};

const moderateReview = async (reviewId, isHidden, user) => {
  if (user.role !== "admin") {
    throw createError(403, "Solo los administradores pueden moderar reseñas");
  }

  const review = await Review.findById(reviewId);
  if (!review) {
    throw createError(404, "Reseña no encontrada");
  }

  review.isHidden = isHidden;
  await review.save();
  await recalculateEventRating(review.event);

  return {
    message: isHidden ? "Reseña ocultada por moderación" : "Reseña restaurada",
    review,
  };
};

module.exports = {
  createReview,
  getEventReviews,
  updateReview,
  deleteReview,
  moderateReview,
  recalculateEventRating,
};