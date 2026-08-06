import { NextResponse } from 'next/server';
import { addAuditLog, getJsonSetting, setJsonSetting } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export const dynamic = 'force-dynamic';

const DEFAULT_PROFILE = {
  name: '',
  audience: '',
  voice: 'Chuyên nghiệp, rõ ràng và gần gũi',
  promise: '',
  preferredWords: '',
  forbiddenWords: '',
  cta: '',
};

function sanitize(data = {}) {
  return Object.fromEntries(Object.keys(DEFAULT_PROFILE).map(key => [key, String(data[key] ?? '').trim().slice(0, 1000)]));
}

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || 'local-owner';
  const profile = { ...DEFAULT_PROFILE, ...(await getJsonSetting('brand_profile', {}, ownerKey)) };
  return NextResponse.json({ profile, configured: Boolean(profile.name || profile.promise || profile.audience) });
}

export async function PUT(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const profile = sanitize(await request.json().catch(() => ({})));
    await setJsonSetting('brand_profile', profile, access.email || 'local-owner');
    await addAuditLog({ action: 'updated', entity: 'brand_profile', actorEmail: access.email, ownerKey: access.email || 'local-owner', details: { fields: Object.keys(profile) } });
    return NextResponse.json({ profile, configured: true });
  } catch (error) {
    console.error('PUT /api/brand failed:', error);
    return NextResponse.json({ error: 'Không thể lưu Brand Brain.' }, { status: 500 });
  }
}
