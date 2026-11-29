import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

// -------------------------------------------------------------
// 1. CRYPTOGRAPHIC RUNTIME SECRET MANAGEMENT (Zero Hardcoded Keys)
// -------------------------------------------------------------
const DATA_DIR = path.join(__dirname, '..', 'data');
const SECRETS_FILE = path.join(DATA_DIR, '.server_secrets.json');
const REVOKED_FILE = path.join(DATA_DIR, '.revoked_tokens.json');

function loadOrGenerateJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET;
  if (envSecret && envSecret.trim().length >= 32) {
    return envSecret.trim();
  }

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SECRETS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'));
      if (typeof parsed.jwtSecret === 'string' && parsed.jwtSecret.length >= 64) {
        return parsed.jwtSecret;
      }
    }
    const generated = crypto.randomBytes(64).toString('hex');
    fs.writeFileSync(SECRETS_FILE, JSON.stringify({ jwtSecret: generated }, null, 2), { mode: 0o600 });
    return generated;
  } catch (e) {
    // Fallback ephemeral CSPRNG secret in memory if disk unavailable
    return crypto.randomBytes(64).toString('hex');
  }
}

const JWT_SECRET = loadOrGenerateJwtSecret();

// -------------------------------------------------------------
// 2. HTTP SECURITY HEADERS (Helmet-Grade + Anti-Cache PHI Protection)
// -------------------------------------------------------------
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' http://localhost:5000 http://localhost:5173 http://127.0.0.1:5173 https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self';"
  );

  // Never cache medical PHI, patient records, or auth tokens
  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }

  next();
}

// -------------------------------------------------------------
// 3. PROTOTYPE POLLUTION & REQUEST SAFETY MIDDLEWARES
// -------------------------------------------------------------
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripPrototypePollution(obj: any, depth = 0): any {
  if (!obj || typeof obj !== 'object' || depth > 8) return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => stripPrototypePollution(item, depth + 1));
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    clean[k] = stripPrototypePollution(v, depth + 1);
  }
  return clean;
}

export function sanitizePayloadMiddleware(req: Request, res: Response, next: NextFunction) {
  // Block non-JSON content types on POST/PUT/PATCH routes with bodies (CSRF & parser hardening)
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const contentLen = parseInt(req.headers['content-length'] || '0', 10);
    if (contentLen > 0) {
      const ct = (req.headers['content-type'] || '').toLowerCase();
      if (!ct.includes('application/json')) {
        return res.status(415).json({
          success: false,
          error: 'Unsupported Media Type: Only application/json payloads are accepted.'
        });
      }
    }
  }

  if (req.body && typeof req.body === 'object') {
    req.body = stripPrototypePollution(req.body);
  }
  next();
}

// -------------------------------------------------------------
// 4. SECURE CORS CONFIGURATION
// -------------------------------------------------------------
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'tauri://localhost'
];

const LAN_ORIGIN_REGEX = /^http:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d{1,5})?$/;

export const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    if (!origin) return callback(null, true);
    const configuredOrigins = (process.env.FRONTEND_URL || '')
      .split(',')
      .map((u) => u.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    const cleanOrigin = origin.replace(/\/+$/, '');

    if (
      ALLOWED_ORIGINS.includes(cleanOrigin) ||
      LAN_ORIGIN_REGEX.test(cleanOrigin) ||
      cleanOrigin.endsWith('.vercel.app') ||
      cleanOrigin.endsWith('.netlify.app') ||
      cleanOrigin.endsWith('.onrender.com') ||
      cleanOrigin.endsWith('.koyeb.app') ||
      configuredOrigins.includes(cleanOrigin)
    ) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked unauthorized origin: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true,
  maxAge: 86400
};

// -------------------------------------------------------------
// 5. IP NORMALIZATION, SLIDING RATE LIMITER & PER-ACCOUNT LOCKOUT
// -------------------------------------------------------------
export function getSafeClientIp(req: Request): string {
  // Only honor proxy headers when Express trust proxy is explicitly configured
  return req.ip || req.socket.remoteAddress || 'unknown-ip';
}

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const rateLimitStores = new Map<string, Map<string, RateLimitRecord>>();

export function createRateLimiter(options: { windowMs: number; max: number; message: string; name: string }) {
  const store = new Map<string, RateLimitRecord>();
  rateLimitStores.set(options.name, store);

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of store.entries()) {
      if (now > record.resetTime) {
        store.delete(key);
      }
    }
  }, 300000);
  timer.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getSafeClientIp(req);
    const now = Date.now();
    const record = store.get(ip);

    if (!record || now > record.resetTime) {
      store.set(ip, { count: 1, resetTime: now + options.windowMs });
      return next();
    }

    record.count++;
    if (record.count > options.max) {
      const retryAfterSec = Math.ceil((record.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfterSec);
      return res.status(429).json({
        success: false,
        error: options.message,
        retryAfter: `${retryAfterSec}s`
      });
    }

    next();
  };
}

export const generalRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: 'Too many requests from this IP, please try again after a few minutes.',
  name: 'general'
});

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts from this IP. Temporarily locked for security.',
  name: 'auth'
});

export const dangerRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 15,
  message: 'Too many destructive administrative requests. Rate limit triggered.',
  name: 'danger'
});

// Per-Account Failed Login Lockout (5 consecutive wrong passwords = 15 min lock)
interface AccountLockRecord {
  failures: number;
  lockedUntil: number;
}
const accountLocks = new Map<string, AccountLockRecord>();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export function checkAccountLockout(email: string): { locked: boolean; retryAfterSec: number } {
  const rec = accountLocks.get(email.toLowerCase());
  if (!rec) return { locked: false, retryAfterSec: 0 };
  const now = Date.now();
  if (rec.lockedUntil > now) {
    return { locked: true, retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  if (rec.lockedUntil !== 0 && rec.lockedUntil <= now) {
    accountLocks.delete(email.toLowerCase());
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordAccountLoginFailure(email: string): { lockedNow: boolean; remainingAttempts: number } {
  const key = email.toLowerCase();
  const existing = accountLocks.get(key) || { failures: 0, lockedUntil: 0 };
  const now = Date.now();
  if (existing.lockedUntil > now) {
    return { lockedNow: true, remainingAttempts: 0 };
  }
  existing.failures += 1;
  if (existing.failures >= MAX_FAILED_ATTEMPTS) {
    existing.lockedUntil = now + LOCKOUT_DURATION_MS;
    accountLocks.set(key, existing);
    return { lockedNow: true, remainingAttempts: 0 };
  }
  accountLocks.set(key, existing);
  return { lockedNow: false, remainingAttempts: MAX_FAILED_ATTEMPTS - existing.failures };
}

export function clearAccountLockout(email: string) {
  accountLocks.delete(email.toLowerCase());
}

// -------------------------------------------------------------
// 6. INPUT SANITIZATION & STRICT VALIDATORS
// -------------------------------------------------------------
export function sanitizeString(val: any, maxLength = 255): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/<[^>]*>/g, '')
    .replace(/[<>'"`;\\]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeNumber(val: any, min = 0, max = 1000000, fallback = 0): number {
  const num = parseFloat(val);
  if (isNaN(num) || !isFinite(num)) return fallback;
  if (num < min) return min;
  if (num > max) return max;
  return num;
}

export function validatePhone(phone: any): boolean {
  if (typeof phone !== 'string') return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

export function validatePasswordComplexity(password: any): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters.' };
  }
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  if (!hasLetter || !hasDigitOrSymbol) {
    return {
      valid: false,
      error: 'Password must include at least 1 letter and 1 number or special character.'
    };
  }
  return { valid: true };
}

// -------------------------------------------------------------
// 7. CRYPTOGRAPHIC PASSWORD HASHING (PBKDF2-SHA512 ONLY)
// -------------------------------------------------------------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const iterations = 100000;
  const hash = crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha512').toString('hex');
  return `pbkdf2$${iterations}$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !password || typeof password !== 'string') return false;
  if (!storedHash.startsWith('pbkdf2$')) return false;

  const parts = storedHash.split('$');
  if (parts.length !== 4) return false;

  const iterations = parseInt(parts[1]!, 10);
  const salt = parts[2]!;
  const expectedHash = parts[3]!;
  if (!iterations || !salt || !expectedHash) return false;

  const derived = crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha512').toString('hex');

  const bufExpected = Buffer.from(expectedHash, 'hex');
  const bufDerived = Buffer.from(derived, 'hex');
  if (bufExpected.length !== bufDerived.length) return false;
  return crypto.timingSafeEqual(bufExpected, bufDerived);
}

// -------------------------------------------------------------
// 8. CRYPTOGRAPHIC AUTH TOKENS (HMAC-SHA256 + JTI BLACKLIST + 8H TTL)
// -------------------------------------------------------------
export interface TokenPayload {
  id: string;
  name: string;
  email: string;
  role: string;
  jti: string;
  iat: number;
  exp: number;
}

// Persistent token revocation map (jti -> expUnixSec)
const revokedTokens = new Map<string, number>();

function loadRevokedTokens() {
  try {
    if (fs.existsSync(REVOKED_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(REVOKED_FILE, 'utf8'));
      const now = Math.floor(Date.now() / 1000);
      for (const [jti, exp] of Object.entries(parsed)) {
        if (typeof exp === 'number' && exp > now) {
          revokedTokens.set(jti, exp);
        }
      }
    }
  } catch {}
}

function saveRevokedTokens() {
  try {
    const now = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of revokedTokens.entries()) {
      if (exp <= now) revokedTokens.delete(jti);
    }
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(REVOKED_FILE, JSON.stringify(Object.fromEntries(revokedTokens.entries())), 'utf8');
  } catch {}
}

loadRevokedTokens();

export function revokeAuthToken(payload: TokenPayload) {
  if (payload?.jti && payload?.exp) {
    revokedTokens.set(payload.jti, payload.exp);
    saveRevokedTokens();
  }
}

export function createAuthToken(user: { id: string; name: string; email: string; role: string }): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: now + 8 * 60 * 60 // 8-hour shift validity
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${signature}`;
}

export function verifyAuthToken(token: string): { valid: boolean; payload?: TokenPayload; error?: string } {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Token missing' };
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, error: 'Malformed token' };
  }

  const [payloadB64, signature] = parts;
  if (!payloadB64 || !signature) {
    return { valid: false, error: 'Incomplete token components' };
  }

  const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(payloadB64).digest('base64url');
  const bufSig = Buffer.from(signature);
  const bufExpected = Buffer.from(expectedSig);

  if (bufSig.length !== bufExpected.length || !crypto.timingSafeEqual(bufSig, bufExpected)) {
    return { valid: false, error: 'Invalid token signature (Tampering detected!)' };
  }

  try {
    const payload: TokenPayload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (now > payload.exp) {
      return { valid: false, error: 'Session expired. Please log in again.' };
    }
    if (payload.jti && revokedTokens.has(payload.jti)) {
      return { valid: false, error: 'Session token was logged out / revoked. Please sign in again.' };
    }
    return { valid: true, payload };
  } catch (e) {
    return { valid: false, error: 'Corrupt token payload' };
  }
}

// -------------------------------------------------------------
// 9. EXPRESS AUTHENTICATION & RBAC MIDDLEWARES
// -------------------------------------------------------------
export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

export function authenticateOptional(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const result = verifyAuthToken(token);
    if (result.valid && result.payload) {
      req.user = result.payload;
    }
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Missing Bearer token.'
    });
  }

  const token = authHeader.slice(7).trim();
  const result = verifyAuthToken(token);
  if (!result.valid || !result.payload) {
    return res.status(401).json({
      success: false,
      error: result.error || 'Invalid or expired authentication session.'
    });
  }

  req.user = result.payload;
  next();
}

export function requireRole(allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Access denied. You must be logged in.' });
    }

    if (!allowedRoles.includes(req.user.role) && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: `Access forbidden. Role '${req.user.role}' lacks permission for this action. Required: ${allowedRoles.join(', ')}`
      });
    }

    next();
  };
}
