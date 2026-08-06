import { NextResponse } from 'next/server';
import {
  createVideoProject,
  deleteVideoProject,
  getVideoProject,
  getVideoProjects,
  updateVideoProject,
} from '@/lib/db-runtime';
import { checkWorkspaceRole } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

function ownerKey(access) {
  return access.email || process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner';
}

function cleanSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const numericVolume = Number(value.volume);
  return {
    ratio: ['9:16', '16:9', '1:1'].includes(value.ratio) ? value.ratio : '9:16',
    fit: ['cover', 'contain'].includes(value.fit) ? value.fit : 'cover',
    filter: ['none', 'clean', 'warm', 'mono', 'cinema'].includes(value.filter) ? value.filter : 'none',
    speed: Math.min(2, Math.max(0.5, Number(value.speed) || 1)),
    volume: Number.isFinite(numericVolume) ? Math.min(1, Math.max(0, numericVolume)) : 1,
    muted: Boolean(value.muted),
    overlayText: String(value.overlayText || '').slice(0, 120),
    overlayPosition: ['top', 'center', 'bottom'].includes(value.overlayPosition) ? value.overlayPosition : 'bottom',
    overlayColor: /^#[0-9a-f]{6}$/i.test(String(value.overlayColor || '')) ? value.overlayColor : '#ffffff',
    watermark: value.watermark !== false,
    trimStart: Math.max(0, Number(value.trimStart) || 0),
    trimEnd: Math.max(0, Number(value.trimEnd) || 0),
  };
}

function cleanBrief(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return {
    title: String(value.title || '').slice(0, 180),
    hook: String(value.hook || '').slice(0, 500),
    script: String(value.script || '').slice(0, 8000),
    caption: String(value.caption || '').slice(0, 5000),
    hashtags: Array.isArray(value.hashtags) ? value.hashtags.slice(0, 12).map(item => String(item).slice(0, 60)) : [],
    scenes: Array.isArray(value.scenes) ? value.scenes.slice(0, 20).map((scene, index) => ({
      order: Number(scene?.order) || index + 1,
      durationSeconds: Math.min(60, Math.max(1, Number(scene?.durationSeconds) || 5)),
      visual: String(scene?.visual || '').slice(0, 600),
      voiceover: String(scene?.voiceover || '').slice(0, 1000),
      onScreenText: String(scene?.onScreenText || '').slice(0, 180),
    })) : [],
    editPlan: value.editPlan && typeof value.editPlan === 'object' ? {
      removeSilence: value.editPlan.removeSilence !== false,
      subtitleStyle: String(value.editPlan.subtitleStyle || '').slice(0, 100),
      musicMood: String(value.editPlan.musicMood || '').slice(0, 100),
      transition: String(value.editPlan.transition || '').slice(0, 100),
    } : {},
    autoEdit: value.autoEdit && typeof value.autoEdit === 'object' ? {
      summary: String(value.autoEdit.summary || '').slice(0, 1_000),
      highlights: Array.isArray(value.autoEdit.highlights) ? value.autoEdit.highlights.slice(0, 24).map(item => ({ id: String(item.id || '').slice(0, 30), start: Math.max(0, Number(item.start) || 0), end: Math.max(0, Number(item.end) || 0), score: Math.min(1, Math.max(0, Number(item.score) || 0)), reason: String(item.reason || '').slice(0, 500), hook: String(item.hook || '').slice(0, 300), transcriptExcerpt: String(item.transcriptExcerpt || '').slice(0, 800) })) : [],
      variants: Array.isArray(value.autoEdit.variants) ? value.autoEdit.variants.slice(0, 5).map(item => ({ id: String(item.id || '').slice(0, 30), title: String(item.title || '').slice(0, 120), segmentIds: Array.isArray(item.segmentIds) ? item.segmentIds.map(String).slice(0, 8) : [], durationSeconds: Math.min(180, Math.max(5, Number(item.durationSeconds) || 45)), visualStyle: String(item.visualStyle || '').slice(0, 160), caption: String(item.caption || '').slice(0, 2_000), musicMood: String(item.musicMood || '').slice(0, 120), broll: Array.isArray(item.broll) ? item.broll.slice(0, 12) : [] })) : [],
      operations: value.autoEdit.operations && typeof value.autoEdit.operations === 'object' ? {
        removeSilence: Boolean(value.autoEdit.operations.removeSilence), removeFillers: Boolean(value.autoEdit.operations.removeFillers), cutOnBeat: Boolean(value.autoEdit.operations.cutOnBeat),
        transitions: String(value.autoEdit.operations.transitions || '').slice(0, 120), autoZoom: String(value.autoEdit.operations.autoZoom || '').slice(0, 40), faceCentering: Boolean(value.autoEdit.operations.faceCentering), stabilize: Boolean(value.autoEdit.operations.stabilize), brightness: String(value.autoEdit.operations.brightness || '').slice(0, 80), denoise: Boolean(value.autoEdit.operations.denoise), voiceClarity: Boolean(value.autoEdit.operations.voiceClarity), normalizeAudio: Boolean(value.autoEdit.operations.normalizeAudio),
      } : {},
      audioPlan: value.autoEdit.audioPlan && typeof value.autoEdit.audioPlan === 'object' ? { musicMood: String(value.autoEdit.audioPlan.musicMood || '').slice(0, 120), duckingDb: Math.min(0, Math.max(-30, Number(value.autoEdit.audioPlan.duckingDb) || -12)), loudnessTarget: String(value.autoEdit.audioPlan.loudnessTarget || '').slice(0, 40) } : {},
      subtitlePlan: value.autoEdit.subtitlePlan && typeof value.autoEdit.subtitlePlan === 'object' ? { enabled: Boolean(value.autoEdit.subtitlePlan.enabled), language: String(value.autoEdit.subtitlePlan.language || '').slice(0, 80), style: String(value.autoEdit.subtitlePlan.style || '').slice(0, 100), highlightWords: Boolean(value.autoEdit.subtitlePlan.highlightWords) } : {},
      renderNotes: Array.isArray(value.autoEdit.renderNotes) ? value.autoEdit.renderNotes.slice(0, 8).map(String) : [],
    } : null,
  };
}

export async function GET(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor', 'reviewer']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const owner = ownerKey(access);
    if (id) {
      const project = await getVideoProject(id, owner);
      return project ? NextResponse.json(project) : NextResponse.json({ error: 'Không tìm thấy project video.' }, { status: 404 });
    }
    return NextResponse.json({ projects: await getVideoProjects(owner, 50) });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tải project video.') }, { status: 500 });
  }
}

export async function POST(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) return NextResponse.json({ error: 'Tên project là bắt buộc.' }, { status: 400 });
    const project = await createVideoProject({
      ownerKey: ownerKey(access),
      name,
      sourceFileId: body.sourceFileId ? String(body.sourceFileId).slice(0, 300) : null,
      sourceFileName: body.sourceFileName ? String(body.sourceFileName).slice(0, 240) : null,
      sourceMimeType: body.sourceMimeType ? String(body.sourceMimeType).slice(0, 120) : null,
      settings: cleanSettings(body.settings),
      brief: cleanBrief(body.brief),
      status: 'draft',
    });
    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo project video.') }, { status: 500 });
  }
}

export async function PATCH(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    if (!body.id) return NextResponse.json({ error: 'Thiếu id project.' }, { status: 400 });
    const data = {};
    if (body.name !== undefined) data.name = String(body.name || '').trim().slice(0, 120);
    if (body.sourceFileId !== undefined) data.sourceFileId = body.sourceFileId ? String(body.sourceFileId).slice(0, 300) : null;
    if (body.sourceFileName !== undefined) data.sourceFileName = body.sourceFileName ? String(body.sourceFileName).slice(0, 240) : null;
    if (body.sourceMimeType !== undefined) data.sourceMimeType = body.sourceMimeType ? String(body.sourceMimeType).slice(0, 120) : null;
    if (body.settings !== undefined) data.settings = cleanSettings(body.settings);
    if (body.brief !== undefined) data.brief = cleanBrief(body.brief);
    if (body.status !== undefined) data.status = ['draft', 'ready', 'exported'].includes(body.status) ? body.status : 'draft';
    const project = await updateVideoProject(body.id, ownerKey(access), data);
    return project ? NextResponse.json(project) : NextResponse.json({ error: 'Không tìm thấy project video.' }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể lưu project video.') }, { status: 500 });
  }
}

export async function DELETE(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    if (!body.id) return NextResponse.json({ error: 'Thiếu id project.' }, { status: 400 });
    await deleteVideoProject(body.id, ownerKey(access));
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể xóa project video.') }, { status: 500 });
  }
}
