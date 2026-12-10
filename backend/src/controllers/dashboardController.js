const dashboardService = require("../services/dashboardService");

exports.getOrganizerSummary = async (req, res) => {
  const summary = await dashboardService.getOrganizerSummary(req.user.id);
  return res.status(200).json(summary);
};

exports.getEventStats = async (req, res) => {
  const stats = await dashboardService.getEventStats(req.params.eventId, req.user);
  return res.status(200).json(stats);
};