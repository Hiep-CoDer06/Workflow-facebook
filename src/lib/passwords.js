import crypto from 'crypto';

const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 };

function derive(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function passwordError(password) {
  const value = String(password || '');
  if (value.length < 8) return 'Mật khẩu cần có ít nhất 8 ký tự.';
  if (value.length > 128) return 'Mật khẩu không được dài quá 128 ký tự.';
  if (!/[a-zA-Z]/.test(value) || !/\d/.test(value)) return 'Mật khẩu cần có ít nhất một chữ cái và một chữ số.';
  return null;
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await derive(String(password), salt);
  return `scrypt$v1$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password, encoded) {
  const [algorithm, version, saltValue, hashValue] = String(encoded || '').split('$');
  if (algorithm !== 'scrypt' || version !== 'v1' || !saltValue || !hashValue) return false;
  try {
    const expected = Buffer.from(hashValue, 'base64url');
    const actual = await derive(String(password), Buffer.from(saltValue, 'base64url'));
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
