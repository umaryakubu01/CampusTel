import mongoose from "mongoose";
import { logError } from "../utils/logError.js";

// Fail promptly rather than queue USSD requests while the database is offline.
mongoose.set("bufferCommands", false);

mongoose.connection.on("error", (error) =>
  logError("MongoDB connection error", error),
);

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    throw new Error(
      "MONGODB_URI is missing. Add your Atlas connection string to server/.env.",
    );
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully");
  } catch (error) {
    logError("MongoDB could not connect", error);

    throw new Error(
      "Check MONGODB_URI, your Atlas database user/password, Network Access and internet connection.",
    );
  }
}
