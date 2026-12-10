const ticketService = require("../services/ticketService");

exports.getMyTickets = async (req, res) => {
    const result = await ticketService.getMyTickets(req.user._id, req.query);
    return res.status(200).json(result);
};

exports.getTicketById = async (req, res) => {
    const result = await ticketService.getTicketById(req.params.id, req.user);
    return res.status(200).json(result);
};

exports.validateTicket = async (req, res) => {
    const result = await ticketService.validateTicket(req.body.code, req.user);
    return res.status(200).json(result);
};