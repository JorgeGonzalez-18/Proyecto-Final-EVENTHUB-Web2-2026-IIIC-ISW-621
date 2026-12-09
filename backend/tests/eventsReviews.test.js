const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const Category = require("../src/models/Category");
const Event = require("../src/models/Event");
const Booking = require("../src/models/Booking");
const { generateAccessToken } = require("../src/utils/tokenHelper");
const { connectTestDB, clearTestDB, closeTestDB } = require("./setup");

jest.setTimeout(120000);

// Fecha futura reutilizable (30 días desde hoy)
const futureDate = (days = 30) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

let adminUser, organizerUser, otherOrganizer, attendeeUser;
let adminToken, organizerToken, otherOrganizerToken, attendeeToken;

beforeAll(async () => {
  await connectTestDB();
});

beforeEach(async () => {
  await clearTestDB();

  adminUser = await User.create({
    name: "Admin Test",
    email: "admin@test.com",
    password: "password123",
    role: "admin",
  });

  organizerUser = await User.create({
    name: "Organizer One",
    email: "organizer1@test.com",
    password: "password123",
    role: "organizer",
  });

  otherOrganizer = await User.create({
    name: "Organizer Two",
    email: "organizer2@test.com",
    password: "password123",
    role: "organizer",
  });

  attendeeUser = await User.create({
    name: "Attendee Test",
    email: "attendee@test.com",
    password: "password123",
    role: "attendee",
  });

  adminToken = generateAccessToken(adminUser);
  organizerToken = generateAccessToken(organizerUser);
  otherOrganizerToken = generateAccessToken(otherOrganizer);
  attendeeToken = generateAccessToken(attendeeUser);
});

afterAll(async () => {
  await closeTestDB();
});

describe("Módulo de Categorías (/api/categories)", () => {
  test("Debe rechazar creación sin token (401) y con rol attendee (403)", async () => {
    const resNoAuth = await request(app).post("/api/categories").send({ name: "Música" });
    expect(resNoAuth.status).toBe(401);

    const resForbidden = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${attendeeToken}`)
      .send({ name: "Música" });
    expect(resForbidden.status).toBe(403);
  });

  test("Debe crear categoría como admin, generar slug y rechazar duplicados (409)", async () => {
    const resCreate = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Música en Vivo", description: "Conciertos y festivales" });

    expect(resCreate.status).toBe(201);
    expect(resCreate.body.slug).toBe("musica-en-vivo");

    const resDup = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Música en Vivo" });

    expect(resDup.status).toBe(409);
  });

  test("Debe rechazar validación de Zod si el nombre es muy corto (400)", async () => {
    const res = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "A" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Error de validación");
  });

  test("Debe impedir borrar una categoría con eventos asociados (borrado protegido 409)", async () => {
    const category = await Category.create({ name: "Tecnología" });
    await Event.create({
      title: "NodeJS Conf",
      description: "Conferencia anual de desarrollo backend",
      category: category._id,
      location: "San José",
      date: futureDate(20),
      capacity: 100,
      price: 25,
      organizer: organizerUser._id,
    });

    const res = await request(app)
      .delete(`/api/categories/${category._id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(409);
  });
});

describe("Módulo de Eventos y Filtros (/api/events)", () => {
  test("Debe crear, publicar y evitar que otro organizador edite un evento ajeno", async () => {
    const category = await Category.create({ name: "Tecnología" });

    // Crear evento como organizador
    const resCreate = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${organizerToken}`)
      .send({
        title: "Taller de Express 5",
        description: "Aprende arquitectura modular y MongoDB desde cero",
        category: category._id.toString(),
        location: "Heredia",
        date: futureDate(15),
        capacity: 50,
        price: 0,
      });

    expect(resCreate.status).toBe(201);
    expect(resCreate.body.availableSpots).toBe(50);
    expect(resCreate.body.status).toBe("draft");

    const eventId = resCreate.body._id;

    // Otro organizador NO puede editarlo (403)
    const resOtherEdit = await request(app)
      .put(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${otherOrganizerToken}`)
      .send({ title: "Intento no autorizado" });

    expect(resOtherEdit.status).toBe(403);

    // Dueño publica el evento
    const resPublish = await request(app)
      .patch(`/api/events/${eventId}/publish`)
      .set("Authorization", `Bearer ${organizerToken}`);

    expect(resPublish.status).toBe(200);
    expect(resPublish.body.event.status).toBe("published");
  });

  test("Debe filtrar eventos publicados por categoría (slug), búsqueda y precio gratuito", async () => {
    const tech = await Category.create({ name: "Tecnología" });
    const music = await Category.create({ name: "Música" });

    await Event.create([
      {
        title: "Hackathon Costa Rica",
        description: "Competencia gratuita de programación web",
        category: tech._id,
        location: "San José",
        date: futureDate(10),
        capacity: 80,
        price: 0,
        status: "published",
        organizer: organizerUser._id,
      },
      {
        title: "Concierto Rock",
        description: "Festival nocturno de bandas nacionales",
        category: music._id,
        location: "Alajuela",
        date: futureDate(12),
        capacity: 200,
        price: 30,
        status: "published",
        organizer: organizerUser._id,
      },
      {
        title: "Borrador Secreto",
        description: "Este evento en borrador no debe aparecer en el catálogo público",
        category: tech._id,
        location: "San José",
        date: futureDate(15),
        capacity: 20,
        price: 0,
        status: "draft",
        organizer: organizerUser._id,
      },
    ]);

    const res = await request(app).get("/api/events?category=tecnologia&free=true&search=Hackathon");

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].title).toBe("Hackathon Costa Rica");
    expect(res.body.pagination.total).toBe(1);
  });
});

describe("Módulo de Reseñas y Calificaciones (/api/reviews)", () => {
  test("Solo asistentes con reserva confirmada pueden calificar y recalcula el promedio", async () => {
    const category = await Category.create({ name: "Educación" });
    const event = await Event.create({
      title: "Seminario Cloud AWS",
      description: "Uso práctico de S3, Lambda y EventBridge",
      category: category._id,
      location: "Cartago",
      date: futureDate(5),
      capacity: 40,
      price: 10,
      status: "published",
      organizer: organizerUser._id,
    });

    // 1. Asistente SIN reservación -> 403
    const resNoBooking = await request(app)
      .post(`/api/reviews/event/${event._id}`)
      .set("Authorization", `Bearer ${attendeeToken}`)
      .send({ rating: 5, comment: "Intentando calificar sin haber reservado" });

    expect(resNoBooking.status).toBe(403);

    // 2. Organizador NO puede calificar su propio evento -> 403
    const resSelfReview = await request(app)
      .post(`/api/reviews/event/${event._id}`)
      .set("Authorization", `Bearer ${organizerToken}`)
      .send({ rating: 5, comment: "Mi propio evento es genial" });

    expect(resSelfReview.status).toBe(403);

    // 3. Crear reservación confirmada para el asistente
    await Booking.create({
      user: attendeeUser._id,
      event: event._id,
      quantity: 2,
      unitPrice: 10,
      totalPrice: 20,
      status: "confirmed",
    });

    // 4. Ahora sí puede calificar -> 201
    const resReview = await request(app)
      .post(`/api/reviews/event/${event._id}`)
      .set("Authorization", `Bearer ${attendeeToken}`)
      .send({ rating: 4, comment: "Excelente organización y contenido muy claro" });

    expect(resReview.status).toBe(201);

    // Verificar que el promedio se recalculó en Event
    const updatedEvent = await Event.findById(event._id);
    expect(updatedEvent.averageRating).toBe(4);
    expect(updatedEvent.ratingsCount).toBe(1);

    // 5. No puede duplicar reseña en el mismo evento -> 409
    const resDuplicate = await request(app)
      .post(`/api/reviews/event/${event._id}`)
      .set("Authorization", `Bearer ${attendeeToken}`)
      .send({ rating: 5, comment: "Segunda reseña no permitida" });

    expect(resDuplicate.status).toBe(409);

    // 6. Admin modera (oculta) la reseña y el promedio vuelve a 0
    const resModerate = await request(app)
      .patch(`/api/reviews/${resReview.body._id}/moderate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isHidden: true });

    expect(resModerate.status).toBe(200);

    const moderatedEvent = await Event.findById(event._id);
    expect(moderatedEvent.averageRating).toBe(0);
    expect(moderatedEvent.ratingsCount).toBe(0);
  });
});

describe("Módulo de Dashboard del Organizador (/api/dashboard/organizer)", () => {
  test("Debe calcular métricas reales de ocupación, categorías y reservas con agregaciones", async () => {
    const category = await Category.create({ name: "Deportes" });
    const event = await Event.create({
      title: "Carrera 10K",
      description: "Carrera recreativa por la ciudad",
      category: category._id,
      location: "San José",
      date: futureDate(20),
      capacity: 100,
      availableSpots: 75, // 25 reservados -> 25% ocupación
      price: 20,
      status: "published",
      organizer: organizerUser._id,
    });

    await Booking.create({
      user: attendeeUser._id,
      event: event._id,
      quantity: 5,
      unitPrice: 20,
      totalPrice: 100,
      status: "confirmed",
    });

    const resSummary = await request(app)
      .get("/api/dashboard/organizer/summary")
      .set("Authorization", `Bearer ${organizerToken}`);

    expect(resSummary.status).toBe(200);
    expect(resSummary.body.overview.totalEvents).toBe(1);
    expect(resSummary.body.overview.activeEvents).toBe(1);
    expect(resSummary.body.overview.totalReservedSpots).toBe(25);
    expect(resSummary.body.overview.occupancyPercentage).toBe(25);
    expect(resSummary.body.byCategory[0].categoryName).toBe("Deportes");
    expect(resSummary.body.bookingsSummary[0].totalTickets).toBe(5);

    const resEventStats = await request(app)
      .get(`/api/dashboard/organizer/events/${event._id}/stats`)
      .set("Authorization", `Bearer ${organizerToken}`);

    expect(resEventStats.status).toBe(200);
    expect(resEventStats.body.metrics.occupancyPercentage).toBe(25);
    expect(resEventStats.body.metrics.estimatedRevenue).toBe(500);
  });
});
