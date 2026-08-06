import { NextResponse } from 'next/server';
import { addAuditLog, getJsonSetting, setJsonSetting } from '@/lib/db-runtime';
import { checkWorkspaceAccess, checkWorkspaceRole } from '@/lib/identity';

export const dynamic = 'force-dynamic';

function cleanMembers(value) {
  return (Array.isArray(value) ? value : []).filter(item => item?.email).map(item => ({ email: String(item.email).trim().toLowerCase().slice(0, 160), name: String(item.name || '').trim().slice(0, 120), role: ['owner', 'editor', 'reviewer'].includes(item.role) ? item.role : 'editor' })).filter((item, index, list) => list.findIndex(other => other.email === item.email) === index).slice(0, 50);
}

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return NextResponse.json({ members: cleanMembers(await getJsonSetting('team_members', [], access.email || 'local-owner')), roles: ['owner', 'editor', 'reviewer'], ownerEmail: process.env.WORKSPACE_OWNER_EMAIL || null });
}

export async function PUT(request) {
  const access = await checkWorkspaceRole(request, ['owner']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const members = cleanMembers((await request.json().catch(() => ({}))).members);
    await setJsonSetting('team_members', members, access.email || 'local-owner');
    await addAuditLog({ action: 'updated', entity: 'team_members', actorEmail: access.email, ownerKey: access.email || 'local-owner', details: { count: members.length } });
    return NextResponse.json({ members });
  } catch (error) {
    console.error('PUT /api/team failed:', error);
    return NextResponse.json({ error: 'Không thể lưu thành viên.' }, { status: 500 });
  }
}
