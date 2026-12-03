const { createError } = require("./errorHandler");

/**
 * Middleware para restringir acceso según el rol del usuario
 * Uso en rutas: authorize("admin") o authorize("admin", "organizer")
 */
const authorize = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            throw createError(401, "No autenticado: Debe iniciar sesión primero");
        }

        if (!allowedRoles.includes(req.user.role)) {
            throw createError(
                403,
                `Acceso denegado: Se requiere rol [${allowedRoles.join(
                    ", "
                )}], pero su rol es '${req.user.role}'`
            );
        }

        next();
    };
};

module.exports = { authorize };