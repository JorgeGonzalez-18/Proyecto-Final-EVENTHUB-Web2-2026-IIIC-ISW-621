const User = require("../models/User");
const Event = require("../models/Event");
const Booking = require("../models/Booking");
const Category = require("../models/Category");
const Review = require("../models/Review");
const { paginate } = require("../middlewares/queryHelper");
const { createError } = require("../middlewares/errorHandler");

const listUsers = async (query) => {
    const baseFilter = {};
    if (query.role && ["admin", "organizer", "attendee"].includes(query.role)) {
        baseFilter.role = query.role;
    }

    return await paginate(User, query, {
        baseFilter,
        searchFields: ["name", "email"],
        allowedSort: ["name", "email", "role", "createdAt"],
        defaultSort: { createdAt: -1 },
    });
};

const getUserById = async (userId) => {
    const user = await User.findById(userId);
    if (!user) {
        throw createError(404, "Usuario no encontrado");
    }

    const [eventsCount, bookingsCount] = await Promise.all([
        Event.countDocuments({ organizer: user._id }),
        Booking.countDocuments({ user: user._id }),
    ]);

    return {
        user,
        activity: {
            eventsCreated: eventsCount,
            bookingsMade: bookingsCount,
        },
    };
};

const updateUserRole = async (currentAdminId, targetUserId, newRole) => {
    if (currentAdminId.toString() === targetUserId.toString() && newRole !== "admin") {
        throw createError(400, "No puedes quitarte tu propio rol de administrador");
    }

    const user = await User.findByIdAndUpdate(
        targetUserId,
        { role: newRole },
        { new: true, runValidators: true }
    );

    if (!user) {
        throw createError(404, "Usuario no encontrado");
    }

    return {
        message: `Rol actualizado a '${newRole}' correctamente`,
        user,
    };
};

const listAllBookings = async (query) => {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const filter = {};
    if (query.status && ["confirmed", "cancelled", "completed"].includes(query.status)) {
        filter.status = query.status;
    }

    const [data, total] = await Promise.all([
        Booking.find(filter)
            .populate("user", "name email role")
            .populate("event", "title date status location")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        Booking.countDocuments(filter),
    ]);

    return {
        data,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPrevPage: page > 1,
        },
    };
};

const getPlatformStats = async () => {
    const [usersByRole, eventsByStatus, bookingStats, totalCategories, totalReviews] =
        await Promise.all([
            User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
            Event.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
            Booking.aggregate([
                {
                    $group: {
                        _id: "$status",
                        count: { $sum: 1 },
                        tickets: { $sum: "$quantity" },
                        revenue: { $sum: "$totalPrice" },
                    },
                },
            ]),
            Category.countDocuments(),
            Review.countDocuments(),
        ]);

    const toMap = (arr) =>
        arr.reduce((acc, item) => {
            acc[item._id] = item.count;
            return acc;
        }, {});

    const userMap = toMap(usersByRole);
    const eventMap = toMap(eventsByStatus);

    let totalBookings = 0;
    let activeTickets = 0;
    let totalRevenue = 0;
    const bookingsByStatus = {};

    for (const item of bookingStats) {
        totalBookings += item.count;
        bookingsByStatus[item._id] = item.count;
        if (item._id === "confirmed" || item._id === "completed") {
            activeTickets += item.tickets;
            totalRevenue += item.revenue;
        }
    }

    return {
        users: {
            total: (userMap.admin || 0) + (userMap.organizer || 0) + (userMap.attendee || 0),
            admin: userMap.admin || 0,
            organizer: userMap.organizer || 0,
            attendee: userMap.attendee || 0,
        },
        events: {
            total:
                (eventMap.draft || 0) +
                (eventMap.published || 0) +
                (eventMap.cancelled || 0) +
                (eventMap.finished || 0),
            published: eventMap.published || 0,
            draft: eventMap.draft || 0,
            cancelled: eventMap.cancelled || 0,
            finished: eventMap.finished || 0,
        },
        bookings: {
            total: totalBookings,
            confirmed: bookingsByStatus.confirmed || 0,
            completed: bookingsByStatus.completed || 0,
            cancelled: bookingsByStatus.cancelled || 0,
            ticketsSold: activeTickets,
            totalRevenue,
        },
        categories: totalCategories,
        reviews: totalReviews,
    };
};

module.exports = {
    listUsers,
    getUserById,
    updateUserRole,
    listAllBookings,
    getPlatformStats,
};