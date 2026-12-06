// Vercel serverless entry: every path is rewritten here (see vercel.json).
import { connectDb } from '../src/config/db.js';
import { createApp } from '../src/app.js';

const app = createApp();

export default async function handler(req, res) {
  try {
    await connectDb();
  } catch (err) {
    console.error('Database connection failed:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: { code: 'DB_UNAVAILABLE', message: 'The service is temporarily unavailable. Please try again shortly.' } }));
  }
  return app(req, res);
}
