const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const updateUserRoleSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "ID de usuario inválido"),
    }),
    body: z.object({
        role: z.enum(["admin", "organizer", "attendee"], {
            error: "Rol inválido. Solo se permite: admin, organizer o attendee",
        }),
    }),
});

const userIdParamSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "ID de usuario inválido"),
    }),
});

module.exports = {
    updateUserRoleSchema,
    userIdParamSchema,
};