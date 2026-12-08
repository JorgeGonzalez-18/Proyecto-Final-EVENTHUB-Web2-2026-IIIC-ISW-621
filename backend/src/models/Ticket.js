const mongoose = require("mongoose");

// Cada reservación genera una entrada digital por cada espacio reservado.
// El "code" es lo que viaja dentro del QR: un identificador aleatorio firmado
// con HMAC (se genera en el servicio de tickets), por lo que no se puede adivinar
// ni falsificar sin conocer el secreto del servidor.
const ticketSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: [true, "La reservación es obligatoria"],
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: [true, "El evento es obligatorio"],
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "El asistente es obligatorio"],
    },
    code: {
      type: String,
      required: [true, "El código de la entrada es obligatorio"],
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: {
        values: ["valid", "used", "cancelled"],
        message: "Estado inválido. Solo: valid, used, cancelled",
      },
      default: "valid",
    },
    // Datos del escaneo en puerta
    usedAt: {
      type: Date,
      default: null,
    },
    validatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// "Mis entradas" del asistente
ticketSchema.index({ user: 1, createdAt: -1 });

// Entradas de una reservación (para cancelarlas todas juntas)
ticketSchema.index({ booking: 1 });

// Control de acceso del organizador: entradas usadas/válidas por evento
ticketSchema.index({ event: 1, status: 1 });

module.exports = mongoose.model("Ticket", ticketSchema);
