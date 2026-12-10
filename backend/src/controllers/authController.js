const authService = require("../services/authService");

exports.register = async (req, res) => {
    const result = await authService.register(req.body);
    return res.status(201).json(result);
};

exports.verifyEmail = async (req, res) => {
    const result = await authService.verifyEmail(req.params.token);
    return res.status(200).json(result);
};

exports.resendVerification = async (req, res) => {
    const result = await authService.resendVerification(req.body.email);
    return res.status(200).json(result);
};

exports.login = async (req, res) => {
    const result = await authService.login(req.body);
    return res.status(200).json(result);
};

exports.googleLogin = async (req, res) => {
    const result = await authService.loginWithGoogle(req.body.idToken);
    return res.status(200).json(result);
};

exports.refreshToken = async (req, res) => {
    const result = await authService.refreshSession(req.body.refreshToken);
    return res.status(200).json(result);
};

exports.logout = async (req, res) => {
    const result = await authService.logout(req.user._id, req.body?.refreshToken);
    return res.status(200).json(result);
};

exports.forgotPassword = async (req, res) => {
    const result = await authService.forgotPassword(req.body.email);
    return res.status(200).json(result);
};

exports.resetPassword = async (req, res) => {
    const result = await authService.resetPassword(
        req.params.token,
        req.body.password
    );
    return res.status(200).json(result);
};

exports.getMe = async (req, res) => {
    return res.status(200).json({ user: req.user });
};