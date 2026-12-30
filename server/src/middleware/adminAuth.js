
import crypto from 'node:crypto';

const COOKIE_NAME = 'utsav_admin_session';
const SESSION_DURATION = 8 * 60 * 60;

function sign(value) {
  return crypto
    .createHmac('sha256', process.env.ADMIN_SESSION_SECRET)
    .update(value)
    .digest('base64url');
}

function safeEqual(a, b) {
  const first = Buffer.from(String(a || ''));
  const second = Buffer.from(String(b || ''));

  return first.length === second.length &&
    crypto.timingSafeEqual(first, second);
}

export function createAdminSession(username) {
  const payload = Buffer.from(JSON.stringify({
    username,
    expires: Math.floor(Date.now() / 1000) + SESSION_DURATION
  })).toString('base64url');

  return `${payload}.${sign(payload)}`;
}

function cookieSameSite() {
  if (process.env.NODE_ENV !== 'production') return 'lax';
  return process.env.CROSS_ORIGIN_COOKIES === 'true' ? 'none' : 'lax';
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: cookieSameSite(),
    path: '/api/admin',
    maxAge: SESSION_DURATION * 1000
  };
}

export function clearAdminCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: cookieSameSite(),
    path: '/api/admin'
  });
}

// Read cookies directly without cookie-parser
function readCookie(req, name) {
  const cookies = req.headers.cookie || '';

  const cookie = cookies
    .split(';')
    .map(item => item.trim())
    .find(item => item.startsWith(`${name}=`));

  if (!cookie) return null;

  try {
    return decodeURIComponent(cookie.slice(name.length + 1));
  } catch {
    return null;
  }
}

export function requireAdmin(req, res, next) {
  try {
    const token = readCookie(req, COOKIE_NAME);

    if (!token || !process.env.ADMIN_SESSION_SECRET) {
      return res.status(401).json({
        message: 'Please log in as admin.'
      });
    }

    const [payload, signature] = token.split('.');

    if (!payload || !signature || !safeEqual(signature, sign(payload))) {
      return res.status(401).json({
        message: 'Invalid admin session.'
      });
    }

    const session = JSON.parse(
      Buffer.from(payload, 'base64url').toString()
    );

    if (
      !session.username ||
      !Number.isFinite(session.expires) ||
      session.expires < Math.floor(Date.now() / 1000)
    ) {
      return res.status(401).json({
        message: 'Admin session expired.'
      });
    }

    req.admin = { username: session.username };

    next();
  } catch (error) {
    console.error('Admin authentication error:', error);

    return res.status(401).json({
      message: 'Invalid admin session.'
    });
  }
}
