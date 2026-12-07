const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const multerS3 = require("multer-s3");
const { s3Client } = require("../config/s3");
const { createError } = require("./errorHandler");

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(createError(400, "Formato de imagen no permitido. Solo JPG, PNG o WEBP"), false);
  }
};

const s3Storage = multerS3({
  s3: s3Client,
  bucket: (req, file, cb) => {
    const bucket = process.env.AWS_S3_BUCKET;
    if (!bucket) {
      return cb(createError(500, "AWS_S3_BUCKET no está configurado en el servidor"));
    }
    cb(null, bucket);
  },
  contentType: multerS3.AUTO_CONTENT_TYPE,
  key: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    cb(null, `events/${uniqueName}`);
  },
});

const upload = multer({
  storage: s3Storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
});

const uploadEventCover = upload.single("coverImage");
const uploadEventGallery = upload.array("gallery", 5);
const uploadEventImages = upload.fields([
  { name: "coverImage", maxCount: 1 },
  { name: "gallery", maxCount: 5 },
]);

module.exports = {
  uploadEventCover,
  uploadEventGallery,
  uploadEventImages,
};
