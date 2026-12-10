const { SESClient } = require("@aws-sdk/client-ses");

const sesConfig = {
    region: process.env.AWS_SES_REGION || process.env.AWS_REGION || "us-east-1",
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
    },
};

const sesClient = new SESClient(sesConfig);

module.exports = { sesClient };