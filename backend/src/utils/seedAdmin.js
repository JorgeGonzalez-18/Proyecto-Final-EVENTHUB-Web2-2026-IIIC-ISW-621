require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const seedAdmin = async () => {
    await connectDB();

    const email = process.env.ADMIN_EMAIL || "admin@eventhub.com";
    const password = process.env.ADMIN_PASSWORD || "Admin123456";
    const name = process.env.ADMIN_NAME || "Administrador EventHub";

    const existing = await User.findOne({ email });
    if (existing) {
        existing.role = "admin";
        existing.isEmailVerified = true;
        await existing.save();
        console.log(`Usuario ${email} actualizado a rol 'admin'.`);
    } else {
        await User.create({
            name,
            email,
            password,
            role: "admin",
            authProvider: "local",
            isEmailVerified: true,
        });
        console.log(`Administrador inicial creado: ${email}`);
    }

    await mongoose.connection.close();
    process.exit(0);
};

seedAdmin().catch((err) => {
    console.error("Error ejecutando seedAdmin:", err);
    process.exit(1);
});