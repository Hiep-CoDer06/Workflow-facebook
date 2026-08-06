import { NextResponse } from 'next/server';
import { getAutomationConfig, getAutomationEvents, getAutomationJobs, getAutomationRuns, getAutomationUsage, getNotificationChannels, getOptimalSlots, setAutomationConfig } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';
import { isGeminiConfigured } from '@/lib/veo';
import { getFacebookStatus } from '@/lib/facebook';
import { getGoogleConfig } from '@/lib/google';

export const dynamic = 'force-dynamic';

async function owner(request) {
  const access = await checkWorkspaceAccess(request);
  return access.allowed ? { ...access, ownerKey: access.email || 'local-owner' } : access;
}

export async function GET(request) {
  const access = await owner(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const campaign = await getAutomationConfig(access.ownerKey);
  const google = await getGoogleConfig(access.ownerKey);
  const jobs = await Promise.all((await getAutomationJobs(access.ownerKey, 12)).map(async job => ({ ...job, events: await getAutomationEvents(job.id) })));
  return NextResponse.json({
    campaign,
    prerequisites: {
      facebook: (await getFacebookStatus(access.ownerKey)).configured,
      google: google.connected,
      sheet: Boolean(google.sheetId),
      driveFolder: Boolean(google.folderId),
      gemini: await isGeminiConfigured(access.ownerKey),
    },
    usage: await getAutomationUsage(access.ownerKey),
    jobs,
    runs: await getAutomationRuns(access.ownerKey, 10),
    optimalSlots: await getOptimalSlots(access.ownerKey, 168),
    notifications: await getNotificationChannels(access.ownerKey),
  });
}

export async function POST(request) {
  const access = await owner(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    const current = await getAutomationConfig(access.ownerKey);
    const mode = ['create_only', 'approve_first', 'fully_automatic'].includes(body.mode)
      ? body.mode
      : (body.autoPublish === false ? 'approve_first' : (body.autoPublish === true ? 'fully_automatic' : current.config.mode));
    const onlyStatuses = Array.isArray(body.onlyStatuses)
      ? body.onlyStatuses.map(value => String(value).trim().slice(0, 40)).filter(Boolean).slice(0, 10)
      : (typeof body.onlyStatuses === 'string' ? body.onlyStatuses.split(',').map(value => value.trim()).filter(Boolean).slice(0, 10) : current.config.onlyStatuses);
    const validTime = value => typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) && Number(value.slice(0, 2)) < 24 && Number(value.slice(3)) < 60;
    const numberOr = (value, fallback) => {
      if (value === undefined || value === null || value === '') return fallback;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const config = {
      enabled: body.enabled === undefined ? current.enabled : Boolean(body.enabled),
      mode,
      createVideoIfMissing: body.createVideoIfMissing === undefined ? current.config.createVideoIfMissing : Boolean(body.createVideoIfMissing),
      autoPublish: mode === 'fully_automatic',
      maxRowsPerRun: Math.min(10, Math.max(1, Number(body.maxRowsPerRun) || current.config.maxRowsPerRun)),
      maxVideosPerDay: Math.min(100, Math.max(1, Number(body.maxVideosPerDay) || current.config.maxVideosPerDay)),
      maxPostsPerDay: Math.min(100, Math.max(1, Number(body.maxPostsPerDay) || current.config.maxPostsPerDay)),
      minGapMinutes: Math.min(1440, Math.max(0, numberOr(body.minGapMinutes, current.config.minGapMinutes))),
      scheduleStart: validTime(body.scheduleStart) ? body.scheduleStart : current.config.scheduleStart,
      scheduleEnd: validTime(body.scheduleEnd) ? body.scheduleEnd : current.config.scheduleEnd,
      timezone: typeof body.timezone === 'string' && body.timezone.length <= 80 ? body.timezone : current.config.timezone,
      skipWeekends: body.skipWeekends === undefined ? current.config.skipWeekends : Boolean(body.skipWeekends),
      qualityGateEnabled: body.qualityGateEnabled === undefined ? current.config.qualityGateEnabled : Boolean(body.qualityGateEnabled),
      qualityThreshold: Math.min(100, Math.max(0, numberOr(body.qualityThreshold, current.config.qualityThreshold))),
      fallbackMode: ['pause', 'image', 'text'].includes(body.fallbackMode) ? body.fallbackMode : current.config.fallbackMode,
      onlyStatuses,
      requiredTag: String(body.requiredTag || current.config.requiredTag || '').trim().slice(0, 100),
      promptTemplate: String(body.promptTemplate ?? current.config.promptTemplate ?? '').slice(0, 2000),
      visualStyle: String(body.visualStyle || current.config.visualStyle).slice(0, 160),
      brandName: String(body.brandName ?? current.config.brandName ?? '').slice(0, 120),
      brandColors: String(body.brandColors ?? current.config.brandColors ?? '').slice(0, 200),
      aspectRatio: ['9:16', '16:9', '1:1'].includes(body.aspectRatio) ? body.aspectRatio : current.config.aspectRatio,
      duration: Math.min(8, Math.max(5, Number(body.duration) || current.config.duration)),
      scheduleStrategy: ['fixed', 'smart'].includes(body.scheduleStrategy) ? body.scheduleStrategy : current.config.scheduleStrategy,
      smartScheduleEnabled: body.smartScheduleEnabled === undefined ? current.config.smartScheduleEnabled : Boolean(body.smartScheduleEnabled),
      smartWindowMinutes: Math.min(240, Math.max(15, numberOr(body.smartWindowMinutes, current.config.smartWindowMinutes))),
      variantCount: Math.min(3, Math.max(1, numberOr(body.variantCount, current.config.variantCount))),
      variantStyles: Array.isArray(body.variantStyles) ? body.variantStyles.slice(0, 3).map(item => ({ visualStyle: String(item.visualStyle || '').slice(0, 160), aspectRatio: ['9:16', '16:9', '1:1'].includes(item.aspectRatio) ? item.aspectRatio : '9:16', promptTemplate: String(item.promptTemplate || '').slice(0, 1000) })) : current.config.variantStyles,
      remixEnabled: body.remixEnabled === undefined ? current.config.remixEnabled : Boolean(body.remixEnabled),
      remixMode: ['approve_first', 'best_score'].includes(body.remixMode) ? body.remixMode : current.config.remixMode,
      remixCount: Math.min(3, Math.max(2, numberOr(body.remixCount, current.config.remixCount))),
      aiQualityGateEnabled: body.aiQualityGateEnabled === undefined ? current.config.aiQualityGateEnabled : Boolean(body.aiQualityGateEnabled),
      aiQualityThreshold: Math.min(100, Math.max(0, numberOr(body.aiQualityThreshold, current.config.aiQualityThreshold))),
    };
    const google = await getGoogleConfig(access.ownerKey);
    if (config.enabled && (!google.connected || !google.sheetId)) return NextResponse.json({ error: 'Hãy kết nối Google và cấu hình Google Sheet trước khi kích hoạt.' }, { status: 400 });
    if (config.enabled && config.createVideoIfMissing && (!(await isGeminiConfigured(access.ownerKey)) || !google.folderId)) return NextResponse.json({ error: 'Hãy kết nối Gemini/Veo và cấu hình Google Drive folder để tự tạo video.' }, { status: 400 });
    if (config.enabled && config.mode === 'fully_automatic' && (!(await getFacebookStatus(access.ownerKey)).configured)) return NextResponse.json({ error: 'Chế độ tự động đăng cần kết nối Facebook Page trước.' }, { status: 400 });
    return NextResponse.json(await setAutomationConfig(access.ownerKey, config));
  } catch (error) {
    return NextResponse.json({ error: 'Không thể cập nhật cấu hình automation.' }, { status: 500 });
  }
}
