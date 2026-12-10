const { z } = require("zod");
const { MAX_TICKETS_PER_BOOKING } = require("../models/Booking");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const createBookingSchema = z.object({
    body: z.object({
        eventId: z
            .string({ error: "El ID del evento es obligatorio" })
            .regex(objectIdRegex, "ID de evento inválido"),
        quantity: z
            .number({ error: "La cantidad de entradas es obligatoria" })
            .int("La cantidad debe ser un número entero")
            .min(1, "Debe reservar al menos 1 entrada")
            .max(
                MAX_TICKETS_PER_BOOKING,
                `No puede reservar más de ${MAX_TICKETS_PER_BOOKING} entradas por reservación`
            ),
    }),
});

const cancelBookingSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "ID de reservación inválido"),
    }),
    body: z
        .object({
            reason: z
                .string()
                .trim()
                .max(300, "El motivo no puede exceder los 300 caracteres")
                .optional(),
        })
        .optional(),
});

const validateTicketSchema = z.object({
    body: z.object({
        code: z
            .string({ error: "El código de la entrada es obligatorio" })
            .trim()
            .min(1, "El código de la entrada es obligatorio"),
    }),
});

module.exports = {
    createBookingSchema,
    cancelBookingSchema,
    validateTicketSchema,
};