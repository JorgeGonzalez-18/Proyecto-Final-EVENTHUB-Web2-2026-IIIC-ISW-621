const { z } = require("zod");

const createReviewSchema = z.object({
  body: z.object({
    rating: z.coerce
      .number({ error: "La calificación es obligatoria" })
      .int("La calificación debe ser un número entero")
      .min(1, "La calificación mínima es 1")
      .max(5, "La calificación máxima es 5"),
    comment: z
      .string({ error: "El comentario es obligatorio" })
      .trim()
      .min(3, "El comentario debe tener al menos 3 caracteres")
      .max(1000, "El comentario no puede exceder los 1000 caracteres"),
  }),
});

const updateReviewSchema = z.object({
  body: z
    .object({
      rating: z.coerce
        .number()
        .int("La calificación debe ser un número entero")
        .min(1, "La calificación mínima es 1")
        .max(5, "La calificación máxima es 5")
        .optional(),
      comment: z
        .string()
        .trim()
        .min(3, "El comentario debe tener al menos 3 caracteres")
        .max(1000, "El comentario no puede exceder los 1000 caracteres")
        .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "Debe enviar al menos un campo (rating o comment) para actualizar",
    }),
});

const moderateReviewSchema = z.object({
  body: z.object({
    isHidden: z.boolean({ error: "El campo isHidden debe ser true o false" }),
  }),
});

module.exports = {
  createReviewSchema,
  updateReviewSchema,
  moderateReviewSchema,
};
