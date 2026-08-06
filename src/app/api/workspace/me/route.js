import { NextResponse } from 'next/server';
import { getWorkspaceIdentity } from '@/lib/identity';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return NextResponse.json({ email: access.email, ownerKey: access.ownerKey, role: access.role, accountRole: access.accountRole || 'user', isAdmin: access.accountRole === 'admin' });
}
