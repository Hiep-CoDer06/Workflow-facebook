import { NextResponse } from 'next/server';
import { addAuditLog, getJsonSetting, getStats, setJsonSetting } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';
import { PLANS } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || 'local-owner';
  const planId = (await getJsonSetting('subscription', { plan: 'free' }, ownerKey)).plan || 'free';
  const plan = PLANS[planId] || PLANS.free;
  const stats = await getStats(ownerKey);
  return NextResponse.json({ planId, plan, usage: { posts: stats.total, ai: stats.ai_generated, members: 1 }, billingReady: true, checkoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY) });
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const data = await request.json().catch(() => ({}));
  if (!PLANS[data.plan]) return NextResponse.json({ error: 'Gói không hợp lệ.' }, { status: 400 });
  await setJsonSetting('subscription', { plan: data.plan, updatedAt: new Date().toISOString() }, access.email || 'local-owner');
  await addAuditLog({ action: 'changed', entity: 'subscription', actorEmail: access.email, ownerKey: access.email || 'local-owner', details: { plan: data.plan } });
  return NextResponse.json({ planId: data.plan, plan: PLANS[data.plan], checkoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY) });
}
