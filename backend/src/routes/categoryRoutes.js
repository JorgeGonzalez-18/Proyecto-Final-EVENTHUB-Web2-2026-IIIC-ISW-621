const express = require("express");
const router = express.Router();
const categoryController = require("../controllers/categoryController");
const { validateRequest } = require("../middlewares/validateRequest");
const {
  createCategorySchema,
  updateCategorySchema,
} = require("../validators/categoryValidator");

// Rutas públicas
router.get("/", categoryController.getCategories);
router.get("/:id", categoryController.getCategoryById);

// Rutas de administraciónn
router.post("/", validateRequest(createCategorySchema), categoryController.createCategory);
router.put("/:id", validateRequest(updateCategorySchema), categoryController.updateCategory);
router.delete("/:id", categoryController.deleteCategory);

module.exports = router;