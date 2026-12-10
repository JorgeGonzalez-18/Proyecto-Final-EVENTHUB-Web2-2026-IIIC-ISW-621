const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();

const authController = require("../controllers/authController");
const { authenticate } = require("../middlewares/authMiddleware");
const { validateRequest } = require("../middlewares/validateRequest");
const {
    registerSchema,
    loginSchema,
    refreshTokenSchema,
    forgotPasswordSchema,
    resetPasswordSchema,
    googleAuthSchema,
} = require("../validators/authValidator");

// Rate limiting estricto contra fuerza bruta en rutas sensibles de autenticación
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 20, // Máximo 20 intentos por IP en 15 min
    skip: () => process.env.NODE_ENV === "test",
    message: {
        error: "Demasiados intentos de autenticación, intente de nuevo en 15 minutos",
    },
});

router.post(
    "/register",
    authLimiter,
    validateRequest(registerSchema),
    authController.register
);
router.post(
    "/login",
    authLimiter,
    validateRequest(loginSchema),
    authController.login
);
router.post(
    "/google",
    authLimiter,
    validateRequest(googleAuthSchema),
    authController.googleLogin
);
router.post(
    "/refresh-token",
    validateRequest(refreshTokenSchema),
    authController.refreshToken
);
router.post("/logout", authenticate, authController.logout);

router.get("/verify-email/:token", authController.verifyEmail);
router.post(
    "/resend-verification",
    authLimiter,
    validateRequest(forgotPasswordSchema),
    authController.resendVerification
);

router.post(
    "/forgot-password",
    authLimiter,
    validateRequest(forgotPasswordSchema),
    authController.forgotPassword
);
router.post(
    "/reset-password/:token",
    validateRequest(resetPasswordSchema),
    authController.resetPassword
);

router.get("/me", authenticate, authController.getMe);

module.exports = router;