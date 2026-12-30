import app from '../server/src/app.js';
import { connectDatabase } from '../server/src/config/db.js';

export default async function handler(req, res) {
  try {
    await connectDatabase();
    return app(req, res);
  } catch (error) {
    console.error('Database connection failed:', error.message);
    return res.status(503).json({
      message: 'Database temporarily unavailable. Please try again shortly.'
    });
  }
}
