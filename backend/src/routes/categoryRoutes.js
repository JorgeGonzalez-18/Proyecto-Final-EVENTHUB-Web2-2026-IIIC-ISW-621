const express = require("express");
const router = express.Router();
const categoryController = require("../controllers/categoryController");
const { authenticate } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/roleMiddleware");
const { validateRequest } = require("../middlewares/validateRequest");
const {
  createCategorySchema,
  updateCategorySchema,
} = require("../validators/categoryValidator");

// Rutas públicas
router.get("/", categoryController.getCategories);
router.get("/:id", categoryController.getCategoryById);

// Rutas protegidas: solo administradores
router.post(
  "/",
  authenticate,
  authorize("admin"),
  validateRequest(createCategorySchema),
  categoryController.createCategory
);
router.put(
  "/:id",
  authenticate,
  authorize("admin"),
  validateRequest(updateCategorySchema),
  categoryController.updateCategory
);
router.delete(
  "/:id",
  authenticate,
  authorize("admin"),
  categoryController.deleteCategory
);

module.exports = router;