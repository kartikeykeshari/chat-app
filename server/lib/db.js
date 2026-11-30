import mongoose from "mongoose";

// Function to connect to the mongodb database
export const connectDB = async () => {
    const mongoUri = process.env.MONGODB_URI?.trim().replace(/\/+$/, "");
    if (!mongoUri) throw new Error("MONGODB_URI is not configured");

    mongoose.connection.on('connected', () => console.log('Database Connected'));
    await mongoose.connect(`${mongoUri}/chat-app`);
}
