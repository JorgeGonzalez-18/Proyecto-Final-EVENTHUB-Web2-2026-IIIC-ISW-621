const express = require("express");
const router = express.Router();

const adminController = require("../controllers/adminController");
const { authenticate } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/roleMiddleware");
const { validateRequest } = require("../middlewares/validateRequest");
const {
    updateUserRoleSchema,
    userIdParamSchema,
} = require("../validators/adminValidator");

// Todas las rutas de este módulo requieren estar autenticado y tener rol 'admin'
router.use(authenticate, authorize("admin"));

router.get("/stats", adminController.getStats);
router.get("/users", adminController.listUsers);
router.get(
    "/users/:id",
    validateRequest(userIdParamSchema),
    adminController.getUserById
);
router.patch(
    "/users/:id/role",
    validateRequest(updateUserRoleSchema),
    adminController.updateUserRole
);
router.get("/bookings", adminController.listAllBookings);

module.exports = router;