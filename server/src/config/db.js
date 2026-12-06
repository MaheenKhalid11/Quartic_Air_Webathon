import mongoose from 'mongoose';
import { env } from './env.js';

let connecting = null;

// Safe to call on every request: reuses the open connection (serverless instances stay warm between requests).
export function connectDb() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    mongoose.set('strictQuery', true);
    connecting = mongoose
      .connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 15000, maxPoolSize: 5 })
      .then(() => console.log(`MongoDB connected (${mongoose.connection.name})`))
      .catch((err) => {
        connecting = null;
        throw err;
      });
  }
  return connecting;
}
