const mongoose = require("mongoose");
const Event = require("../models/Event");
const Review = require("../models/Review");
const Booking = require("../models/Booking");
const { createError } = require("../middlewares/errorHandler");

const getOrganizerSummary = async (organizerId) => {
  if (!mongoose.Types.ObjectId.isValid(organizerId)) {
    throw createError(400, "ID de organizador inválido");
  }

  const orgObjectId = new mongoose.Types.ObjectId(organizerId);
  const now = new Date();

  // 1. Agregación principal de métricas globales y por estado
  const [summaryStats] = await Event.aggregate([
    { $match: { organizer: orgObjectId } },
    {
      $addFields: {
        reservedSpots: { $subtract: ["$capacity", "$availableSpots"] },
        estimatedRevenue: {
          $multiply: [{ $subtract: ["$capacity", "$availableSpots"] }, "$price"],
        },
        isActiveEvent: {
          $and: [{ $eq: ["$status", "published"] }, { $gte: ["$date", now] }],
        },
      },
    },
    {
      $group: {
        _id: null,
        totalEvents: { $sum: 1 },
        activeEvents: { $sum: { $cond: ["$isActiveEvent", 1, 0] } },
        draftEvents: { $sum: { $cond: [{ $eq: ["$status", "draft"] }, 1, 0] } },
        publishedEvents: { $sum: { $cond: [{ $eq: ["$status", "published"] }, 1, 0] } },
        cancelledEvents: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
        finishedEvents: { $sum: { $cond: [{ $eq: ["$status", "finished"] }, 1, 0] } },
        totalCapacity: { $sum: "$capacity" },
        totalAvailableSpots: { $sum: "$availableSpots" },
        totalReservedSpots: { $sum: "$reservedSpots" },
        totalEstimatedRevenue: { $sum: "$estimatedRevenue" },
        totalReviews: { $sum: "$ratingsCount" },
        weightedRatingSum: {
          $sum: { $multiply: ["$averageRating", "$ratingsCount"] },
        },
      },
    },
    {
      $project: {
        _id: 0,
        totalEvents: 1,
        activeEvents: 1,
        draftEvents: 1,
        publishedEvents: 1,
        cancelledEvents: 1,
        finishedEvents: 1,
        totalCapacity: 1,
        totalAvailableSpots: 1,
        totalReservedSpots: 1,
        totalEstimatedRevenue: { $round: ["$totalEstimatedRevenue", 2] },
        totalReviews: 1,
        occupancyPercentage: {
          $cond: [
            { $gt: ["$totalCapacity", 0] },
            {
              $round: [
                { $multiply: [{ $divide: ["$totalReservedSpots", "$totalCapacity"] }, 100] },
                2,
              ],
            },
            0,
          ],
        },
        averageRating: {
          $cond: [
            { $gt: ["$totalReviews", 0] },
            { $round: [{ $divide: ["$weightedRatingSum", "$totalReviews"] }, 2] },
            0,
          ],
        },
      },
    },
  ]);

  // 2. Próximos 5 eventos publicados con porcentaje de ocupación individual
  const upcomingEvents = await Event.aggregate([
    {
      $match: {
        organizer: orgObjectId,
        status: "published",
        date: { $gte: now },
      },
    },
    { $sort: { date: 1 } },
    { $limit: 5 },
    {
      $project: {
        title: 1,
        date: 1,
        location: 1,
        capacity: 1,
        availableSpots: 1,
        reservedSpots: { $subtract: ["$capacity", "$availableSpots"] },
        occupancyPercentage: {
          $cond: [
            { $gt: ["$capacity", 0] },
            {
              $round: [
                {
                  $multiply: [
                    { $divide: [{ $subtract: ["$capacity", "$availableSpots"] }, "$capacity"] },
                    100,
                  ],
                },
                2,
              ],
            },
            0,
          ],
        },
        averageRating: 1,
        ratingsCount: 1,
      },
    },
  ]);

  // 3. Estadísticas agrupadas por categoría (con $lookup)
  const byCategory = await Event.aggregate([
    { $match: { organizer: orgObjectId } },
    {
      $group: {
        _id: "$category",
        eventsCount: { $sum: 1 },
        totalCapacity: { $sum: "$capacity" },
        totalReservedSpots: {
          $sum: { $subtract: ["$capacity", "$availableSpots"] },
        },
      },
    },
    {
      $lookup: {
        from: "categories",
        localField: "_id",
        foreignField: "_id",
        as: "categoryInfo",
      },
    },
    {
      $unwind: {
        path: "$categoryInfo",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 0,
        categoryId: "$_id",
        categoryName: { $ifNull: ["$categoryInfo.name", "Sin categoría"] },
        eventsCount: 1,
        totalCapacity: 1,
        totalReservedSpots: 1,
        occupancyPercentage: {
          $cond: [
            { $gt: ["$totalCapacity", 0] },
            {
              $round: [
                { $multiply: [{ $divide: ["$totalReservedSpots", "$totalCapacity"] }, 100] },
                2,
              ],
            },
            0,
          ],
        },
      },
    },
    { $sort: { eventsCount: -1 } },
  ]);

  // 4. Estadísticas reales de reservaciones agrupadas por estado (desde Booking)
  const organizerEventIds = await Event.find({ organizer: orgObjectId }).distinct("_id");
  const bookingsSummary = await Booking.aggregate([
    { $match: { event: { $in: organizerEventIds } } },
    {
      $group: {
        _id: "$status",
        bookingsCount: { $sum: 1 },
        totalTickets: { $sum: "$quantity" },
        totalRevenue: { $sum: "$totalPrice" },
      },
    },
    {
      $project: {
        _id: 0,
        status: "$_id",
        bookingsCount: 1,
        totalTickets: 1,
        totalRevenue: { $round: ["$totalRevenue", 2] },
      },
    },
  ]);

  return {
    overview: summaryStats || {
      totalEvents: 0,
      activeEvents: 0,
      draftEvents: 0,
      publishedEvents: 0,
      cancelledEvents: 0,
      finishedEvents: 0,
      totalCapacity: 0,
      totalAvailableSpots: 0,
      totalReservedSpots: 0,
      totalEstimatedRevenue: 0,
      totalReviews: 0,
      occupancyPercentage: 0,
      averageRating: 0,
    },
    upcomingEvents,
    byCategory,
    bookingsSummary,
  };
};

const getEventStats = async (eventId, user) => {
  const event = await Event.findById(eventId).populate("category", "name slug");
  if (!event) {
    throw createError(404, "Evento no encontrado");
  }

  const isOwner = event.organizer.toString() === user.id.toString();
  const isAdmin = user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw createError(403, "No tienes permisos para consultar las estadísticas de este evento");
  }

  const reservedSpots = event.capacity - event.availableSpots;
  const occupancyPercentage =
    event.capacity > 0 ? Number(((reservedSpots / event.capacity) * 100).toFixed(2)) : 0;
  const estimatedRevenue = Number((reservedSpots * event.price).toFixed(2));

  // Distribución de calificaciones (cuántas de 1, 2, 3, 4 y 5 estrellas)
  const ratingBreakdown = await Review.aggregate([
    {
      $match: {
        event: new mongoose.Types.ObjectId(eventId),
        isHidden: false,
      },
    },
    {
      $group: {
        _id: "$rating",
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: -1 } },
    {
      $project: {
        _id: 0,
        rating: "$_id",
        count: 1,
      },
    },
  ]);

  return {
    event: {
      id: event._id,
      title: event.title,
      status: event.status,
      date: event.date,
      category: event.category,
    },
    metrics: {
      capacity: event.capacity,
      reservedSpots,
      availableSpots: event.availableSpots,
      occupancyPercentage,
      price: event.price,
      estimatedRevenue,
      averageRating: event.averageRating,
      ratingsCount: event.ratingsCount,
    },
    ratingBreakdown,
  };
};

module.exports = {
  getOrganizerSummary,
  getEventStats,
};