const mongoose = require("mongoose");

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "El nombre del evento es obligatorio"],
      trim: true,
      minLength: [3, "El nombre debe tener al menos 3 caracteres"],
      maxLength: [120, "El nombre no puede exceder los 120 caracteres"],
    },
    description: {
      type: String,
      required: [true, "La descripción del evento es obligatoria"],
      trim: true,
      minLength: [10, "La descripción debe tener al menos 10 caracteres"],
      maxLength: [2000, "La descripción no puede exceder los 2000 caracteres"],
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: [true, "La categoría es obligatoria"],
    },
    coverImage: {
      type: imageSchema,
      default: null,
    },
    gallery: {
      type: [imageSchema],
      default: [],
    },
    location: {
      type: String,
      required: [true, "La ubicación es obligatoria"],
      trim: true,
      maxLength: [200, "La ubicación no puede exceder los 200 caracteres"],
    },
    date: {
      type: Date,
      required: [true, "La fecha y hora del evento son obligatorias"],
    },
    endDate: {
      type: Date,
      default: null,
    },
    capacity: {
      type: Number,
      required: [true, "La capacidad máxima es obligatoria"],
      min: [1, "La capacidad debe ser al menos 1"],
    },
    availableSpots: {
      type: Number,
      min: [0, "Los espacios disponibles no pueden ser negativos"],
    },
    price: {
      type: Number,
      default: 0,
      min: [0, "El precio no puede ser negativo"],
    },
    status: {
      type: String,
      enum: {
        values: ["draft", "published", "cancelled", "finished"],
        message: "Estado inválido. Solo: draft, published, cancelled, finished",
      },
      default: "draft",
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "El organizador es obligatorio"],
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Al crear un evento nuevo, si no se enviaron availableSpots, inicia igual a capacity
eventSchema.pre("validate", async function () {
  if (this.isNew && (this.availableSpots === undefined || this.availableSpots === null)) {
    this.availableSpots = this.capacity;
  }

  if (this.availableSpots > this.capacity) {
    throw new Error("Los espacios disponibles no pueden superar la capacidad máxima");
  }

  if (this.endDate && this.date && this.endDate < this.date) {
    throw new Error("La fecha de finalización no puede ser anterior a la fecha de inicio");
  }
});

// Índices para acelerar filtros, búsquedas y dashboard
eventSchema.index({ status: 1, date: 1 });
eventSchema.index({ category: 1 });
eventSchema.index({ organizer: 1 });
eventSchema.index({ title: "text", description: "text", location: "text" });

module.exports = mongoose.model("Event", eventSchema);
