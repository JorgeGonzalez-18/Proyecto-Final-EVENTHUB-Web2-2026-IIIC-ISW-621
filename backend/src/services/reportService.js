const mongoose = require("mongoose");
const { ListObjectsV2Command, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const Event = require("../models/Event");
const { s3Client } = require("../config/s3");
const { createError } = require("../middlewares/errorHandler");

const LAMBDA_TIMEOUT_MS = 30 * 1000;
const DOWNLOAD_URL_EXPIRES_SECONDS = 15 * 60;

// Solicita a la Lambda (vía API Gateway) el reporte CSV de un evento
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
    const sharedSecret = process.env.LAMBDA_SHARED_SECRET;
    if (!lambdaUrl || !sharedSecret) {
        throw createError(
            500,
            "REPORTS_LAMBDA_URL o LAMBDA_SHARED_SECRET no están configuradas en las variables de entorno"
        );
    }

    let response;
    try {
        response = await fetch(lambdaUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-lambda-secret": sharedSecret,
            },
            body: JSON.stringify({ eventId: event._id.toString() }),
            signal: AbortSignal.timeout(LAMBDA_TIMEOUT_MS),
        });
    } catch (err) {
        throw createError(502, "No se pudo contactar el servicio de reportes");
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw createError(502, "Respuesta inválida del servicio de reportes");
    }

    if (!response.ok) {
        // Un 401 de la Lambda es un problema de configuración del servidor, no del usuario
        const isClientError = response.status >= 400 && response.status < 500 && response.status !== 401;
        throw createError(
            isClientError ? response.status : 502,
            data.error || "Error al generar el reporte en el servicio serverless"
        );
    }

    return data;
};

// Lista los reportes diarios que el cron guardó en S3 para el organizador,
// cada uno con una URL pre-firmada nueva (las del correo caducarían).
const listOrganizerReports = async (user, limit = 10) => {
    const bucket = process.env.AWS_S3_BUCKET;
    if (!bucket) {
        throw createError(500, "AWS_S3_BUCKET no está configurado en el servidor");
    }

    const prefix = `reports/organizers/${user._id.toString()}/`;
    const result = await s3Client.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix })
    );

    const objects = (result.Contents || [])
        .sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified))
        .slice(0, limit);

    const reports = await Promise.all(
        objects.map(async (obj) => ({
            key: obj.Key,
            fileName: obj.Key.slice(prefix.length),
            size: obj.Size,
            generatedAt: obj.LastModified,
            downloadUrl: await getSignedUrl(
                s3Client,
                new GetObjectCommand({ Bucket: bucket, Key: obj.Key }),
                { expiresIn: DOWNLOAD_URL_EXPIRES_SECONDS }
            ),
        }))
    );

    return { reports };
};

module.exports = { generateEventReport, listOrganizerReports };
