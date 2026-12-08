const dashboardService = require("../services/dashboardService");
const { createError } = require("../middlewares/errorHandler");

// Helper temporal mientras se integra authMiddleware
const getRequestUser = (req) => {
  if (req.user) return req.user;

  const userId = req.headers["x-user-id"];
  if (!userId) {
    throw createError(401, "Usuario no autenticado");
  }
  return {
    id: userId,
    role: req.headers["x-user-role"] || "organizer",
  };
};

exports.getOrganizerSummary = async (req, res) => {
  const user = getRequestUser(req);
  const summary = await dashboardService.getOrganizerSummary(user.id);
  return res.status(200).json(summary);
};

exports.getEventStats = async (req, res) => {
  const user = getRequestUser(req);
  const stats = await dashboardService.getEventStats(req.params.eventId, user);
  return res.status(200).json(stats);
};