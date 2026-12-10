const { ObjectId } = require("mongodb");
const { getDb, uploadCsv, getDownloadUrl } = require("./lib/aws");
const { jsonResponse, isAuthorizedRequest, buildEventReport } = require("./lib/report");

// Lambda expuesta por API Gateway (POST /report).
// Recibe { eventId }, consulta MongoDB, genera un CSV, lo guarda en S3
// y devuelve una URL pre-firmada para descargarlo.
exports.handler = async (event) => {
    try {
        // 1. Solo el backend de EventHub (que conoce el secreto) puede invocarla
        if (!isAuthorizedRequest(event.headers, process.env.LAMBDA_SHARED_SECRET)) {
            return jsonResponse(401, { error: "No autorizado para invocar esta función" });
        }

        // 2. Parsear body de API Gateway
        let body;
        try {
            body = typeof event.body === "string" ? JSON.parse(event.body || "{}") : event.body || {};
        } catch {
            return jsonResponse(400, { error: "El cuerpo de la petición no es un JSON válido" });
        }

        const { eventId } = body;
        if (!eventId || !ObjectId.isValid(eventId)) {
            return jsonResponse(400, { error: "eventId inválido o faltante" });
        }

        // 3. Consultar información en MongoDB
        const db = await getDb();
        const eventObjId = new ObjectId(eventId);

        const eventDoc = await db.collection("events").findOne({ _id: eventObjId });
        if (!eventDoc) {
            return jsonResponse(404, { error: "Evento no encontrado" });
        }

        const bookings = await db
            .collection("bookings")
            .aggregate([
                { $match: { event: eventObjId } },
                {
                    $lookup: {
                        from: "users",
                        localField: "user",
                        foreignField: "_id",
                        as: "userInfo",
                    },
                },
                { $unwind: { path: "$userInfo", preserveNullAndEmptyArrays: true } },
                { $sort: { createdAt: -1 } },
            ])
            .toArray();

        // 4. Procesar métricas y construir el CSV
        const { csv, summary } = buildEventReport(eventDoc, bookings);

        // 5. Guardar reporte en Amazon S3
        const reportKey = `reports/events/${eventId}/${Date.now()}.csv`;
        await uploadCsv(reportKey, csv);

        // 6. URL temporal pre-firmada (15 minutos) para descarga segura
        const downloadUrl = await getDownloadUrl(reportKey, 900);

        return jsonResponse(200, {
            message: "Reporte generado exitosamente",
            reportKey,
            downloadUrl,
            summary,
        });
    } catch (err) {
        console.error("Error en Lambda de reportes:", err);
        return jsonResponse(500, { error: "Error interno generando reporte" });
    }
};
