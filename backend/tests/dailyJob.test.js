// Prueba la lógica del cron diario (serverless-reports/dailyJob.js) contra una
// base de datos en memoria. S3 y SES se simulan.
jest.mock("../../serverless-reports/lib/aws", () => ({
    getDb: jest.fn(),
    uploadCsv: jest.fn(async () => {}),
    getDownloadUrl: jest.fn(),
    sendEmail: jest.fn(async () => {}),
}));

const mongoose = require("mongoose");
const aws = require("../../serverless-reports/lib/aws");
const dailyJob = require("../../serverless-reports/dailyJob");
const User = require("../src/models/User");
const Category = require("../src/models/Category");
const Event = require("../src/models/Event");
const Booking = require("../src/models/Booking");
const { connectTestDB, clearTestDB, closeTestDB } = require("./setup");

jest.setTimeout(60000);

const HOUR = 60 * 60 * 1000;
let organizer, attendee, category;

const createEvent = (overrides) =>
    Event.create({
        title: "Evento",
        description: "Evento para probar el cron diario",
        category: category._id,
        location: "Liberia",
        date: new Date(Date.now() + 10 * 24 * HOUR),
        capacity: 10,
        availableSpots: 8,
        price: 500,
        status: "published",
        organizer: organizer._id,
        ...overrides,
    });

const createBooking = (event, overrides = {}) =>
    Booking.create({
        user: attendee._id,
        event: event._id,
        quantity: 2,
        unitPrice: 500,
        totalPrice: 1000,
        ...overrides,
    });

beforeAll(async () => {
    await connectTestDB();
    // Los modelos de Mongoose crean el índice único de reservaciones; se espera a que existan
    await Booking.init();
});

beforeEach(async () => {
    await clearTestDB();
    jest.clearAllMocks();
    aws.getDb.mockResolvedValue(mongoose.connection.db);

    organizer = await User.create({ name: "Org", email: "org@test.com", password: "Password123", role: "organizer" });
    attendee = await User.create({ name: "Ana", email: "ana@test.com", password: "Password123", role: "attendee" });
    category = await Category.create({ name: "Deportes" });
});

afterAll(async () => {
    await closeTestDB();
});

describe("Cron diario (EventBridge -> Lambda)", () => {
    it("marca como finalizados los eventos que terminaron y completa sus reservaciones", async () => {
        // Insert directo: el esquema no permite crear eventos con fecha pasada desde la API
        const past = await createEvent({ date: new Date(Date.now() - 2 * 24 * HOUR) });
        const withEndDate = await createEvent({
            date: new Date(Date.now() - 3 * HOUR),
            endDate: new Date(Date.now() - 1 * HOUR),
        });
        const ongoing = await createEvent({ date: new Date(Date.now() - 2 * HOUR) }); // aún dentro de las 12 h
        const future = await createEvent({});

        await createBooking(past);
        await createBooking(past, { status: "cancelled", user: organizer._id });

        const result = await dailyJob.handler();

        expect(result.finishedEvents).toBe(2);
        expect(result.completedBookings).toBe(1);
        expect((await Event.findById(past._id)).status).toBe("finished");
        expect((await Event.findById(withEndDate._id)).status).toBe("finished");
        expect((await Event.findById(ongoing._id)).status).toBe("published");
        expect((await Event.findById(future._id)).status).toBe("published");
        expect(await Booking.countDocuments({ event: past._id, status: "completed" })).toBe(1);
        expect(await Booking.countDocuments({ event: past._id, status: "cancelled" })).toBe(1);
    });

    it("envía un solo recordatorio por reservación de eventos de las próximas 24 h", async () => {
        const tomorrow = await createEvent({ title: "Partido", date: new Date(Date.now() + 20 * HOUR) });
        const nextWeek = await createEvent({ title: "Lejano" });
        const booking = await createBooking(tomorrow);
        await createBooking(nextWeek);

        const first = await dailyJob.handler();
        expect(first.reminders).toEqual({ sent: 1, failed: 0 });

        const reminderCalls = aws.sendEmail.mock.calls.filter(([msg]) => msg.subject.startsWith("Recordatorio"));
        expect(reminderCalls).toHaveLength(1);
        expect(reminderCalls[0][0].to).toBe("ana@test.com");
        expect(reminderCalls[0][0].subject).toContain("Partido");
        expect((await Booking.findById(booking._id)).reminderSentAt).not.toBeNull();

        // Una segunda ejecución no repite el recordatorio
        const second = await dailyJob.handler();
        expect(second.reminders).toEqual({ sent: 0, failed: 0 });
    });

    it("si el correo falla, libera la marca para reintentar al día siguiente", async () => {
        const tomorrow = await createEvent({ date: new Date(Date.now() + 5 * HOUR) });
        const booking = await createBooking(tomorrow);
        aws.sendEmail.mockImplementation(async ({ subject }) => {
            if (subject.startsWith("Recordatorio")) throw new Error("SES caído");
        });

        const result = await dailyJob.handler();

        expect(result.reminders).toEqual({ sent: 0, failed: 1 });
        expect((await Booking.findById(booking._id)).reminderSentAt).toBeNull();
    });

    it("guarda el reporte diario de cada organizador en S3 y le avisa por correo", async () => {
        const event = await createEvent({ title: "Maratón", capacity: 10, availableSpots: 6 });
        await createBooking(event, { quantity: 4, totalPrice: 2000 });

        const result = await dailyJob.handler();

        expect(result.organizerReports).toEqual({ reports: 1, failed: 0 });

        const [key, csv] = aws.uploadCsv.mock.calls[0];
        expect(key).toMatch(new RegExp(`^reports/organizers/${organizer._id}/daily-\\d{4}-\\d{2}-\\d{2}\\.csv$`));
        expect(csv).toContain('"Maratón"');
        expect(csv).toContain('"40"'); // ocupación %

        const orgEmail = aws.sendEmail.mock.calls.find(([msg]) => msg.to === "org@test.com");
        expect(orgEmail).toBeDefined();
        expect(orgEmail[0].subject).toContain("reporte diario");
    });
});
