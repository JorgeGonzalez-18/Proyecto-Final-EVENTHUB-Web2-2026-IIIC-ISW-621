const User = require("../models/User");
const { verifyAccessToken } = require("../utils/tokenHelper");
const { createError } = require("./errorHandler");

const authenticate = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    // 1. Validar cabecera Authorization
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        throw createError(401, "No autorizado: Token de acceso no proporcionado");
    }

    // 2. Extraer y verificar el JWT
    const token = authHeader.split(" ")[1];

    let decoded;
    try {
        decoded = verifyAccessToken(token);
    } catch (err) {
        if (err.name === "TokenExpiredError") {
            throw createError(401, "Token expirado, por favor renueve su sesión");
        }
        throw createError(401, "Token inválido o corrupto");
    }

    // 3. Buscar usuario en la BD
    const user = await User.findById(decoded.id);
    if (!user) {
        throw createError(401, "El usuario asociado al token ya no existe");
    }

    // 4. Inyectar usuario y continuar al controlador
    req.user = user;
    next();
};

module.exports = { authenticate };