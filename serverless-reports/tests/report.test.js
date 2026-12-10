const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
    escapeCsv,
    isAuthorizedRequest,
    getEventEnd,
    occupancy,
    buildEventReport,
    buildOrganizerDailyReport,
} = require("../lib/report");

const id = (v) => ({ toString: () => v });

test("escapeCsv escapa comillas y valores nulos", () => {
    assert.equal(escapeCsv('Concierto "Rock"'), '"Concierto ""Rock"""');
    assert.equal(escapeCsv(null), '""');
    assert.equal(escapeCsv(15), '"15"');
});

test("isAuthorizedRequest exige el secreto configurado", () => {
    assert.equal(isAuthorizedRequest({ "x-lambda-secret": "abc" }, "abc"), true);
    assert.equal(isAuthorizedRequest({ "X-Lambda-Secret": "abc" }, "abc"), true);
    assert.equal(isAuthorizedRequest({ "x-lambda-secret": "abd" }, "abc"), false);
    assert.equal(isAuthorizedRequest({ "x-lambda-secret": "ab" }, "abc"), false);
    assert.equal(isAuthorizedRequest({}, "abc"), false);
    // Sin secreto configurado se rechaza todo, aunque el header venga vacío
    assert.equal(isAuthorizedRequest({ "x-lambda-secret": "" }, undefined), false);
    assert.equal(isAuthorizedRequest(undefined, ""), false);
});

test("getEventEnd usa endDate o 12 horas después del inicio", () => {
    const date = new Date("2026-12-20T18:00:00Z");
    assert.equal(getEventEnd({ date, endDate: new Date("2026-12-20T20:00:00Z") }).toISOString(), "2026-12-20T20:00:00.000Z");
    assert.equal(getEventEnd({ date, endDate: null }).toISOString(), "2026-12-21T06:00:00.000Z");
});

test("occupancy calcula el porcentaje y evita dividir entre cero", () => {
    assert.equal(occupancy(200, 50), 75);
    assert.equal(occupancy(3, 2), 33.33);
    assert.equal(occupancy(0, 0), 0);
});

test("buildEventReport totaliza solo reservaciones confirmadas o completadas", () => {
    const eventDoc = { title: "Feria", location: "San José", date: new Date(), capacity: 10, availableSpots: 5, status: "published" };
    const bookings = [
        { _id: id("b1"), quantity: 2, totalPrice: 20, status: "confirmed", userInfo: { name: "Ana", email: "ana@test.com" } },
        { _id: id("b2"), quantity: 3, totalPrice: 30, status: "completed", userInfo: { name: "Luis", email: "luis@test.com" } },
        { _id: id("b3"), quantity: 1, totalPrice: 10, status: "cancelled" },
    ];

    const { csv, summary } = buildEventReport(eventDoc, bookings);

    assert.deepEqual(summary, {
        eventTitle: "Feria",
        confirmedBookings: 2,
        cancelledBookings: 1,
        ticketsSold: 5,
        totalRevenue: 50,
    });
    assert.ok(csv.startsWith("﻿"));
    assert.ok(csv.includes('"ana@test.com"'));
    assert.ok(csv.includes('"N/A"'));
    assert.ok(csv.includes('"50"'));
});

test("buildOrganizerDailyReport suma los eventos del organizador", () => {
    const events = [
        { _id: id("e1"), title: "A", date: new Date(), status: "published", capacity: 100, availableSpots: 40 },
        { _id: id("e2"), title: "B", date: new Date(), status: "finished", capacity: 50, availableSpots: 50 },
    ];
    const stats = { e1: { tickets: 60, revenue: 600, bookings24h: 4 } };

    const { csv, totals } = buildOrganizerDailyReport(events, stats, new Date("2026-12-10T23:00:00Z"));

    assert.equal(totals.events, 2);
    assert.equal(totals.capacity, 150);
    assert.equal(totals.reservedSpots, 60);
    assert.equal(totals.occupancyPercentage, 40);
    assert.equal(totals.revenue, 600);
    assert.equal(totals.bookings24h, 4);
    assert.ok(csv.includes('"2026-12-10T23:00:00.000Z"'));
});
