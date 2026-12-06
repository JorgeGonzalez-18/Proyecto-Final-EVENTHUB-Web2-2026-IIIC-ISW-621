const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const createEventSchema = z.object({
  body: z.object({
    title: z
      .string({ error: "El nombre del evento es obligatorio" })
      .trim()
      .min(3, "El nombre debe tener al menos 3 caracteres")
      .max(120, "El nombre no puede exceder los 120 caracteres"),
    description: z
      .string({ error: "La descripción del evento es obligatoria" })
      .trim()
      .min(10, "La descripción debe tener al menos 10 caracteres")
      .max(2000, "La descripción no puede exceder los 2000 caracteres"),
    category: z
      .string({ error: "La categoría es obligatoria" })
      .regex(objectIdRegex, "El ID de categoría no es válido"),
    location: z
      .string({ error: "La ubicación es obligatoria" })
      .trim()
      .min(2, "La ubicación debe tener al menos 2 caracteres")
      .max(200, "La ubicación no puede exceder los 200 caracteres"),
    date: z
      .string({ error: "La fecha y hora del evento son obligatorias" })
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: "La fecha del evento no tiene un formato válido",
      }),
    endDate: z
      .string()
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: "La fecha de finalización no tiene un formato válido",
      })
      .optional()
      .nullable(),
    capacity: z.coerce
      .number({ error: "La capacidad máxima es obligatoria" })
      .int("La capacidad debe ser un número entero")
      .min(1, "La capacidad debe ser al menos 1"),
    price: z.coerce
      .number()
      .min(0, "El precio no puede ser negativo")
      .optional()
      .default(0),
    status: z.enum(["draft", "published"]).optional().default("draft"),
  }),
});

const updateEventSchema = z.object({
  body: z
    .object({
      title: z
        .string()
        .trim()
        .min(3, "El nombre debe tener al menos 3 caracteres")
        .max(120, "El nombre no puede exceder los 120 caracteres")
        .optional(),
      description: z
        .string()
        .trim()
        .min(10, "La descripción debe tener al menos 10 caracteres")
        .max(2000, "La descripción no puede exceder los 2000 caracteres")
        .optional(),
      category: z
        .string()
        .regex(objectIdRegex, "El ID de categoría no es válido")
        .optional(),
      location: z
        .string()
        .trim()
        .min(2, "La ubicación debe tener al menos 2 caracteres")
        .max(200, "La ubicación no puede exceder los 200 caracteres")
        .optional(),
      date: z
        .string()
        .refine((val) => !Number.isNaN(Date.parse(val)), {
          message: "La fecha del evento no tiene un formato válido",
        })
        .optional(),
      endDate: z
        .string()
        .refine((val) => !Number.isNaN(Date.parse(val)), {
          message: "La fecha de finalización no tiene un formato válido",
        })
        .optional()
        .nullable(),
      capacity: z.coerce
        .number()
        .int("La capacidad debe ser un número entero")
        .min(1, "La capacidad debe ser al menos 1")
        .optional(),
      price: z.coerce
        .number()
        .min(0, "El precio no puede ser negativo")
        .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "Debe enviar al menos un campo para actualizar",
    }),
});

module.exports = {
  createEventSchema,
  updateEventSchema,
};