import { NextResponse } from 'next/server';
import { getCampaignTemplates, getAutomationJobs, getAutomationUsage, getAuditLogs, getConnectionSummaries, getJsonSetting, getStats, getTemplates } from '@/lib/db-runtime';
import { checkPlatformAdmin } from '@/lib/admin-access';
import { PLANS } from '@/lib/billing';

export const dynamic = 'force-dynamic';

function cleanMembers(value, ownerEmail) {
  const list = Array.isArray(value) ? value : [];
  const members = list.filter(item => item?.email).map(item => ({ email: String(item.email).trim().toLowerCase(), name: String(item.name || '').trim(), role: item.role || 'editor' }));
  if (ownerEmail && !members.some(item => item.email === ownerEmail)) members.unshift({ email: ownerEmail, name: 'Workspace owner', role: 'owner' });
  return members;
}

export async function GET(request) {
  const access = await checkPlatformAdmin(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const ownerKey = access.email || process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner';
    const ownerEmail = process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || access.email || null;
    const [stats, usage, jobs, templates, campaignTemplates, audit, connections, teamMembers, subscription] = await Promise.all([
      getStats(ownerKey), getAutomationUsage(ownerKey), getAutomationJobs(ownerKey, 100), getTemplates(), getCampaignTemplates(ownerKey), getAuditLogs(100, ownerKey), getConnectionSummaries(ownerKey), getJsonSetting('team_members', [], ownerKey), getJsonSetting('subscription', { plan: 'free' }, ownerKey),
    ]);
    const planId = subscription.plan || 'free';
    const queue = jobs.reduce((result, job) => { const status = job.status || 'unknown'; result[status] = (result[status] || 0) + 1; return result; }, {});
    const errors = [...jobs.filter(job => job.last_error).map(job => ({ source: 'automation', id: job.id, message: job.last_error, updatedAt: job.updated_at })), ...audit.filter(item => /fail|error|blocked|review/i.test(`${item.action} ${item.details || ''}`)).slice(0, 30).map(item => ({ source: 'audit', id: item.id, message: item.details || item.action, updatedAt: item.created_at }))].slice(0, 50);
    return NextResponse.json({
      users: cleanMembers(teamMembers, ownerEmail),
      subscription: { planId, plan: PLANS[planId] || PLANS.free, checkoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY), revenue: { configured: false, value: null, message: 'Chưa kết nối billing provider.' }, aiCost: { configured: false, value: null, message: 'Chưa có cost ledger theo model.' } },
      usage: { ...stats, ...usage, processedMinutes: { configured: false, value: null, message: 'Cần render usage ledger để tính số phút chính xác.' } },
      templates: { content: templates.length, campaign: campaignTemplates.length, video: 'built-in', fontAndMusic: { configured: false, message: 'Chưa có asset catalog riêng.' } },
      renderQueue: { configured: true, source: 'automation_jobs', total: jobs.length, byStatus: queue, jobs: jobs.slice(0, 40) },
      errors,
      reportedContent: { configured: false, count: 0, message: 'Chưa có bảng report moderation.' },
      connections,
      audit: audit.slice(0, 30),
    });
  } catch (error) {
    console.error('GET /api/admin/overview failed:', error);
    return NextResponse.json({ error: 'Không thể tải Admin Console.' }, { status: 500 });
  }
}
