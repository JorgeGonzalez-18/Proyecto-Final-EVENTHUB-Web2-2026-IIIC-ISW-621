const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongoServer;

// Variables de entorno de prueba (no usan secretos reales ni Atlas)
process.env.JWT_SECRET = "test_jwt_secret_eventhub_2026";
process.env.JWT_EXPIRES_IN = "1h";

const connectTestDB = async () => {
  mongoServer = await MongoMemoryServer.create({
    binary: { version: "6.0.14" },
  });
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
};

const clearTestDB = async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
};

const closeTestDB = async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
  if (mongoServer) {
    await mongoServer.stop();
  }
};

module.exports = {
  connectTestDB,
  clearTestDB,
  closeTestDB,
};