const { MongoClient } = require("mongodb");
const { S3Client, PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");

const s3 = new S3Client({ region: process.env.AWS_REGION || "us-east-1" });
const ses = new SESClient({
    region: process.env.SES_REGION || process.env.AWS_REGION || "us-east-1",
});

// La conexión se reutiliza entre invocaciones mientras el contenedor de Lambda siga vivo
let cachedClient = null;
const getDb = async () => {
    if (!cachedClient) {
        cachedClient = new MongoClient(process.env.MONGODB_URI);
        await cachedClient.connect();
    }
    return cachedClient.db();
};

const uploadCsv = async (key, csvContent) => {
    await s3.send(
        new PutObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: key,
            Body: Buffer.from(csvContent, "utf-8"),
            ContentType: "text/csv; charset=utf-8",
        })
    );
};

const getDownloadUrl = (key, expiresIn = 900) =>
    getSignedUrl(s3, new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET, Key: key }), {
        expiresIn,
    });

const sendEmail = async ({ to, subject, html, text }) => {
    const from = process.env.SES_FROM_EMAIL;
    if (!from) {
        throw new Error("SES_FROM_EMAIL no está configurado");
    }

    await ses.send(
        new SendEmailCommand({
            Source: `EventHub <${from}>`,
            Destination: { ToAddresses: [to] },
            Message: {
                Subject: { Data: subject, Charset: "UTF-8" },
                Body: {
                    Html: { Data: html, Charset: "UTF-8" },
                    Text: { Data: text, Charset: "UTF-8" },
                },
            },
        })
    );
};

module.exports = { getDb, uploadCsv, getDownloadUrl, sendEmail };
