const mongoose = require("mongoose");
const Event = require("../models/Event");
const { createError } = require("../middlewares/errorHandler");

const generateEventReport = async (eventId, user) => {
    if (!mongoose.Types.ObjectId.isValid(eventId)) {
        throw createError(404, "Evento no encontrado");
    }

    const event = await Event.findById(eventId).select("organizer title");
    if (!event) {
        throw createError(404, "Evento no encontrado");
    }

    const isOwner = event.organizer.toString() === user._id.toString();
    if (!isOwner && user.role !== "admin") {
        throw createError(403, "No tiene permisos para generar reportes de este evento");
    }

    const lambdaUrl = process.env.REPORTS_LAMBDA_URL;
    if (!lambdaUrl) {
        throw createError(
            500,
            "REPORTS_LAMBDA_URL no está configurada en las variables de entorno"
        );
    }

    const response = await fetch(lambdaUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(process.env.LAMBDA_SHARED_SECRET && {
                "x-lambda-secret": process.env.LAMBDA_SHARED_SECRET,
            }),
        },
        body: JSON.stringify({ eventId: event._id.toString() }),
    });

    const data = await response.json();
    if (!response.ok) {
        throw createError(
            response.status >= 400 && response.status < 500 ? response.status : 502,
            data.error || "Error al generar el reporte en el servicio serverless"
        );
    }

    return data;
};

module.exports = { generateEventReport };