const crypto = require("crypto");

// Formato del código que viaja dentro del QR:
//   EH.<id aleatorio>.<firma HMAC>
// - El id aleatorio (16 bytes) hace que el código sea imposible de adivinar.
// - La firma HMAC-SHA256 (con QR_SECRET) prueba que el código lo emitió este
//   servidor: si alguien inventa o modifica un código, la firma no coincide y
//   se rechaza sin siquiera consultar la base de datos.
const PREFIX = "EH";

const getSecret = () => {
  const secret = process.env.QR_SECRET;
  if (!secret) {
    throw new Error("QR_SECRET no está definido en las variables de entorno");
  }
  return secret;
};

const sign = (id) =>
  crypto.createHmac("sha256", getSecret()).update(id).digest("base64url");

// Genera un código nuevo y firmado para una entrada
const generateTicketCode = () => {
  const id = crypto.randomBytes(16).toString("base64url");
  return `${PREFIX}.${id}.${sign(id)}`;
};

// Verifica que el código tenga el formato correcto y una firma válida.
// Solo prueba que el código es auténtico; si la entrada ya se usó o se canceló
// se valida después contra la base de datos.
const verifyTicketCode = (code) => {
  if (typeof code !== "string") return false;

  const parts = code.split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) return false;

  const [, id, signature] = parts;
  const expected = Buffer.from(sign(id));
  const received = Buffer.from(signature);

  // timingSafeEqual compara en tiempo constante para no filtrar información
  // de la firma por diferencias de tiempo (requiere buffers del mismo largo)
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

module.exports = {
  generateTicketCode,
  verifyTicketCode,
};
