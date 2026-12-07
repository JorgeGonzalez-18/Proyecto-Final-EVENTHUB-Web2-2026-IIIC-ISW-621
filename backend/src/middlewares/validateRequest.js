const validateRequest = (schema) => (req, res, next) => {
  const result = schema.safeParse({
    body: req.body,
    params: req.params,
    query: req.query,
  });

  if (!result.success) {
    const messages = result.error.issues.map((issue) => issue.message);
    return res.status(400).json({
      error: "Error de validación",
      details: messages,
    });
  }

  if (result.data.body) {
    req.body = result.data.body;
  }

  next();
};

module.exports = { validateRequest };