// S3 y el firmador de URLs se simulan: no se hacen llamadas reales a AWS
jest.mock("../src/config/s3", () => ({
    s3Client: { send: jest.fn() },
    deleteFromS3: jest.fn(),
    getPublicFileUrl: jest.fn(),
}));
jest.mock("@aws-sdk/s3-request-presigner", () => ({
    getSignedUrl: jest.fn(async (client, command) => `https://signed.example/${command.input.Key}`),
}));

const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const Category = require("../src/models/Category");
const Event = require("../src/models/Event");
const { s3Client } = require("../src/config/s3");
const { generateAccessToken } = require("../src/utils/tokenHelper");
const { connectTestDB, clearTestDB, closeTestDB } = require("./setup");

jest.setTimeout(60000);

let organizer, otherOrganizer, attendee, event;
const originalFetch = global.fetch;

const jsonResponse = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
});

beforeAll(async () => {
    await connectTestDB();
});

beforeEach(async () => {
    await clearTestDB();
    process.env.REPORTS_LAMBDA_URL = "https://api.example/report";
    process.env.LAMBDA_SHARED_SECRET = "secreto_test";
    process.env.AWS_S3_BUCKET = "bucket-test";
    global.fetch = jest.fn();
    s3Client.send.mockReset();

    organizer = await User.create({ name: "Org", email: "org@test.com", password: "Password123", role: "organizer" });
    otherOrganizer = await User.create({ name: "Otro", email: "otro@test.com", password: "Password123", role: "organizer" });
    attendee = await User.create({ name: "Asistente", email: "att@test.com", password: "Password123", role: "attendee" });

    const category = await Category.create({ name: "Teatro" });
    event = await Event.create({
        title: "Obra de teatro",
        description: "Evento para probar reportes",
        category: category._id,
        location: "San José",
        date: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        capacity: 50,
        status: "published",
        organizer: organizer._id,
    });
});

afterAll(async () => {
    global.fetch = originalFetch;
    await closeTestDB();
});

const reportUrl = () => `/api/dashboard/organizer/events/${event._id}/report`;

describe("Reporte CSV por evento (backend -> API Gateway -> Lambda)", () => {
    it("envía el eventId y el secreto a la Lambda y devuelve la URL de descarga", async () => {
        global.fetch.mockResolvedValue(
            jsonResponse(200, { message: "Reporte generado exitosamente", downloadUrl: "https://s3/reporte.csv" })
        );

        const res = await request(app)
            .post(reportUrl())
            .set("Authorization", `Bearer ${generateAccessToken(organizer)}`);

        expect(res.status).toBe(200);
        expect(res.body.downloadUrl).toBe("https://s3/reporte.csv");

        const [url, options] = global.fetch.mock.calls[0];
        expect(url).toBe("https://api.example/report");
        expect(options.headers["x-lambda-secret"]).toBe("secreto_test");
        expect(JSON.parse(options.body)).toEqual({ eventId: event._id.toString() });
    });

    it("impide generar reportes de eventos ajenos (403) y a asistentes (403)", async () => {
        const other = await request(app)
            .post(reportUrl())
            .set("Authorization", `Bearer ${generateAccessToken(otherOrganizer)}`);
        const att = await request(app)
            .post(reportUrl())
            .set("Authorization", `Bearer ${generateAccessToken(attendee)}`);

        expect(other.status).toBe(403);
        expect(att.status).toBe(403);
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it("responde 502 si la Lambda falla, no responde o rechaza el secreto", async () => {
        const token = generateAccessToken(organizer);

        global.fetch.mockResolvedValueOnce(jsonResponse(500, { error: "Error interno generando reporte" }));
        expect((await request(app).post(reportUrl()).set("Authorization", `Bearer ${token}`)).status).toBe(502);

        global.fetch.mockRejectedValueOnce(new Error("ECONNREFUSED"));
        expect((await request(app).post(reportUrl()).set("Authorization", `Bearer ${token}`)).status).toBe(502);

        global.fetch.mockResolvedValueOnce(jsonResponse(401, { error: "No autorizado" }));
        expect((await request(app).post(reportUrl()).set("Authorization", `Bearer ${token}`)).status).toBe(502);
    });

    it("responde 500 si falta la configuración de la Lambda", async () => {
        delete process.env.LAMBDA_SHARED_SECRET;

        const res = await request(app)
            .post(reportUrl())
            .set("Authorization", `Bearer ${generateAccessToken(organizer)}`);

        expect(res.status).toBe(500);
        expect(global.fetch).not.toHaveBeenCalled();
    });
});

describe("Reportes diarios del organizador (S3)", () => {
    it("lista solo los reportes del organizador, más recientes primero, con URL firmada", async () => {
        const prefix = `reports/organizers/${organizer._id}/`;
        s3Client.send.mockResolvedValue({
            Contents: [
                { Key: `${prefix}daily-2026-12-08.csv`, Size: 100, LastModified: new Date("2026-12-08T23:00:00Z") },
                { Key: `${prefix}daily-2026-12-09.csv`, Size: 120, LastModified: new Date("2026-12-09T23:00:00Z") },
            ],
        });

        const res = await request(app)
            .get("/api/dashboard/organizer/reports")
            .set("Authorization", `Bearer ${generateAccessToken(organizer)}`);

        expect(res.status).toBe(200);
        expect(res.body.reports.map((r) => r.fileName)).toEqual([
            "daily-2026-12-09.csv",
            "daily-2026-12-08.csv",
        ]);
        expect(res.body.reports[0].downloadUrl).toBe(`https://signed.example/${prefix}daily-2026-12-09.csv`);

        const command = s3Client.send.mock.calls[0][0];
        expect(command.input).toEqual({ Bucket: "bucket-test", Prefix: prefix });
    });

    it("rechaza a los asistentes (403)", async () => {
        const res = await request(app)
            .get("/api/dashboard/organizer/reports")
            .set("Authorization", `Bearer ${generateAccessToken(attendee)}`);

        expect(res.status).toBe(403);
        expect(s3Client.send).not.toHaveBeenCalled();
    });
});
