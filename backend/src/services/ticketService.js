const mongoose = require("mongoose");
const QRCode = require("qrcode");
const Ticket = require("../models/Ticket");
const { paginate } = require("../middlewares/queryHelper");
const { createError } = require("../middlewares/errorHandler");
const { verifyTicketCode } = require("../utils/ticketCode");

// Si el evento no tiene endDate, las entradas sirven hasta 12 horas después del inicio
// (mismo criterio que usa el cron diario para marcar eventos como finalizados)
const DEFAULT_EVENT_DURATION_HOURS = 12;

const getMyTickets = async (userId, queryParams) => {
    const baseFilter = { user: userId };
    if (queryParams.status && ["valid", "used", "cancelled"].includes(queryParams.status)) {
        baseFilter.status = queryParams.status;
    }

    return await paginate(Ticket, queryParams, {
        baseFilter,
        defaultSort: { createdAt: -1 },
        allowedSort: ["createdAt", "status"],
        populate: {
            path: "event",
            select: "title date endDate location coverImage status",
        },
    });
};

const getTicketById = async (ticketId, user) => {
    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
        throw createError(404, "Entrada no encontrada");
    }

    const ticket = await Ticket.findById(ticketId)
        .populate("event", "title date endDate location coverImage status organizer")
        .populate("user", "name email");

    if (!ticket) {
        throw createError(404, "Entrada no encontrada");
    }

    const userId = user._id.toString();
    const isOwner = ticket.user._id.toString() === userId;
    const isOrganizer =
        Boolean(ticket.event) && ticket.event.organizer.toString() === userId;
    const isAdmin = user.role === "admin";

    if (!isOwner && !isOrganizer && !isAdmin) {
        throw createError(403, "No tiene permisos para ver esta entrada");
    }

    // Generamos la imagen QR en base64 lista para renderizar o descargar en el frontend
    const qrDataUrl = await QRCode.toDataURL(ticket.code, {
        width: 280,
        margin: 2,
    });

    return { ticket, qrDataUrl };
};

const validateTicket = async (code, validatorUser) => {
    // 1. Verificación criptográfica HMAC sin consultar BD si el código fue alterado
    if (!verifyTicketCode(code)) {
        throw createError(400, "Código QR inválido o adulterado");
    }

    // 2. Buscar entrada y evento asociado
    const ticket = await Ticket.findOne({ code }).populate(
        "event",
        "title date endDate organizer status"
    );

    if (!ticket || !ticket.event) {
        throw createError(404, "Entrada no encontrada en el sistema");
    }

    // 3. Verificar que quien escanea sea el organizador del evento o un administrador
    const isOrganizer =
        ticket.event &&
        ticket.event.organizer.toString() === validatorUser._id.toString();
    if (!isOrganizer && validatorUser.role !== "admin") {
        throw createError(
            403,
            "No tiene permisos para validar entradas de este evento"
        );
    }

    if (ticket.event.status === "cancelled") {
        throw createError(400, "El evento fue cancelado; la entrada no es válida");
    }

    // Una entrada solo sirve mientras el evento no haya terminado
    const eventEnd =
        ticket.event.endDate ||
        new Date(ticket.event.date.getTime() + DEFAULT_EVENT_DURATION_HOURS * 60 * 60 * 1000);
    if (ticket.event.status === "finished" || eventEnd < new Date()) {
        throw createError(400, "El evento ya finalizó; la entrada no puede utilizarse");
    }

    // 4. Actualización atómica: solo pasa a 'used' si actualmente está 'valid'
    const updatedTicket = await Ticket.findOneAndUpdate(
        { _id: ticket._id, status: "valid" },
        {
            status: "used",
            usedAt: new Date(),
            validatedBy: validatorUser._id,
        },
        { returnDocument: "after" }
    )
        .populate("event", "title date location")
        .populate("user", "name email");

    if (!updatedTicket) {
        if (ticket.status === "used") {
            throw createError(
                409,
                `Esta entrada ya fue utilizada el ${ticket.usedAt.toLocaleString()}`
            );
        }
        throw createError(400, "Esta entrada fue cancelada y no puede utilizarse");
    }

    return {
        valid: true,
        message: "Entrada validada exitosamente",
        ticket: updatedTicket,
    };
};

module.exports = {
    getMyTickets,
    getTicketById,
    validateTicket,
};