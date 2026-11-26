import crypto from 'node:crypto';

// Ephemeral in-memory fallbacks when env secrets are not yet configured in preview.
// Never hardcoded literals; generated securely per process start.
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);
const EPHEMERAL_ENCRYPTION_KEY = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET;
  if (envSecret && envSecret.trim().length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

function getEncryptionKey(): Buffer {
  const envKey = process.env.DATA_ENCRYPTION_KEY;
  if (envKey && envKey.trim().length > 0) {
    return crypto.scryptSync(envKey.trim(), 'kithline-field-aes-v1', 32);
  }
  return EPHEMERAL_ENCRYPTION_KEY;
}

export function isPersistentEncryptionConfigured(): boolean {
  const envKey = process.env.DATA_ENCRYPTION_KEY;
  return Boolean(envKey && envKey.trim().length >= 12);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) {
    return false;
  }
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function encryptField(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    return '';
  }
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(trimmed, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptField(payload: string | null | undefined): string {
  if (!payload) {
    return '';
  }
  if (!payload.startsWith('v1:')) {
    return payload;
  }
  const parts = payload.split(':');
  if (parts.length !== 4) {
    return '[Encrypted record]';
  }
  try {
    const [, ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const encrypted = Buffer.from(dataB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '[Encrypted with prior session key]';
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSessionToken(userId: number, uid: string): {
  rawToken: string;
  tokenHash: string;
} {
  const nonce = crypto.randomBytes(18).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ userId, uid, iat: Date.now(), nonce }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const rawToken = `ktl_${payload}.${sig}`;
  return {
    rawToken,
    tokenHash: hashToken(rawToken),
  };
}

export function verifySessionToken(rawToken: string): {
  userId: number;
  uid: string;
} | null {
  if (!rawToken.startsWith('ktl_')) {
    return null;
  }
  const body = rawToken.slice(4);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0) {
    return null;
  }
  const payload = body.slice(0, dotIdx);
  const sig = body.slice(dotIdx + 1);
  if (!payload || !sig) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  try {
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length) {
      return null;
    }
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { userId?: unknown; uid?: unknown };
    if (typeof parsed.userId !== 'number' || typeof parsed.uid !== 'string') {
      return null;
    }
    return { userId: parsed.userId, uid: parsed.uid };
  } catch {
    return null;
  }
}

export function hashIp(ip: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(ip || 'unknown')
    .digest('hex')
    .slice(0, 16);
}

export function createChecksum(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 16);
}
