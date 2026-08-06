import { NextResponse } from 'next/server';
import { getAuditLogs } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const limit = new URL(request.url).searchParams.get('limit') || 100;
  return NextResponse.json(await getAuditLogs(limit, access.ownerKey));
}
