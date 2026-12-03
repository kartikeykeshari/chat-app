import mongoose from "mongoose";
import User from "../models/User.js";
import Message from "../models/Message.js";

// Function to connect to the mongodb database
export const connectDB = async () => {
    const mongoUri = process.env.MONGODB_URI?.trim().replace(/\/+$/, "");
    if (!mongoUri) throw new Error("MONGODB_URI is not configured");

    mongoose.connection.on('connected', () => console.log('Database Connected'));
    await mongoose.connect(`${mongoUri}/chat-app`, { autoIndex: false });

    // Phone-based accounts need unique sparse indexes so legacy email accounts
    // without phone numbers continue to work.
    const userIndexes = await User.collection.indexes().catch(() => []);
    const legacyEmailIndex = userIndexes.find((index) => index.key?.email === 1 && index.unique && !index.sparse);
    if (legacyEmailIndex) await User.collection.dropIndex(legacyEmailIndex.name);
    await User.createIndexes();
    await Message.createIndexes();
}
