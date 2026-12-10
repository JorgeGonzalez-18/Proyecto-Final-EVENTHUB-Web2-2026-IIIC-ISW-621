const mongoose = require("mongoose");

// Máximo de entradas que un asistente puede reservar en una sola reservación
const MAX_TICKETS_PER_BOOKING = 10;

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "El asistente es obligatorio"],
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: [true, "El evento es obligatorio"],
    },
    quantity: {
      type: Number,
      required: [true, "La cantidad de entradas es obligatoria"],
      min: [1, "Debe reservar al menos 1 entrada"],
      max: [MAX_TICKETS_PER_BOOKING, `No puede reservar más de ${MAX_TICKETS_PER_BOOKING} entradas por reservación`],
      validate: {
        validator: Number.isInteger,
        message: "La cantidad de entradas debe ser un número entero",
      },
    },
    // Se guarda el precio al momento de reservar: si el organizador cambia
    // el precio del evento después, la reservación conserva su valor original
    unitPrice: {
      type: Number,
      required: true,
      min: [0, "El precio no puede ser negativo"],
    },
    totalPrice: {
      type: Number,
      required: true,
      min: [0, "El total no puede ser negativo"],
    },
    status: {
      type: String,
      enum: {
        values: ["confirmed", "cancelled", "completed"],
        message: "Estado inválido. Solo: confirmed, cancelled, completed",
      },
      default: "confirmed",
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxLength: [300, "El motivo de cancelación no puede exceder los 300 caracteres"],
      default: null,
    },
    // Lo marca el cron diario al enviar el recordatorio del evento (evita duplicados)
    reminderSentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Historial del asistente ordenado por fecha ("Mis reservaciones")
bookingSchema.index({ user: 1, createdAt: -1 });

// Reservaciones de un evento por estado (organizador, dashboard, cron job)
bookingSchema.index({ event: 1, status: 1 });

// Regla de negocio: un asistente solo puede tener UNA reservación activa por evento.
// Si quiere más entradas, usa "quantity". El índice es parcial: las reservaciones
// canceladas o completadas no cuentan, así puede volver a reservar tras cancelar.
bookingSchema.index(
  { user: 1, event: 1 },
  { unique: true, partialFilterExpression: { status: "confirmed" } }
);

module.exports = mongoose.model("Booking", bookingSchema);
module.exports.MAX_TICKETS_PER_BOOKING = MAX_TICKETS_PER_BOOKING;
