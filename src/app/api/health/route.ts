import { NextResponse, connection } from "next/server";
import connectDB from "@/lib/mongodb";

export async function GET() {
  await connection();
  try {
    const mongoose = await connectDB();
    await mongoose.connection.db!.admin().ping();

    return NextResponse.json({
      success: true,
      message: "Geekathon 2K27 database connected successfully",
    });
  } catch (error) {
    console.error("Database connection failed", error instanceof Error ? error.name : "UnknownError");

    return NextResponse.json(
      {
        success: false,
        message: "Database connection failed",
      },
      { status: 503 }
    );
  }
}