const categoryService = require("../services/categoryService");

exports.createCategory = async (req, res) => {
    const category = await categoryService.createCategory(req.body);
    return res.status(201).json(category);
};

exports.getCategories = async (req, res) => {
  const result = await categoryService.getCategories(req.query);
  return res.status(200).json(result);
};

exports.getCategoryById = async (req, res) => {
  const category = await categoryService.getCategoryById(req.params.id);
  return res.status(200).json(category);
};

exports.updateCategory = async (req, res) => {
  const category = await categoryService.updateCategory(req.params.id, req.body);
  return res.status(200).json(category);
};

exports.deleteCategory = async (req, res) => {
  const result = await categoryService.deleteCategory(req.params.id);
  return res.status(200).json(result);
};
