const adminService = require("../services/adminService");

exports.getStats = async (req, res) => {
    const stats = await adminService.getPlatformStats();
    return res.status(200).json(stats);
};

exports.listUsers = async (req, res) => {
    const result = await adminService.listUsers(req.query);
    return res.status(200).json(result);
};

exports.getUserById = async (req, res) => {
    const result = await adminService.getUserById(req.params.id);
    return res.status(200).json(result);
};

exports.updateUserRole = async (req, res) => {
    const result = await adminService.updateUserRole(
        req.user._id,
        req.params.id,
        req.body.role
    );
    return res.status(200).json(result);
};

exports.listAllBookings = async (req, res) => {
    const result = await adminService.listAllBookings(req.query);
    return res.status(200).json(result);
};