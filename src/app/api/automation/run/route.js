import { NextResponse } from 'next/server';
import { runOwnerAutomation } from '@/lib/automation';
import { checkWorkspaceAccess } from '@/lib/identity';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const result = await runOwnerAutomation(access.email || 'local-owner', { force: true });
  return NextResponse.json(result, { status: result.error ? 502 : 200 });
}
