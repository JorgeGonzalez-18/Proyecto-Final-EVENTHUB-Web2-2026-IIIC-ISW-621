const { z } = require("zod");

const createCategorySchema = z.object({
  body: z.object({
    name: z
      .string({ error: "El nombre de la categoría es obligatorio" })
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres")
      .max(50, "El nombre no puede exceder los 50 caracteres"),
    description: z
      .string()
      .trim()
      .max(300, "La descripción no puede exceder los 300 caracteres")
      .optional(),
    isActive: z.boolean().optional(),
  }),
});
const updateCategorySchema = z.object({
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, "El nombre debe tener al menos 2 caracteres")
        .max(50, "El nombre no puede exceder los 50 caracteres")
        .optional(),
      description: z
        .string()
        .trim()
        .max(300, "La descripción no puede exceder los 300 caracteres")
        .optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "Debe enviar al menos un campo para actualizar",
    }),
});
module.exports = {
  createCategorySchema,
  updateCategorySchema,
};
