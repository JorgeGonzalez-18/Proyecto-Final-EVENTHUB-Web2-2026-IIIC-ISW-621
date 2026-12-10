const { OAuth2Client } = require("google-auth-library");
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const User = require("../models/User");
const { createError } = require("../middlewares/errorHandler");
const {
    generateAccessToken,
    generateRefreshToken,
    verifyRefreshToken,
    generateRandomToken,
    hashToken,
} = require("../utils/tokenHelper");
const {
    sendVerificationEmail,
    sendPasswordResetEmail,
} = require("./emailService");

const register = async ({ name, email, password, role }) => {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
        throw createError(409, "Ya existe una cuenta registrada con este correo");
    }

    // Doble capa de seguridad: nunca permitir registro directo como admin
    const safeRole = role === "organizer" ? "organizer" : "attendee";

    const { rawToken, hashedToken } = generateRandomToken();

    const user = await User.create({
        name,
        email,
        password,
        role: safeRole,
        authProvider: "local",
        isEmailVerified: false,
        emailVerificationToken: hashedToken,
        emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 horas
    });

    await sendVerificationEmail(user, rawToken);

    return {
        user,
        message:
            "Usuario registrado exitosamente. Por favor verifica tu correo electrónico.",
    };
};

const verifyEmail = async (rawToken) => {
    const hashedToken = hashToken(rawToken);

    const user = await User.findOne({
        emailVerificationToken: hashedToken,
        emailVerificationExpires: { $gt: Date.now() },
    }).select("+emailVerificationToken +emailVerificationExpires");

    if (!user) {
        throw createError(400, "El enlace de verificación es inválido o ha expirado");
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = null;
    user.emailVerificationExpires = null;
    await user.save();

    return { message: "Correo electrónico verificado correctamente" };
};

const resendVerification = async (email) => {
    const user = await User.findOne({ email });
    if (!user) {
        throw createError(404, "No existe un usuario con ese correo electrónico");
    }

    if (user.isEmailVerified) {
        throw createError(400, "Este correo electrónico ya está verificado");
    }

    const { rawToken, hashedToken } = generateRandomToken();
    user.emailVerificationToken = hashedToken;
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    await sendVerificationEmail(user, rawToken);

    return { message: "Se ha reenviado el correo de verificación" };
};

const login = async ({ email, password }) => {
    const user = await User.findOne({ email }).select("+password +refreshTokens");

    if (!user || !user.password) {
        throw createError(401, "Credenciales inválidas");
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
        throw createError(401, "Credenciales inválidas");
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Guardamos máximo las últimas 5 sesiones activas por usuario
    user.refreshTokens = [...user.refreshTokens.slice(-4), refreshToken];
    await user.save();

    return {
        user,
        accessToken,
        refreshToken,
    };
};

const refreshSession = async (refreshToken) => {
    let decoded;
    try {
        decoded = verifyRefreshToken(refreshToken);
    } catch (err) {
        throw createError(401, "Refresh token inválido o expirado");
    }

    const user = await User.findById(decoded.id).select("+refreshTokens");
    if (!user || !user.refreshTokens.includes(refreshToken)) {
        throw createError(401, "Sesión revocada o inexistente");
    }

    // Rotación de refresh token: quitamos el usado y emitimos uno nuevo
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    user.refreshTokens = user.refreshTokens
        .filter((t) => t !== refreshToken)
        .concat(newRefreshToken);
    await user.save();

    return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
    };
};

const logout = async (userId, refreshToken) => {
    if (refreshToken) {
        await User.findByIdAndUpdate(userId, {
            $pull: { refreshTokens: refreshToken },
        });
    } else {
        await User.findByIdAndUpdate(userId, {
            $set: { refreshTokens: [] },
        });
    }

    return { message: "Sesión cerrada correctamente" };
};

const forgotPassword = async (email) => {
    const user = await User.findOne({ email });

    // Por seguridad (OWASP), no revelamos si el correo existe o no en el sistema
    if (!user) {
        return {
            message:
                "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña",
        };
    }

    if (user.authProvider === "google" && !user.password) {
        throw createError(
            400,
            "Esta cuenta usa inicio de sesión con Google. Inicia sesión directamente con Google."
        );
    }

    const { rawToken, hashedToken } = generateRandomToken();
    user.passwordResetToken = hashedToken;
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hora
    await user.save();

    await sendPasswordResetEmail(user, rawToken);

    return {
        message:
            "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña",
    };
};

const resetPassword = async (rawToken, newPassword) => {
    const hashedToken = hashToken(rawToken);

    const user = await User.findOne({
        passwordResetToken: hashedToken,
        passwordResetExpires: { $gt: Date.now() },
    }).select("+passwordResetToken +passwordResetExpires +refreshTokens");

    if (!user) {
        throw createError(
            400,
            "El enlace de restablecimiento es inválido o ha expirado"
        );
    }

    user.password = newPassword; // El hook pre('save') la hasheará automáticamente
    user.passwordResetToken = null;
    user.passwordResetExpires = null;
    user.refreshTokens = []; // Invalidamos sesiones anteriores por seguridad
    await user.save();

    return { message: "Contraseña restablecida correctamente" };
};

const loginWithGoogle = async (idToken) => {
    if (!process.env.GOOGLE_CLIENT_ID) {
        throw createError(500, "GOOGLE_CLIENT_ID no está configurado en el servidor");
    }

    let ticket;
    try {
        ticket = await googleClient.verifyIdToken({
            idToken,
            audience: process.env.GOOGLE_CLIENT_ID,
        });
    } catch (err) {
        throw createError(401, "Token de Google inválido o expirado");
    }

    const payload = ticket.getPayload();
    const { sub: googleId, email, name, picture } = payload;

    if (!email) {
        throw createError(400, "La cuenta de Google no proporcionó un correo válido");
    }

    let user = await User.findOne({ email: email.toLowerCase() }).select("+refreshTokens");

    if (!user) {
        // Primera vez que entra con Google: creamos su cuenta
        user = await User.create({
            name: name || email.split("@")[0],
            email: email.toLowerCase(),
            authProvider: "google",
            googleId,
            avatar: picture || null,
            isEmailVerified: true, // Google ya verificó el correo
            role: "attendee",
        });
    } else if (!user.googleId) {
        // Ya existía cuenta local con ese correo: la vinculamos con Google
        user.googleId = googleId;
        user.isEmailVerified = true;
        if (!user.avatar && picture) user.avatar = picture;
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    user.refreshTokens = [...(user.refreshTokens || []).slice(-4), refreshToken];
    await user.save();

    return {
        user,
        accessToken,
        refreshToken,
    };
};

module.exports = {
    register,
    verifyEmail,
    resendVerification,
    login,
    refreshSession,
    logout,
    forgotPassword,
    resetPassword,
    loginWithGoogle,
};