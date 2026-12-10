const { MongoClient, ObjectId } = require("mongodb");
const { S3Client, PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const s3 = new S3Client({ region: process.env.AWS_REGION || "us-east-1" });

let cachedClient = null;
const getDb = async () => {
    if (!cachedClient) {
        cachedClient = new MongoClient(process.env.MONGODB_URI);
        await cachedClient.connect();
    }
    return cachedClient.db();
};

const escapeCsv = (val) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
};

exports.handler = async (event) => {
    try {
        // 1. Validar secreto compartido si está configurado
        const expectedSecret = process.env.LAMBDA_SHARED_SECRET;
        const headers = event.headers || {};
        const receivedSecret = headers["x-lambda-secret"] || headers["X-Lambda-Secret"];

        if (expectedSecret && receivedSecret !== expectedSecret) {
            return {
                statusCode: 401,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ error: "No autorizado para invocar esta función" }),
            };
        }

        // 2. Parsear body de API Gateway
        const body = typeof event.body === "string" ? JSON.parse(event.body || "{}") : event.body || {};
        const { eventId } = body;

        if (!eventId || !ObjectId.isValid(eventId)) {
            return {
                statusCode: 400,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ error: "eventId inválido o faltante" }),
            };
        }

        // 3. Consultar información en MongoDB
        const db = await getDb();
        const eventObjId = new ObjectId(eventId);

        const eventDoc = await db.collection("events").findOne({ _id: eventObjId });
        if (!eventDoc) {
            return {
                statusCode: 404,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ error: "Evento no encontrado" }),
            };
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

        // 4. Procesar métricas y construir CSV (con BOM UTF-8 para Excel)
        let confirmedCount = 0;
        let cancelledCount = 0;
        let ticketsSold = 0;
        let totalRevenue = 0;

        const rows = [
            ["Evento", "Ubicacion", "Capacidad", "Cupos Disponibles", "Estado"],
            [eventDoc.title, eventDoc.location, eventDoc.capacity, eventDoc.availableSpots, eventDoc.status],
            [],
            ["ID Reservacion", "Asistente", "Correo", "Cantidad", "Total", "Estado", "Fecha"],
        ];

        for (const b of bookings) {
            if (b.status === "confirmed" || b.status === "completed") {
                confirmedCount += 1;
                ticketsSold += b.quantity || 0;
                totalRevenue += b.totalPrice || 0;
            } else if (b.status === "cancelled") {
                cancelledCount += 1;
            }

            rows.push([
                b._id.toString(),
                b.userInfo?.name || "N/A",
                b.userInfo?.email || "N/A",
                b.quantity,
                b.totalPrice,
                b.status,
                b.createdAt ? new Date(b.createdAt).toISOString() : "",
            ]);
        }

        rows.push([]);
        rows.push(["Resumen", "Confirmadas", "Canceladas", "Entradas Vendidas", "Ingresos Totales"]);
        rows.push(["TOTALES", confirmedCount, cancelledCount, ticketsSold, totalRevenue]);

        const csvContent = "\uFEFF" + rows.map((r) => r.map(escapeCsv).join(",")).join("\n");

        // 5. Guardar reporte en Amazon S3
        const bucket = process.env.AWS_S3_BUCKET;
        const reportKey = `reports/event-${eventId}-${Date.now()}.csv`;

        await s3.send(
            new PutObjectCommand({
                Bucket: bucket,
                Key: reportKey,
                Body: Buffer.from(csvContent, "utf-8"),
                ContentType: "text/csv; charset=utf-8",
            })
        );

        // 6. Generar URL temporal pre-firmada (15 minutos) para descarga segura
        const downloadUrl = await getSignedUrl(
            s3,
            new GetObjectCommand({ Bucket: bucket, Key: reportKey }),
            { expiresIn: 900 }
        );

        return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: "Reporte generado exitosamente",
                reportKey,
                downloadUrl,
                summary: {
                    eventTitle: eventDoc.title,
                    confirmedBookings: confirmedCount,
                    cancelledBookings: cancelledCount,
                    ticketsSold,
                    totalRevenue,
                },
            }),
        };
    } catch (err) {
        console.error("Error en Lambda de reportes:", err);
        return {
            statusCode: 500,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ error: "Error interno generando reporte" }),
        };
    }
};