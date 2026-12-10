const bookingService = require("../services/bookingService");

exports.createBooking = async (req, res) => {
    const result = await bookingService.createBooking(
        req.body.eventId,
        req.body.quantity,
        req.user._id
    );
    return res.status(201).json(result);
};

exports.getMyBookings = async (req, res) => {
    const result = await bookingService.getMyBookings(req.user._id, req.query);
    return res.status(200).json(result);
};

exports.getBookingById = async (req, res) => {
    const result = await bookingService.getBookingById(req.params.id, req.user);
    return res.status(200).json(result);
};

exports.cancelBooking = async (req, res) => {
    const cancelled = await bookingService.cancelBooking(
        req.params.id,
        req.user,
        req.body?.reason
    );
    return res.status(200).json({
        message: "Reservación cancelada exitosamente",
        booking: cancelled,
    });
};

exports.getEventBookings = async (req, res) => {
    const result = await bookingService.getEventBookings(
        req.params.eventId,
        req.user,
        req.query
    );
    return res.status(200).json(result);
};