import QRCode from 'qrcode';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { networkInterfaces } from 'node:os';

import registrationRoutes from './routes/registrationRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: false
}));

app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
});

const configuredClientOrigins = new Set([
  ...(process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map(v => v.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  ...[process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter(Boolean)
    .map(domain => `https://${domain}`)
]);
const localInterfaceAddresses = new Set(
  Object.values(networkInterfaces())
    .flat()
    .filter(Boolean)
    .map(({ address }) => address.toLowerCase())
);

function isLocalDevelopmentOrigin(origin) {
  try {
    const hostname = new URL(origin).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return hostname === 'localhost' || localInterfaceAddresses.has(hostname);
  } catch {
    return false;
  }
}

function isLoopbackOrigin(origin) {
  try {
    const hostname = new URL(origin).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return hostname === 'localhost' || hostname.endsWith('.localhost') ||
      hostname === '::1' || hostname.startsWith('127.');
  } catch {
    return false;
  }
}

app.use(cors({
  origin: (origin, callback) => {
    callback(
      null,
      !origin ||
        configuredClientOrigins.has(origin) ||
        (process.env.NODE_ENV !== 'production' && isLocalDevelopmentOrigin(origin))
    );
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Idempotency-Key']
}));

app.use(express.json({ limit: '20kb' }));

app.use('/api/registrations', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    message: 'Too many requests. Please wait a little and try again.'
  }
}));

app.use('/api/attendance', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    message: 'Too many check-in requests. Please wait a moment and try again.'
  }
}));

app.use('/api/admin/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    message: 'Too many failed admin login attempts. Please wait a few minutes before trying again.'
  }
}));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'utsav-registration-api',
    database: process.env.MONGODB_URI ? 'configured' : 'not-configured'
  });
});

app.get('/api/public/registration-qr', async (req, res, next) => {
  try {
    let frontendUrl = (
      process.env.CLIENT_URL ||
      (
        process.env.VERCEL_PROJECT_PRODUCTION_URL ||
        process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL}`
          : 'http://localhost:5173'
      )
    )
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');

    if (req.query.origin !== undefined) {
      if (typeof req.query.origin !== 'string') {
        return res.status(400).json({ message: 'A valid registration origin is required.' });
      }

      let requestedOrigin;
      try {
        requestedOrigin = new URL(req.query.origin);
      } catch {
        return res.status(400).json({ message: 'A valid registration origin is required.' });
      }

      const requestHost = req.get('host')?.toLowerCase();
      const isSameRequestHost = requestHost && requestedOrigin.host.toLowerCase() === requestHost;
      const isAllowedOrigin = configuredClientOrigins.has(requestedOrigin.origin) || isSameRequestHost;

      if (
        !['http:', 'https:'].includes(requestedOrigin.protocol) ||
        requestedOrigin.username ||
        requestedOrigin.password ||
        (process.env.NODE_ENV === 'production' && requestedOrigin.protocol !== 'https:') ||
        (!isAllowedOrigin &&
          (process.env.NODE_ENV === 'production' ||
            !isLocalDevelopmentOrigin(requestedOrigin.origin)))
      ) {
        return res.status(400).json({ message: 'A valid registration origin is required.' });
      }

      if (process.env.NODE_ENV === 'production' || !isLoopbackOrigin(requestedOrigin.origin)) {
        frontendUrl = requestedOrigin.origin;
      }
    }

    const registrationUrl = `${frontendUrl}/`;

    console.log('Generating registration QR for:', registrationUrl);

    const qrBuffer = await QRCode.toBuffer(registrationUrl, {
      type: 'png',
      width: 600,
      margin: 3,
      errorCorrectionLevel: 'H'
    });

    res.set('Cache-Control', 'no-store');
    res.type('png').send(qrBuffer);
  } catch (error) {
    next(error);
  }
});

app.use('/api/registrations', registrationRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/admin', adminRoutes);

app.use((_req, res) => {
  res.status(404).json({
    message: 'Route not found.'
  });
});

app.use((error, _req, res, _next) => {
  console.error('Request error:', error);

  if (
    error?.type === 'entity.parse.failed' ||
    ((error?.status === 400 || error?.statusCode === 400) && /json/i.test(error?.message || ''))
  ) {
    return res.status(400).json({
      message: 'Invalid JSON request body.'
    });
  }

  if (error?.type === 'entity.too.large') {
    return res.status(413).json({
      message: 'Request payload is too large.'
    });
  }

  if (
    error?.name === 'MongooseServerSelectionError' ||
    error?.name === 'MongoNetworkError'
  ) {
    return res.status(503).json({
      message: 'Database temporarily unavailable. Please try again shortly.'
    });
  }

  res.status(500).json({
    message: 'Something went wrong. Please try again.'
  });
});

export default app;
