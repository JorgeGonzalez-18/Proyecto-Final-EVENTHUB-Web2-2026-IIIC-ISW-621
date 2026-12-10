const crypto = require("crypto");

// Funciones puras (sin AWS ni MongoDB) para poder probarlas de forma aislada.

const HOUR_MS = 60 * 60 * 1000;

// Si el evento no tiene endDate, se considera terminado 12 horas después de iniciar
const DEFAULT_EVENT_DURATION_HOURS = 12;

const escapeCsv = (val) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
};

// BOM UTF-8 para que Excel muestre bien las tildes
const toCsv = (rows) => "﻿" + rows.map((r) => r.map(escapeCsv).join(",")).join("\n");

const jsonResponse = (statusCode, body) => ({
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
});

// El secreto es obligatorio: si no está configurado, la función rechaza todo.
// Se compara en tiempo constante para no filtrar información por tiempos de respuesta.
const isAuthorizedRequest = (headers, expectedSecret) => {
    if (!expectedSecret) return false;

    const normalized = Object.fromEntries(
        Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v])
    );
    const received = normalized["x-lambda-secret"];
    if (typeof received !== "string") return false;

    const a = Buffer.from(received);
    const b = Buffer.from(expectedSecret);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const getEventEnd = (event) => {
    if (event.endDate) return new Date(event.endDate);
    return new Date(new Date(event.date).getTime() + DEFAULT_EVENT_DURATION_HOURS * HOUR_MS);
};

const occupancy = (capacity, availableSpots) => {
    if (!capacity) return 0;
    return Number((((capacity - availableSpots) / capacity) * 100).toFixed(2));
};

// Reporte de un evento: datos generales, detalle de reservaciones y totales
const buildEventReport = (eventDoc, bookings) => {
    let confirmedCount = 0;
    let cancelledCount = 0;
    let ticketsSold = 0;
    let totalRevenue = 0;

    const rows = [
        ["Evento", "Ubicacion", "Fecha", "Capacidad", "Cupos Disponibles", "Ocupacion %", "Estado"],
        [
            eventDoc.title,
            eventDoc.location,
            eventDoc.date ? new Date(eventDoc.date).toISOString() : "",
            eventDoc.capacity,
            eventDoc.availableSpots,
            occupancy(eventDoc.capacity, eventDoc.availableSpots),
            eventDoc.status,
        ],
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

    return {
        csv: toCsv(rows),
        summary: {
            eventTitle: eventDoc.title,
            confirmedBookings: confirmedCount,
            cancelledBookings: cancelledCount,
            ticketsSold,
            totalRevenue,
        },
    };
};

// Reporte diario de un organizador: una fila por evento con sus estadísticas.
// "stats" viene de la agregación de reservaciones: { [eventId]: { tickets, revenue, bookings24h } }
const buildOrganizerDailyReport = (events, stats, generatedAt = new Date()) => {
    const rows = [
        ["Reporte diario EventHub", generatedAt.toISOString()],
        [],
        [
            "Evento",
            "Fecha",
            "Estado",
            "Capacidad",
            "Reservados",
            "Disponibles",
            "Ocupacion %",
            "Entradas vendidas",
            "Ingresos",
            "Reservas ultimas 24h",
        ],
    ];

    const totals = { events: events.length, reservedSpots: 0, capacity: 0, revenue: 0, bookings24h: 0 };

    for (const ev of events) {
        const s = stats[ev._id.toString()] || { tickets: 0, revenue: 0, bookings24h: 0 };
        const reserved = ev.capacity - ev.availableSpots;
        totals.reservedSpots += reserved;
        totals.capacity += ev.capacity;
        totals.revenue += s.revenue;
        totals.bookings24h += s.bookings24h;

        rows.push([
            ev.title,
            ev.date ? new Date(ev.date).toISOString() : "",
            ev.status,
            ev.capacity,
            reserved,
            ev.availableSpots,
            occupancy(ev.capacity, ev.availableSpots),
            s.tickets,
            s.revenue,
            s.bookings24h,
        ]);
    }

    totals.occupancyPercentage = totals.capacity
        ? Number(((totals.reservedSpots / totals.capacity) * 100).toFixed(2))
        : 0;

    rows.push([]);
    rows.push(["TOTALES", "", "", totals.capacity, totals.reservedSpots, "", totals.occupancyPercentage, "", totals.revenue, totals.bookings24h]);

    return { csv: toCsv(rows), totals };
};

module.exports = {
    HOUR_MS,
    escapeCsv,
    toCsv,
    jsonResponse,
    isAuthorizedRequest,
    getEventEnd,
    occupancy,
    buildEventReport,
    buildOrganizerDailyReport,
};
