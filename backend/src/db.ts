import mongoose from "mongoose";
import { env } from "./env";

// Vercel serves the Express app directly and never runs server.ts, so the
// connection has to be created on demand. Disable buffering or a missing
// database makes every request hang until the platform kills it.
mongoose.set("bufferCommands", false);

let connecting: Promise<typeof mongoose> | null = null;
let seeding: Promise<void> | null = null;

function logDbError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown database error";
  console.error("[api] MongoDB connection failed", {
    name: error instanceof Error ? error.name : "UnknownError",
    message: message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[redacted]").slice(0, 300),
  });
}

export function connectDb(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  if (!connecting) {
    connecting = mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      socketTimeoutMS: 20000,
    }).catch((error: unknown) => {
      connecting = null;
      logDbError(error);
      throw error;
    });
  }
  return connecting;
}

// One attempt per process. Existing slugs are left alone, so this only fills a new database.
export function ensureDb(): Promise<void> {
  if (!seeding) {
    seeding = connectDb().then(async () => {
      const { seedIfEmpty } = await import("./seed");
      await seedIfEmpty();
    }).catch((error: unknown) => {
      seeding = null;
      throw error;
    });
  }
  return seeding;
}
