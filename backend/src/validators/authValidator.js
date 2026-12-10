const { z } = require("zod");

const registerSchema = z.object({
    body: z.object({
        name: z
            .string({ error: "El nombre completo es obligatorio" })
            .trim()
            .min(2, "El nombre debe tener al menos 2 caracteres")
            .max(40, "El nombre no puede exceder los 40 caracteres"),
        email: z
            .string({ error: "El correo electrónico es obligatorio" })
            .trim()
            .toLowerCase()
            .email("Por favor ingrese un correo electrónico válido"),
        password: z
            .string({ error: "La contraseña es obligatoria" })
            .min(6, "La contraseña debe tener al menos 6 caracteres")
            .max(100, "La contraseña es demasiado larga"),
        role: z
            .enum(["attendee", "organizer"], {
                error: "En el registro público solo se permite rol attendee u organizer",
            })
            .optional()
            .default("attendee"),
    }),
});

const loginSchema = z.object({
    body: z.object({
        email: z
            .string({ error: "El correo electrónico es obligatorio" })
            .trim()
            .toLowerCase()
            .email("Por favor ingrese un correo electrónico válido"),
        password: z
            .string({ error: "La contraseña es obligatoria" })
            .min(1, "La contraseña es obligatoria"),
    }),
});

const refreshTokenSchema = z.object({
    body: z.object({
        refreshToken: z
            .string({ error: "El refreshToken es obligatorio" })
            .min(1, "El refreshToken es obligatorio"),
    }),
});

const forgotPasswordSchema = z.object({
    body: z.object({
        email: z
            .string({ error: "El correo electrónico es obligatorio" })
            .trim()
            .toLowerCase()
            .email("Por favor ingrese un correo electrónico válido"),
    }),
});

const resetPasswordSchema = z.object({
    params: z.object({
        token: z.string().min(1, "El token es obligatorio"),
    }),
    body: z.object({
        password: z
            .string({ error: "La nueva contraseña es obligatoria" })
            .min(6, "La nueva contraseña debe tener al menos 6 caracteres")
            .max(100, "La contraseña es demasiado larga"),
    }),
});

const googleAuthSchema = z.object({
    body: z.object({
        idToken: z
            .string({ error: "El idToken de Google es obligatorio" })
            .min(1, "El idToken de Google es obligatorio"),
    }),
});

module.exports = {
    registerSchema,
    loginSchema,
    refreshTokenSchema,
    forgotPasswordSchema,
    resetPasswordSchema,
    googleAuthSchema,
};