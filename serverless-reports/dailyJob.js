const { getDb, uploadCsv, sendEmail } = require("./lib/aws");
const { HOUR_MS, buildOrganizerDailyReport } = require("./lib/report");

// Lambda programada con EventBridge Scheduler (todos los días a las 11:00 PM).
// No está expuesta por API Gateway: solo la invoca el scheduler.
// 1. Marca como "finished" los eventos que ya terminaron y completa sus reservaciones.
// 2. Envía recordatorios a los asistentes de eventos de las próximas 24 horas.
// 3. Genera el reporte diario de cada organizador, lo guarda en S3 y le avisa por correo.

const DEFAULT_EVENT_DURATION_HOURS = 12;

const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:3001").replace(/\/$/, "");

const finishPastEvents = async (db, now) => {
    const defaultCutoff = new Date(now.getTime() - DEFAULT_EVENT_DURATION_HOURS * HOUR_MS);

    const pastEvents = await db
        .collection("events")
        .find(
            {
                status: "published",
                $or: [
                    { endDate: { $ne: null, $lt: now } },
                    { endDate: null, date: { $lt: defaultCutoff } },
                ],
            },
            { projection: { _id: 1, organizer: 1 } }
        )
        .toArray();

    if (pastEvents.length === 0) {
        return { finishedEvents: [], completedBookings: 0 };
    }

    const ids = pastEvents.map((e) => e._id);

    await db
        .collection("events")
        .updateMany({ _id: { $in: ids }, status: "published" }, { $set: { status: "finished", updatedAt: now } });

    const bookingsResult = await db
        .collection("bookings")
        .updateMany(
            { event: { $in: ids }, status: "confirmed" },
            { $set: { status: "completed", updatedAt: now } }
        );

    return { finishedEvents: pastEvents, completedBookings: bookingsResult.modifiedCount };
};

const sendReminders = async (db, now) => {
    const in24h = new Date(now.getTime() + 24 * HOUR_MS);

    const upcoming = await db
        .collection("events")
        .find({ status: "published", date: { $gt: now, $lte: in24h } })
        .toArray();

    if (upcoming.length === 0) return { sent: 0, failed: 0 };

    const eventsById = new Map(upcoming.map((e) => [e._id.toString(), e]));

    const bookings = await db
        .collection("bookings")
        .aggregate([
            {
                $match: {
                    event: { $in: upcoming.map((e) => e._id) },
                    status: "confirmed",
                    reminderSentAt: null,
                },
            },
            { $lookup: { from: "users", localField: "user", foreignField: "_id", as: "userInfo" } },
            { $unwind: "$userInfo" },
        ])
        .toArray();

    let sent = 0;
    let failed = 0;

    for (const booking of bookings) {
        // Se marca antes de enviar: si el job corre dos veces a la vez, solo uno envía
        const claim = await db
            .collection("bookings")
            .updateOne({ _id: booking._id, reminderSentAt: null }, { $set: { reminderSentAt: now } });
        if (claim.modifiedCount === 0) continue;

        const ev = eventsById.get(booking.event.toString());
        const when = new Date(ev.date).toLocaleString("es-CR", { timeZone: "America/Costa_Rica" });

        try {
            await sendEmail({
                to: booking.userInfo.email,
                subject: `Recordatorio: ${ev.title} es mañana - EventHub`,
                html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
                  <h2 style="color: #2563eb;">¡Tu evento se acerca!</h2>
                  <p style="color: #4b5563;">Hola ${booking.userInfo.name}, te recordamos que <strong>${ev.title}</strong> es el <strong>${when}</strong> en <strong>${ev.location}</strong>.</p>
                  <p style="color: #4b5563;">Tienes ${booking.quantity} entrada(s). Presenta tu código QR en la entrada.</p>
                  <div style="text-align: center; margin: 28px 0;">
                    <a href="${clientUrl()}/bookings" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Ver mis entradas</a>
                  </div>
                </div>`,
                text: `Hola ${booking.userInfo.name}, te recordamos que ${ev.title} es el ${when} en ${ev.location}. Tus entradas: ${clientUrl()}/bookings`,
            });
            sent += 1;
        } catch (err) {
            // Se libera la marca para reintentar en la siguiente ejecución
            await db.collection("bookings").updateOne({ _id: booking._id }, { $set: { reminderSentAt: null } });
            console.error(`No se pudo enviar recordatorio de la reservación ${booking._id}:`, err.message);
            failed += 1;
        }
    }

    return { sent, failed };
};

const sendOrganizerReports = async (db, now, finishedEventIds) => {
    const since = new Date(now.getTime() - 24 * HOUR_MS);

    // Eventos activos o que terminaron en esta ejecución
    const events = await db
        .collection("events")
        .find({ $or: [{ status: "published" }, { _id: { $in: finishedEventIds } }] })
        .sort({ date: 1 })
        .toArray();

    if (events.length === 0) return { reports: 0, failed: 0 };

    const statsRows = await db
        .collection("bookings")
        .aggregate([
            { $match: { event: { $in: events.map((e) => e._id) }, status: { $in: ["confirmed", "completed"] } } },
            {
                $group: {
                    _id: "$event",
                    tickets: { $sum: "$quantity" },
                    revenue: { $sum: "$totalPrice" },
                    bookings24h: { $sum: { $cond: [{ $gte: ["$createdAt", since] }, 1, 0] } },
                },
            },
        ])
        .toArray();

    const stats = Object.fromEntries(statsRows.map((s) => [s._id.toString(), s]));

    const byOrganizer = new Map();
    for (const ev of events) {
        const key = ev.organizer.toString();
        if (!byOrganizer.has(key)) byOrganizer.set(key, []);
        byOrganizer.get(key).push(ev);
    }

    const organizers = await db
        .collection("users")
        .find({ _id: { $in: events.map((e) => e.organizer) } }, { projection: { name: 1, email: 1 } })
        .toArray();

    const dateLabel = now.toISOString().slice(0, 10);
    let reports = 0;
    let failed = 0;

    for (const organizer of organizers) {
        const orgEvents = byOrganizer.get(organizer._id.toString()) || [];
        const { csv, totals } = buildOrganizerDailyReport(orgEvents, stats, now);
        const key = `reports/organizers/${organizer._id}/daily-${dateLabel}.csv`;

        try {
            await uploadCsv(key, csv);
            reports += 1;

            await sendEmail({
                to: organizer.email,
                subject: `Tu reporte diario de eventos (${dateLabel}) - EventHub`,
                html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
                  <h2 style="color: #1f2937;">Reporte diario - ${dateLabel}</h2>
                  <p style="color: #4b5563;">Hola ${organizer.name}, este es el resumen de tus eventos:</p>
                  <ul style="color: #4b5563;">
                    <li>Eventos incluidos: <strong>${totals.events}</strong></li>
                    <li>Espacios reservados: <strong>${totals.reservedSpots} / ${totals.capacity}</strong> (${totals.occupancyPercentage}%)</li>
                    <li>Reservaciones nuevas en las últimas 24 h: <strong>${totals.bookings24h}</strong></li>
                    <li>Ingresos: <strong>$${totals.revenue}</strong></li>
                  </ul>
                  <p style="color: #4b5563;">El reporte completo en CSV está disponible en tu dashboard.</p>
                  <div style="text-align: center; margin: 28px 0;">
                    <a href="${clientUrl()}/organizer/dashboard" style="background-color: #059669; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Ir al dashboard</a>
                  </div>
                </div>`,
                text: `Hola ${organizer.name}, tu reporte diario (${dateLabel}) está listo: ${totals.reservedSpots}/${totals.capacity} espacios reservados, ${totals.bookings24h} reservaciones nuevas. Descárgalo en ${clientUrl()}/organizer/dashboard`,
            });
        } catch (err) {
            console.error(`No se pudo generar/enviar el reporte del organizador ${organizer._id}:`, err.message);
            failed += 1;
        }
    }

    return { reports, failed };
};

exports.handler = async () => {
    const now = new Date();
    const db = await getDb();

    const { finishedEvents, completedBookings } = await finishPastEvents(db, now);
    const reminders = await sendReminders(db, now);
    const organizerReports = await sendOrganizerReports(
        db,
        now,
        finishedEvents.map((e) => e._id)
    );

    const result = {
        executedAt: now.toISOString(),
        finishedEvents: finishedEvents.length,
        completedBookings,
        reminders,
        organizerReports,
    };

    // Queda registrado en CloudWatch Logs como evidencia de la ejecución automática
    console.log("Daily job EventHub:", JSON.stringify(result));
    return result;
};

exports.finishPastEvents = finishPastEvents;
exports.sendReminders = sendReminders;
exports.sendOrganizerReports = sendOrganizerReports;
