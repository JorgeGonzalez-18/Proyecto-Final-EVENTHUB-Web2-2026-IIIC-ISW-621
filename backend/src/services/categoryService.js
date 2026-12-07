const Category = require("../models/Category");
const Event = require("../models/Event");
const { paginate } = require("../middlewares/queryHelper");
const { createError } = require("../middlewares/errorHandler");

const createCategory = async (data) => {
  const existing = await Category.findOne({
    name: { $regex: `^${data.name.trim()}$`, $options: "i" },
  });
  if (existing) {
    throw createError(409, "Ya existe una categoría con ese nombre");
  }
  const category = await Category.create(data);
  return category;
};
const getCategories = async (queryParams) => {
  const baseFilter = {};
  // Por defecto solo se muestran categorías activas, salvo que se pida includeInactive=true
  if (queryParams.includeInactive !== "true") {
    baseFilter.isActive = true;
  }
  return await paginate(Category, queryParams, {
    baseFilter,
    allowedSort: ["name", "createdAt"],
    defaultSort: { name: 1 },
    searchFields: ["name", "description"],
  });
};
const getCategoryById = async (id) => {
  const category = await Category.findById(id);
  if (!category) {
    throw createError(404, "Categoría no encontrada");
  }
  return category;
};
const updateCategory = async (id, data) => {
  const category = await Category.findById(id);
  if (!category) {
    throw createError(404, "Categoría no encontrada");
  }
  if (data.name !== undefined) category.name = data.name;
  if (data.description !== undefined) category.description = data.description;
  if (data.isActive !== undefined) category.isActive = data.isActive;

  // Usamos save() para que el hook pre("validate") regenere el slug si cambió el nombre
  await category.save();
  return category;
};
const deleteCategory = async (id) => {
  const category = await Category.findById(id);
  if (!category) {
    throw createError(404, "Categoría no encontrada");
  }
  // Borrado protegido: no eliminar si tiene eventos asociados
  const linkedEvent = await Event.findOne({ category: category._id });
  if (linkedEvent) {
    throw createError(
      409,
      "No se puede eliminar la categoría porque tiene eventos asociados. Puede desactivarla con isActive: false"
    );
  }
  await Category.findByIdAndDelete(id);
  return { message: "Categoría eliminada exitosamente" };
};
module.exports = {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
};