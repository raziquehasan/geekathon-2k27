import mongoose from "mongoose";

let connection: Promise<typeof mongoose> | null = null;

export default async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is missing");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!connection) {
    connection = mongoose.connect(uri, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000,
    });
  }

  try {
    return await connection;
  } finally {
    connection = null;
  }
}