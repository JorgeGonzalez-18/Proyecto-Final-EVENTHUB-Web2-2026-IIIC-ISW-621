const swaggerSpec = {
    openapi: "3.0.3",
    info: {
        title: "EventHub API",
        version: "1.0.0",
        description:
            "API REST de gestión de eventos, reservaciones, entradas QR y administración para EventHub.",
    },
    servers: [
        {
            url: "http://localhost:3000/api",
            description: "Servidor local de desarrollo",
        },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT",
            },
        },
    },
    tags: [
        { name: "Health", description: "Estado del servidor" },
        { name: "Auth", description: "Registro, Login, JWT, Google OAuth y recuperación de contraseña" },
        { name: "Admin", description: "Panel administrativo: usuarios, roles, estadísticas y reservaciones" },
        { name: "Categories", description: "Gestión de categorías de eventos" },
        { name: "Events", description: "Catálogo y administración de eventos" },
        { name: "Reviews", description: "Comentarios, calificaciones y moderación" },
        { name: "Dashboard", description: "Métricas para organizadores" },
        { name: "Bookings", description: "Reservaciones atómicas y cancelaciones" },
        { name: "Tickets", description: "Entradas digitales y validación de códigos QR" },
        { name: "Reports", description: "Reportes CSV generados por AWS Lambda y guardados en S3" },
    ],
    paths: {
        "/health": {
            get: {
                tags: ["Health"],
                summary: "Verificar estado de la API",
                responses: { 200: { description: "API funcionando correctamente" } },
            },
        },
        "/auth/register": {
            post: {
                tags: ["Auth"],
                summary: "Registrar un nuevo usuario y enviar correo de verificación",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["name", "email", "password"],
                                properties: {
                                    name: { type: "string", example: "Jorge González" },
                                    email: { type: "string", example: "jorge@ejemplo.com" },
                                    password: { type: "string", example: "Password123" },
                                    role: { type: "string", enum: ["attendee", "organizer"], default: "attendee" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Usuario registrado" },
                    400: { description: "Datos inválidos" },
                    409: { description: "Correo ya registrado" },
                },
            },
        },
        "/auth/login": {
            post: {
                tags: ["Auth"],
                summary: "Iniciar sesión con correo y contraseña",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["email", "password"],
                                properties: {
                                    email: { type: "string", example: "jorge@ejemplo.com" },
                                    password: { type: "string", example: "Password123" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Login exitoso (retorna accessToken y refreshToken)" },
                    401: { description: "Credenciales inválidas" },
                },
            },
        },

        "/auth/google": {
            post: {
                tags: ["Auth"],
                summary: "Iniciar sesión con Google OAuth 2.0",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["idToken"],
                                properties: {
                                    idToken: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Login exitoso con Google" },
                    401: { description: "Token de Google inválido" },
                },
            },
        },
        "/auth/refresh-token": {
            post: {
                tags: ["Auth"],
                summary: "Renovar accessToken usando refreshToken (con rotación)",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["refreshToken"],
                                properties: { refreshToken: { type: "string" } },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Tokens renovados" }, 401: { description: "Token inválido o revocado" } },
            },
        },
        "/auth/logout": {
            post: {
                tags: ["Auth"],
                summary: "Cerrar sesión y revocar refreshToken",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "Sesión cerrada" }, 401: { description: "No autorizado" } },
            },
        },
        "/auth/verify-email/{token}": {
            get: {
                tags: ["Auth"],
                summary: "Verificar correo electrónico mediante token de un solo uso",
                parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }],
                responses: { 200: { description: "Correo verificado" }, 400: { description: "Token inválido o expirado" } },
            },
        },
        "/auth/forgot-password": {
            post: {
                tags: ["Auth"],
                summary: "Solicitar enlace de recuperación de contraseña por Amazon SES",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["email"],
                                properties: { email: { type: "string", example: "jorge@ejemplo.com" } },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Solicitud procesada" } },
            },
        },
        "/auth/reset-password/{token}": {
            post: {
                tags: ["Auth"],
                summary: "Restablecer contraseña con token de un solo uso",
                parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["password"],
                                properties: { password: { type: "string", example: "NuevaClave123" } },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Contraseña actualizada" }, 400: { description: "Token inválido o expirado" } },
            },
        },
        "/auth/me": {
            get: {
                tags: ["Auth"],
                summary: "Obtener perfil del usuario autenticado",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "Datos del usuario" }, 401: { description: "No autorizado" } },
            },
        },
        "/admin/stats": {
            get: {
                tags: ["Admin"],
                summary: "Obtener estadísticas globales de la plataforma",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "Estadísticas generales" }, 403: { description: "Requiere rol admin" } },
            },
        },
        "/admin/users": {
            get: {
                tags: ["Admin"],
                summary: "Listar usuarios y organizadores con filtros y paginación",
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: "role", in: "query", schema: { type: "string", enum: ["admin", "organizer", "attendee"] } },
                    { name: "search", in: "query", schema: { type: "string" } },
                    { name: "page", in: "query", schema: { type: "integer", default: 1 } },
                    { name: "limit", in: "query", schema: { type: "integer", default: 10 } },
                ],
                responses: { 200: { description: "Lista paginada de usuarios" } },
            },
        },
        "/admin/users/{id}": {
            get: {
                tags: ["Admin"],
                summary: "Obtener detalle y actividad de un usuario",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
                responses: { 200: { description: "Detalle del usuario" }, 404: { description: "Usuario no encontrado" } },
            },
        },
        "/admin/users/{id}/role": {
            patch: {
                tags: ["Admin"],
                summary: "Cambiar rol de un usuario",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["role"],
                                properties: { role: { type: "string", enum: ["admin", "organizer", "attendee"] } },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Rol actualizado" }, 400: { description: "Operación inválida" } },
            },
        },
        "/admin/bookings": {
            get: {
                tags: ["Admin"],
                summary: "Consultar todas las reservaciones de la plataforma",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "Lista paginada de reservaciones" } },
            },
        },
        "/categories": {
            get: { tags: ["Categories"], summary: "Listar categorías", responses: { 200: { description: "OK" } } },
            post: { tags: ["Categories"], summary: "Crear categoría (Admin)", security: [{ bearerAuth: [] }], responses: { 201: { description: "Creada" } } },
        },
        "/events": {
            get: { tags: ["Events"], summary: "Listar eventos públicos con filtros y paginación", responses: { 200: { description: "OK" } } },
            post: { tags: ["Events"], summary: "Crear evento (Organizer/Admin)", security: [{ bearerAuth: [] }], responses: { 201: { description: "Creado" } } },
        },
        "/reviews/event/{eventId}": {
            get: {
                tags: ["Reviews"],
                summary: "Consultar comentarios y calificaciones de un evento",
                parameters: [{ name: "eventId", in: "path", required: true, schema: { type: "string" } }],
                responses: { 200: { description: "OK" } },
            },
        },
        "/dashboard/organizer/summary": {
            get: {
                tags: ["Dashboard"],
                summary: "Obtener resumen de métricas del organizador",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "OK" } },
            },
        },
        "/dashboard/organizer/events/{eventId}/report": {
            post: {
                tags: ["Reports"],
                summary: "Generar reporte CSV de un evento (invoca la Lambda vía API Gateway)",
                description:
                    "El backend valida que el usuario sea dueño del evento o admin y llama a la función serverless, que consulta MongoDB, genera el CSV, lo guarda en S3 y devuelve una URL pre-firmada de 15 minutos.",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "eventId", in: "path", required: true, schema: { type: "string" } }],
                responses: {
                    200: {
                        description: "Reporte generado",
                        content: {
                            "application/json": {
                                example: {
                                    message: "Reporte generado exitosamente",
                                    reportKey: "reports/events/665f.../1765400000000.csv",
                                    downloadUrl: "https://bucket.s3.amazonaws.com/reports/...",
                                    summary: { eventTitle: "Concierto", confirmedBookings: 12, cancelledBookings: 1, ticketsSold: 30, totalRevenue: 450 },
                                },
                            },
                        },
                    },
                    403: { description: "No es dueño del evento" },
                    502: { description: "El servicio serverless no respondió correctamente" },
                },
            },
        },
        "/dashboard/organizer/reports": {
            get: {
                tags: ["Reports"],
                summary: "Listar los reportes diarios generados por el cron, con URL de descarga",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "Lista de reportes (máximo 10, más recientes primero)" } },
            },
        },
        "/bookings": {
            post: {
                tags: ["Bookings"],
                summary: "Crear reservación atómica y generar entradas digitales",
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            example: { eventId: "665f1c2e9b1e8a0012345678", quantity: 2 },
                        },
                    },
                },
                responses: {
                    201: { description: "Reservación confirmada" },
                    400: { description: "Evento no publicado o ya iniciado" },
                    409: { description: "Sin cupos o reserva duplicada" },
                },
            },
        },
        "/bookings/mine": {
            get: {
                tags: ["Bookings"],
                summary: "Consultar historial de reservaciones propias",
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: "status", in: "query", schema: { type: "string", enum: ["confirmed", "cancelled", "completed"] } },
                    { name: "page", in: "query", schema: { type: "integer" } },
                    { name: "limit", in: "query", schema: { type: "integer" } },
                ],
                responses: { 200: { description: "Lista paginada" } },
            },
        },
        "/bookings/event/{eventId}": {
            get: {
                tags: ["Bookings"],
                summary: "Reservaciones de un evento (organizador dueño o admin)",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "eventId", in: "path", required: true, schema: { type: "string" } }],
                responses: { 200: { description: "Lista paginada" }, 403: { description: "No es dueño del evento" } },
            },
        },
        "/bookings/{id}": {
            get: {
                tags: ["Bookings"],
                summary: "Detalle de una reservación con sus entradas",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
                responses: { 200: { description: "OK" }, 403: { description: "Sin permisos" } },
            },
        },
        "/bookings/{id}/cancel": {
            patch: {
                tags: ["Bookings"],
                summary: "Cancelar reservación y liberar cupos (hasta 24 h antes del evento)",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
                requestBody: {
                    content: { "application/json": { example: { reason: "No podré asistir" } } },
                },
                responses: {
                    200: { description: "Reservación cancelada" },
                    400: { description: "Fuera de plazo o con entradas ya usadas" },
                    403: { description: "No es dueño de la reservación" },
                },
            },
        },
        "/tickets/mine": {
            get: {
                tags: ["Tickets"],
                summary: "Listar entradas digitales propias",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "OK" } },
            },
        },
        "/tickets/{id}": {
            get: {
                tags: ["Tickets"],
                summary: "Obtener entrada digital con imagen QR en base64",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
                responses: { 200: { description: "OK" } },
            },
        },
        "/tickets/validate": {
            post: {
                tags: ["Tickets"],
                summary: "Validar y marcar como usada una entrada QR en puerta (Organizer/Admin)",
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: { "application/json": { example: { code: "EH.<id>.<firma>" } } },
                },
                responses: {
                    200: { description: "Entrada válida" },
                    400: { description: "Código adulterado, entrada cancelada o evento finalizado" },
                    409: { description: "Entrada ya utilizada" },
                },
            },
        },
    },
};

module.exports = swaggerSpec;