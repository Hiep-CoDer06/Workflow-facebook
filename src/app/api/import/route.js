import { NextResponse } from 'next/server';
import { addAuditLog, createPost } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

function parseCsvLine(line) {
  const values = []; let current = ''; let quoted = false;
  for (let index = 0; index < line.length; index += 1) { const char = line[index]; if (char === '"' && line[index + 1] === '"') { current += '"'; index += 1; } else if (char === '"') quoted = !quoted; else if (char === ',' && !quoted) { values.push(current); current = ''; } else current += char; }
  values.push(current); return values;
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const data = await request.json().catch(() => ({}));
    let rows = Array.isArray(data.posts) ? data.posts : [];
    if (!rows.length && typeof data.csv === 'string') { const lines = data.csv.split(/\r?\n/).filter(Boolean); const headers = parseCsvLine(lines.shift() || ''); rows = lines.map(line => Object.fromEntries(parseCsvLine(line).map((value, index) => [headers[index], value]))); }
    if (!rows.length) return NextResponse.json({ error: 'Không tìm thấy dữ liệu import.' }, { status: 400 });
    const results = []; const errors = [];
    for (const [index, row] of rows.slice(0, 100).entries()) { const content = String(row.content || row.message || '').trim(); if (!content) { errors.push({ row: index + 1, error: 'Thiếu content' }); continue; } const scheduledAt = row.scheduled_at && new Date(String(row.scheduled_at).replace(' ', 'T')).getTime() > Date.now() ? row.scheduled_at : null; results.push(await createPost({ owner_key: access.email || 'local-owner', title: row.title || '', content, media_url: row.media_url || null, media_type: row.media_type || 'none', platform: 'facebook', status: scheduledAt ? 'scheduled' : 'draft', approval_status: row.approval_status || 'draft', scheduled_at: scheduledAt, scheduled_timezone: row.scheduled_timezone || null })); }
    await addAuditLog({ action: 'imported', entity: 'posts', actorEmail: access.email, ownerKey: access.email || 'local-owner', details: { created: results.length, errors: errors.length } });
    return NextResponse.json({ created: results.length, errors, posts: results }, { status: 201 });
  } catch (error) {
    console.error('POST /api/import failed:', error);
    return NextResponse.json({ error: 'Không thể import dữ liệu.' }, { status: 500 });
  }
}
