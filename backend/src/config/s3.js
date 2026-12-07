const { S3Client, DeleteObjectCommand } = require("@aws-sdk/client-s3");

const s3Config = {
  region: process.env.AWS_REGION || "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
  },
};

// Soporte opcional para proveedores compatibles con S3 
if (process.env.AWS_S3_ENDPOINT) {
  s3Config.endpoint = process.env.AWS_S3_ENDPOINT;
}

const s3Client = new S3Client(s3Config);

// Eliminar un archivo del bucket usando su key
const deleteFromS3 = async (key) => {
  if (!key || !process.env.AWS_S3_BUCKET) return;

  const command = new DeleteObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
  });

  await s3Client.send(command);
};

// Obtener la URL pública del archivo subido
const getPublicFileUrl = (file) => {
  if (process.env.AWS_S3_PUBLIC_URL) {
    return `${process.env.AWS_S3_PUBLIC_URL.replace(/\/$/, "")}/${file.key}`;
  }
  return file.location;
};

module.exports = {
  s3Client,
  deleteFromS3,
  getPublicFileUrl,
};