const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const app = require("../src/app");
const User = require("../src/models/User");
const Category = require("../src/models/Category");
const Event = require("../src/models/Event");
const Ticket = require("../src/models/Ticket");
const { generateAccessToken } = require("../src/utils/tokenHelper");

jest.setTimeout(120000);

process.env.JWT_SECRET = "test_jwt_secret_eventhub_2026";
process.env.QR_SECRET = "test_qr_secret_eventhub_2026";

let replSet;
let organizer, attendeeA, attendeeB;
let organizerToken, tokenA, tokenB;
let category;

const futureDate = (days = 10) =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000);

beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
        binary: { version: "6.0.14" },
        replSet: { count: 1 },
        // En equipos lentos el replica set puede tardar más de los 10 s por defecto
        instanceOpts: [{ launchTimeout: 60000 }],
    });
    await mongoose.connect(replSet.getUri());
});

beforeEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
        await collections[key].deleteMany({});
    }

    organizer = await User.create({
        name: "Organizer",
        email: "org@test.com",
        password: "Password123",
        role: "organizer",
    });
    attendeeA = await User.create({
        name: "Attendee A",
        email: "a@test.com",
        password: "Password123",
        role: "attendee",
    });
    attendeeB = await User.create({
        name: "Attendee B",
        email: "b@test.com",
        password: "Password123",
        role: "attendee",
    });

    organizerToken = generateAccessToken(organizer);
    tokenA = generateAccessToken(attendeeA);
    tokenB = generateAccessToken(attendeeB);

    category = await Category.create({ name: "Conciertos" });
});

afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.connection.close();
    }
    if (replSet) {
        await replSet.stop();
    }
});

describe("Reservaciones, Entradas QR y Concurrencia", () => {
    it("crea una reservación, descuenta cupos y genera entrada con imagen QR", async () => {
        const event = await Event.create({
            title: "Concierto Rock",
            description: "Evento de prueba con entradas QR",
            category: category._id,
            location: "San José",
            date: futureDate(15),
            capacity: 10,
            availableSpots: 10,
            price: 5000,
            status: "published",
            organizer: organizer._id,
        });

        const res = await request(app)
            .post("/api/bookings")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ eventId: event._id.toString(), quantity: 2 });

        expect(res.status).toBe(201);
        expect(res.body.booking.quantity).toBe(2);
        expect(res.body.booking.totalPrice).toBe(10000);
        expect(res.body.tickets).toHaveLength(2);

        const updatedEvent = await Event.findById(event._id);
        expect(updatedEvent.availableSpots).toBe(8);

        // Consultar detalle de ticket con QR en base64
        const ticketId = res.body.tickets[0]._id;
        const qrRes = await request(app)
            .get(`/api/tickets/${ticketId}`)
            .set("Authorization", `Bearer ${tokenA}`);

        expect(qrRes.status).toBe(200);
        expect(qrRes.body.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    });

    it("evita sobreventa cuando dos usuarios reservan simultáneamente el último cupo", async () => {
        const event = await Event.create({
            title: "Taller Exclusivo",
            description: "Solo queda 1 espacio disponible",
            category: category._id,
            location: "Heredia",
            date: futureDate(10),
            capacity: 1,
            availableSpots: 1,
            price: 0,
            status: "published",
            organizer: organizer._id,
        });

        // Dos peticiones simultáneas por el único cupo
        const [resA, resB] = await Promise.all([
            request(app)
                .post("/api/bookings")
                .set("Authorization", `Bearer ${tokenA}`)
                .send({ eventId: event._id.toString(), quantity: 1 }),
            request(app)
                .post("/api/bookings")
                .set("Authorization", `Bearer ${tokenB}`)
                .send({ eventId: event._id.toString(), quantity: 1 }),
        ]);

        const statuses = [resA.status, resB.status].sort();
        expect(statuses).toEqual([201, 409]);

        const updatedEvent = await Event.findById(event._id);
        expect(updatedEvent.availableSpots).toBe(0);
    });

    it("valida entrada QR en puerta e impide reutilizarla o usar códigos falsos", async () => {
        const event = await Event.create({
            title: "Conferencia Tech",
            description: "Validación de QR en puerta",
            category: category._id,
            location: "Cartago",
            date: futureDate(5),
            capacity: 20,
            availableSpots: 20,
            price: 1000,
            status: "published",
            organizer: organizer._id,
        });

        const bookingRes = await request(app)
            .post("/api/bookings")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ eventId: event._id.toString(), quantity: 1 });

        const ticketCode = bookingRes.body.tickets[0].code;

        // 1. Attendee no puede validar entradas (403)
        const forbidden = await request(app)
            .post("/api/tickets/validate")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ code: ticketCode });
        expect(forbidden.status).toBe(403);

        // 2. Código adulterado rechazado (400)
        const fakeRes = await request(app)
            .post("/api/tickets/validate")
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ code: "EH.falso.firma" });
        expect(fakeRes.status).toBe(400);

        // 3. Organizador valida entrada legítima (200)
        const validRes = await request(app)
            .post("/api/tickets/validate")
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ code: ticketCode });
        expect(validRes.status).toBe(200);
        expect(validRes.body.ticket.status).toBe("used");

        // 4. Intento de reuso de la misma entrada (409)
        const reuseRes = await request(app)
            .post("/api/tickets/validate")
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ code: ticketCode });
        expect(reuseRes.status).toBe(409);
    });

    it("permite cancelar una reservación y libera los cupos", async () => {
        const event = await Event.create({
            title: "Feria de Diseño",
            description: "Evento cancelable con más de 24h de anticipación",
            category: category._id,
            location: "Alajuela",
            date: futureDate(10),
            capacity: 15,
            availableSpots: 15,
            price: 2000,
            status: "published",
            organizer: organizer._id,
        });

        const bookingRes = await request(app)
            .post("/api/bookings")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ eventId: event._id.toString(), quantity: 3 });

        const bookingId = bookingRes.body.booking._id;

        const cancelRes = await request(app)
            .patch(`/api/bookings/${bookingId}/cancel`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ reason: "No podré asistir" });

        expect(cancelRes.status).toBe(200);
        expect(cancelRes.body.booking.status).toBe("cancelled");

        const updatedEvent = await Event.findById(event._id);
        expect(updatedEvent.availableSpots).toBe(15);

        const cancelledTickets = await Ticket.countDocuments({
            booking: bookingId,
            status: "cancelled",
        });
        expect(cancelledTickets).toBe(3);
    });
});

describe("Reglas de cancelación, eventos cancelados y capacidad", () => {
    const createPublishedEvent = (overrides = {}) =>
        Event.create({
            title: "Evento de reglas",
            description: "Evento para probar reglas de negocio",
            category: category._id,
            location: "Puntarenas",
            date: futureDate(10),
            capacity: 10,
            availableSpots: 10,
            price: 1000,
            status: "published",
            organizer: organizer._id,
            ...overrides,
        });

    const book = (token, eventId, quantity = 1) =>
        request(app)
            .post("/api/bookings")
            .set("Authorization", `Bearer ${token}`)
            .send({ eventId: eventId.toString(), quantity });

    it("rechaza cancelar a menos de 24 horas del evento", async () => {
        const event = await createPublishedEvent({ date: new Date(Date.now() + 12 * 60 * 60 * 1000) });
        const bookingRes = await book(tokenA, event._id, 2);
        expect(bookingRes.status).toBe(201);

        const res = await request(app)
            .patch(`/api/bookings/${bookingRes.body.booking._id}/cancel`)
            .set("Authorization", `Bearer ${tokenA}`);

        expect(res.status).toBe(400);
        expect((await Event.findById(event._id)).availableSpots).toBe(8);
    });

    it("impide que un usuario cancele la reservación de otro (403)", async () => {
        const event = await createPublishedEvent();
        const bookingRes = await book(tokenA, event._id);

        const res = await request(app)
            .patch(`/api/bookings/${bookingRes.body.booking._id}/cancel`)
            .set("Authorization", `Bearer ${tokenB}`);

        expect(res.status).toBe(403);
    });

    it("no permite cancelar si una entrada ya fue usada en puerta", async () => {
        const event = await createPublishedEvent();
        const bookingRes = await book(tokenA, event._id, 2);

        await request(app)
            .post("/api/tickets/validate")
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ code: bookingRes.body.tickets[0].code })
            .expect(200);

        const res = await request(app)
            .patch(`/api/bookings/${bookingRes.body.booking._id}/cancel`)
            .set("Authorization", `Bearer ${tokenA}`);

        expect(res.status).toBe(400);
        expect((await Event.findById(event._id)).availableSpots).toBe(8);
    });

    it("al cancelar el evento anula sus reservaciones y entradas y libera los cupos", async () => {
        const event = await createPublishedEvent();
        const resA = await book(tokenA, event._id, 2);
        await book(tokenB, event._id, 3);

        const cancelRes = await request(app)
            .patch(`/api/events/${event._id}/cancel`)
            .set("Authorization", `Bearer ${organizerToken}`);

        expect(cancelRes.status).toBe(200);
        expect(cancelRes.body.cancelledBookings).toBe(2);
        expect(cancelRes.body.event.status).toBe("cancelled");
        expect(cancelRes.body.event.availableSpots).toBe(10);

        const Booking = mongoose.model("Booking");
        expect(await Booking.countDocuments({ event: event._id, status: "confirmed" })).toBe(0);
        expect(await Ticket.countDocuments({ event: event._id, status: "valid" })).toBe(0);

        // La entrada de un evento cancelado ya no sirve en puerta
        const validateRes = await request(app)
            .post("/api/tickets/validate")
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ code: resA.body.tickets[0].code });
        expect(validateRes.status).toBe(400);

        // Ya no se puede reservar
        const lateBooking = await book(tokenA, event._id);
        expect(lateBooking.status).toBe(400);
    });

    it("rechaza entradas de un evento que ya terminó", async () => {
        const event = await createPublishedEvent();
        const bookingRes = await book(tokenA, event._id);

        // Se simula que el evento ya pasó (inició hace 2 días y no tiene endDate)
        await Event.updateOne(
            { _id: event._id },
            { date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) }
        );

        const res = await request(app)
            .post("/api/tickets/validate")
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ code: bookingRes.body.tickets[0].code });

        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/finalizó/);
    });

    it("no permite bajar la capacidad por debajo de lo reservado y conserva las reservas al subirla", async () => {
        const event = await createPublishedEvent();
        await book(tokenA, event._id, 3);

        const tooLow = await request(app)
            .put(`/api/events/${event._id}`)
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ capacity: 2 });
        expect(tooLow.status).toBe(400);

        const raised = await request(app)
            .put(`/api/events/${event._id}`)
            .set("Authorization", `Bearer ${organizerToken}`)
            .send({ capacity: 20, title: "Evento ampliado" });
        expect(raised.status).toBe(200);
        expect(raised.body.event?.capacity ?? raised.body.capacity).toBe(20);

        const updated = await Event.findById(event._id);
        expect(updated.capacity).toBe(20);
        expect(updated.availableSpots).toBe(17);
        expect(updated.title).toBe("Evento ampliado");
    });

    it("cambiar la capacidad mientras entran reservaciones no pierde cupos (sin sobreventa)", async () => {
        const event = await createPublishedEvent({ capacity: 5, availableSpots: 5 });

        await Promise.all([
            book(tokenA, event._id, 2),
            request(app)
                .put(`/api/events/${event._id}`)
                .set("Authorization", `Bearer ${organizerToken}`)
                .send({ capacity: 6 }),
            book(tokenB, event._id, 1),
        ]);

        const Booking = mongoose.model("Booking");
        const reserved = (await Booking.find({ event: event._id, status: "confirmed" })).reduce(
            (sum, b) => sum + b.quantity,
            0
        );
        const updated = await Event.findById(event._id);

        expect(updated.capacity).toBe(6);
        expect(updated.availableSpots).toBe(updated.capacity - reserved);
    });
});