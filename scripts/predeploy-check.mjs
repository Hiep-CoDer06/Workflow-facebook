import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const localEnvPath = path.join(root, '.env.local');
const strict = process.argv.includes('--production');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const values = {};
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const localValues = loadEnvFile(localEnvPath);
const valueOf = (key) => process.env[key] ?? localValues[key] ?? '';
const hasLength = (key, length) => valueOf(key).length >= length;
const isHttpsUrl = (key) => {
  try {
    return new URL(valueOf(key)).protocol === 'https:';
  } catch {
    return false;
  }
};

const required = [
  ['DATABASE_PROVIDER=postgres', () => valueOf('DATABASE_PROVIDER').toLowerCase() === 'postgres'],
  ['DATABASE_URL hoặc POSTGRES_URL', () => Boolean(valueOf('DATABASE_URL') || valueOf('POSTGRES_URL'))],
  ['AUTH_SECRET (ít nhất 32 ký tự)', () => hasLength('AUTH_SECRET', 32)],
  ['CONNECTION_ENCRYPTION_KEY (ít nhất 32 ký tự)', () => hasLength('CONNECTION_ENCRYPTION_KEY', 32)],
  ['CRON_SECRET (ít nhất 24 ký tự)', () => hasLength('CRON_SECRET', 24)],
  ['NEXT_PUBLIC_BASE_URL (HTTPS)', () => isHttpsUrl('NEXT_PUBLIC_BASE_URL')],
  ['FB_APP_ID', () => Boolean(valueOf('FB_APP_ID'))],
  ['FB_APP_SECRET', () => Boolean(valueOf('FB_APP_SECRET'))],
  ['FB_REDIRECT_URI (HTTPS)', () => isHttpsUrl('FB_REDIRECT_URI')],
  ['GOOGLE_REDIRECT_URI (HTTPS)', () => isHttpsUrl('GOOGLE_REDIRECT_URI')],
];

const recommended = [
  ['WORKSPACE_OWNER_EMAIL (để mở Admin Console)', () => Boolean(valueOf('WORKSPACE_OWNER_EMAIL'))],
  ['OPENAI_API_KEY hoặc GEMINI_API_KEY (cho chức năng AI)', () => Boolean(valueOf('OPENAI_API_KEY') || valueOf('GEMINI_API_KEY'))],
  ['Google Sheets/Drive credentials (cho Auto Campaign)', () => Boolean(valueOf('GOOGLE_CLIENT_ID') && valueOf('GOOGLE_CLIENT_SECRET') && valueOf('GOOGLE_REFRESH_TOKEN'))],
];

const failedRequired = required.filter(([, test]) => !test()).map(([label]) => label);
const missingRecommended = recommended.filter(([, test]) => !test()).map(([label]) => label);

console.log('WangHie deployment preflight');
console.log(`- Required checks: ${required.length - failedRequired.length}/${required.length}`);
if (failedRequired.length) console.log(`- Missing required: ${failedRequired.join('; ')}`);
if (missingRecommended.length) console.log(`- Optional setup pending: ${missingRecommended.join('; ')}`);

if (strict && failedRequired.length) {
  console.error('\nProduction preflight failed. Add the missing values in Vercel → Settings → Environment Variables.');
  process.exit(1);
}

console.log(strict ? '\nProduction preflight passed.' : '\nLocal preflight completed. Use --production with Vercel values to enforce all required checks.');
