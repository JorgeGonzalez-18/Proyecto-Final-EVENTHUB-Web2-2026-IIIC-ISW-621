const dashboardService = require("../services/dashboardService");
const reportService = require("../services/reportService");

exports.generateEventReport = async (req, res) => {
  const result = await reportService.generateEventReport(
    req.params.eventId,
    req.user
  );
  return res.status(200).json(result);
};

exports.listMyReports = async (req, res) => {
  const result = await reportService.listOrganizerReports(req.user);
  return res.status(200).json(result);
};

exports.getOrganizerSummary = async (req, res) => {
  const summary = await dashboardService.getOrganizerSummary(req.user.id);
  return res.status(200).json(summary);
};

exports.getEventStats = async (req, res) => {
  const stats = await dashboardService.getEventStats(req.params.eventId, req.user);
  return res.status(200).json(stats);
};