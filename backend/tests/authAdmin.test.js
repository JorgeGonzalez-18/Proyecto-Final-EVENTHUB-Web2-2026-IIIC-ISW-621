const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const { generateRandomToken, generateAccessToken } = require("../src/utils/tokenHelper");
const { connectTestDB, clearTestDB, closeTestDB } = require("./setup");

jest.setTimeout(120000);

beforeAll(async () => {
    await connectTestDB();
});

beforeEach(async () => {
    await clearTestDB();
});

afterAll(async () => {
    await closeTestDB();
});

describe("Auth, Seguridad y Panel Administrativo", () => {
    describe("POST /api/auth/register", () => {
        it("registra un usuario attendee y oculta campos sensibles", async () => {
            const res = await request(app).post("/api/auth/register").send({
                name: "Jorge Test",
                email: "jorge@test.com",
                password: "Password123",
            });

            expect(res.status).toBe(201);
            expect(res.body.user.email).toBe("jorge@test.com");
            expect(res.body.user.role).toBe("attendee");
            expect(res.body.user.password).toBeUndefined();
            expect(res.body.user.emailVerificationToken).toBeUndefined();
        });

        it("ignora cualquier rol enviado en registro público y asigna siempre attendee", async () => {
            const res = await request(app).post("/api/auth/register").send({
                name: "Hacker",
                email: "hacker@test.com",
                password: "Password123",
                role: "admin",
            });

            expect(res.status).toBe(201);
            expect(res.body.user.role).toBe("attendee");
        });
        it("rechaza correos duplicados (409)", async () => {
            await User.create({
                name: "User 1",
                email: "dup@test.com",
                password: "Password123",
            });

            const res = await request(app).post("/api/auth/register").send({
                name: "User 2",
                email: "dup@test.com",
                password: "Password123",
            });

            expect(res.status).toBe(409);
        });
    });

    describe("Login, Refresh Token, Logout y /me", () => {
        it("permite login, consultar /me, rotar refreshToken y cerrar sesión", async () => {
            await User.create({
                name: "Ana Attendee",
                email: "ana@test.com",
                password: "Password123",
                role: "attendee",
            });

            // 1. Login incorrecto
            const badLogin = await request(app).post("/api/auth/login").send({
                email: "ana@test.com",
                password: "wrong",
            });
            expect(badLogin.status).toBe(401);

            // 2. Login correcto
            const loginRes = await request(app).post("/api/auth/login").send({
                email: "ana@test.com",
                password: "Password123",
            });
            expect(loginRes.status).toBe(200);
            expect(loginRes.body.accessToken).toBeDefined();
            expect(loginRes.body.refreshToken).toBeDefined();

            const { accessToken, refreshToken } = loginRes.body;

            // 3. /me sin token vs con token
            const noTokenRes = await request(app).get("/api/auth/me");
            expect(noTokenRes.status).toBe(401);

            const meRes = await request(app)
                .get("/api/auth/me")
                .set("Authorization", `Bearer ${accessToken}`);
            expect(meRes.status).toBe(200);
            expect(meRes.body.user.email).toBe("ana@test.com");

            // 4. Refresh token (rotación)
            const refreshRes = await request(app)
                .post("/api/auth/refresh-token")
                .send({ refreshToken });
            expect(refreshRes.status).toBe(200);
            expect(refreshRes.body.accessToken).toBeDefined();
            expect(refreshRes.body.refreshToken).toBeDefined();

            // Reusar el refreshToken viejo debe fallar (401)
            const reusedRes = await request(app)
                .post("/api/auth/refresh-token")
                .send({ refreshToken });
            expect(reusedRes.status).toBe(401);

            // 5. Logout revoca la sesión nueva
            const logoutRes = await request(app)
                .post("/api/auth/logout")
                .set("Authorization", `Bearer ${refreshRes.body.accessToken}`)
                .send({ refreshToken: refreshRes.body.refreshToken });
            expect(logoutRes.status).toBe(200);

            const afterLogoutRefresh = await request(app)
                .post("/api/auth/refresh-token")
                .send({ refreshToken: refreshRes.body.refreshToken });
            expect(afterLogoutRefresh.status).toBe(401);
        });
    });

    describe("Verificación de correo y Recuperación de contraseña", () => {
        it("verifica el correo electrónico con token de un solo uso", async () => {
            const { rawToken, hashedToken } = generateRandomToken();
            await User.create({
                name: "Verify User",
                email: "verify@test.com",
                password: "Password123",
                emailVerificationToken: hashedToken,
                emailVerificationExpires: new Date(Date.now() + 3600 * 1000),
            });

            const res = await request(app).get(`/api/auth/verify-email/${rawToken}`);
            expect(res.status).toBe(200);

            const updated = await User.findOne({ email: "verify@test.com" });
            expect(updated.isEmailVerified).toBe(true);

            // Reuso del mismo token debe fallar
            const reuse = await request(app).get(`/api/auth/verify-email/${rawToken}`);
            expect(reuse.status).toBe(400);
        });

        it("restablece la contraseña con token de un solo uso", async () => {
            const { rawToken, hashedToken } = generateRandomToken();
            await User.create({
                name: "Reset User",
                email: "reset@test.com",
                password: "OldPassword123",
                passwordResetToken: hashedToken,
                passwordResetExpires: new Date(Date.now() + 3600 * 1000),
            });

            const resetRes = await request(app)
                .post(`/api/auth/reset-password/${rawToken}`)
                .send({ password: "NewPassword456" });
            expect(resetRes.status).toBe(200);

            // Reuso del token debe fallar
            const reuseRes = await request(app)
                .post(`/api/auth/reset-password/${rawToken}`)
                .send({ password: "AnotherPassword" });
            expect(reuseRes.status).toBe(400);

            // Login con la nueva contraseña funciona
            const loginRes = await request(app).post("/api/auth/login").send({
                email: "reset@test.com",
                password: "NewPassword456",
            });
            expect(loginRes.status).toBe(200);
        });
    });

    describe("Autorización RBAC y Endpoints /api/admin", () => {
        it("bloquea el acceso a usuarios no administradores (403) y permite al admin (200)", async () => {
            const admin = await User.create({
                name: "Admin",
                email: "admin@test.com",
                password: "Password123",
                role: "admin",
            });
            const attendee = await User.create({
                name: "Attendee",
                email: "user@test.com",
                password: "Password123",
                role: "attendee",
            });

            const adminToken = generateAccessToken(admin);
            const attendeeToken = generateAccessToken(attendee);

            // Attendee bloqueado
            const forbidden = await request(app)
                .get("/api/admin/stats")
                .set("Authorization", `Bearer ${attendeeToken}`);
            expect(forbidden.status).toBe(403);

            // Admin permitido en stats
            const statsRes = await request(app)
                .get("/api/admin/stats")
                .set("Authorization", `Bearer ${adminToken}`);
            expect(statsRes.status).toBe(200);
            expect(statsRes.body.users.total).toBe(2);
            expect(statsRes.body.users.admin).toBe(1);
            expect(statsRes.body.users.attendee).toBe(1);

            // Admin cambia el rol de attendee -> organizer
            const roleRes = await request(app)
                .patch(`/api/admin/users/${attendee._id}/role`)
                .set("Authorization", `Bearer ${adminToken}`)
                .send({ role: "organizer" });
            expect(roleRes.status).toBe(200);
            expect(roleRes.body.user.role).toBe("organizer");

            // Admin no puede quitarse su propio rol
            const selfDemote = await request(app)
                .patch(`/api/admin/users/${admin._id}/role`)
                .set("Authorization", `Bearer ${adminToken}`)
                .send({ role: "attendee" });
            expect(selfDemote.status).toBe(400);
        });
    });
});