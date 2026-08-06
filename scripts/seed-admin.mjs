import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;
const keyLength = 64;
const scryptOptions = { N: 16_384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 };

// Keep the CLI usable locally without adding a dotenv runtime dependency.
function loadLocalEnv() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    process.env[match[1]] = value;
  }
}

function required(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(`Thiếu ${name}.`);
  return value;
}

function derive(password, salt) {
  return new Promise((resolve, reject) => crypto.scrypt(password, salt, keyLength, scryptOptions, (error, key) => error ? reject(error) : resolve(key)));
}

async function passwordHash(password) {
  const salt = crypto.randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$v1$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

async function main() {
  loadLocalEnv();
  const email = required('ADMIN_EMAIL').toLowerCase();
  const name = required('ADMIN_NAME').slice(0, 80);
  const password = required('ADMIN_PASSWORD');
  const connectionString = required('DATABASE_URL');
  if (password.length < 8) throw new Error('ADMIN_PASSWORD cần ít nhất 8 ký tự.');

  const client = new Client({ connectionString, ssl: /sslmode=require/i.test(connectionString) ? { rejectUnauthorized: false } : undefined });
  try {
    await client.connect();
    const result = await client.query('SELECT id FROM accounts WHERE email = $1', [email]);
    if (result.rowCount) {
      await client.query("UPDATE accounts SET role = 'admin', updated_at = CURRENT_TIMESTAMP WHERE email = $1", [email]);
      console.log('Admin account updated.');
      return;
    }
    await client.query("INSERT INTO accounts (email, password_hash, display_name, role, status) VALUES ($1, $2, $3, 'admin', 'active')", [email, await passwordHash(password), name]);
    console.log('Admin account created.');
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch(error => { console.error(`Seed admin failed: ${error.message}`); process.exitCode = 1; });
