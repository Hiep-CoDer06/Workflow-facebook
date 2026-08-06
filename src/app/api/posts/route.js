import { NextResponse } from 'next/server';
import { getAllPosts, createPost, getStats } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';
import { parseStoredDate } from '@/lib/time';
import { safeErrorMessage } from '@/lib/rateLimit';

const ALLOWED_STATUSES = new Set(['draft', 'scheduled']);
const ALLOWED_APPROVALS = new Set(['draft', 'review', 'approved', 'rejected']);

export async function GET(request) {
  try {
    const access = await getWorkspaceIdentity(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { searchParams } = new URL(request.url);

    if (searchParams.get('stats') === 'true') {
      return NextResponse.json(await getStats(access.ownerKey));
    }

    const filters = {
      status: searchParams.get('status') || 'all',
      platform: searchParams.get('platform') || 'all',
      search: searchParams.get('search') || '',
      ownerKey: access.ownerKey,
    };

    const posts = await getAllPosts(filters);
    return NextResponse.json(posts);
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const access = await getWorkspaceIdentity(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const data = await request.json().catch(() => ({}));
    const content = typeof data.content === 'string' ? data.content.trim() : '';
    if (!content) {
      return NextResponse.json({ error: 'Nội dung bài viết không được để trống' }, { status: 400 });
    }
    if (data.platform && data.platform !== 'facebook') {
      return NextResponse.json({ error: 'Phiên bản hiện tại chỉ hỗ trợ Facebook' }, { status: 400 });
    }
    if (data.status && !ALLOWED_STATUSES.has(data.status)) {
      return NextResponse.json({ error: 'Trạng thái bài viết không hợp lệ' }, { status: 400 });
    }
    if (data.approval_status && !ALLOWED_APPROVALS.has(data.approval_status)) {
      return NextResponse.json({ error: 'Trạng thái duyệt không hợp lệ.' }, { status: 400 });
    }
    if (data.content.length > 20_000 || String(data.title || '').length > 300) {
      return NextResponse.json({ error: 'Nội dung vượt quá giới hạn cho phép.' }, { status: 413 });
    }
    if (data.media_type && !['none', 'photo', 'video'].includes(data.media_type)) {
      return NextResponse.json({ error: 'Định dạng media không hợp lệ.' }, { status: 400 });
    }
    if (data.status === 'scheduled' && !data.scheduled_at) {
      return NextResponse.json({ error: 'Bài lên lịch phải có thời gian đăng.' }, { status: 400 });
    }
    if (data.scheduled_at) {
      const scheduledDate = parseStoredDate(data.scheduled_at);
      if (!scheduledDate) return NextResponse.json({ error: 'Thời gian đăng không hợp lệ.' }, { status: 400 });
      if (scheduledDate.getTime() <= Date.now()) {
        return NextResponse.json({ error: 'Thời gian đăng phải nằm trong tương lai.' }, { status: 400 });
      }
    }
    const post = await createPost({
      ...data,
      owner_key: access.ownerKey,
      content,
      platform: 'facebook',
      status: data.status || (data.scheduled_at ? 'scheduled' : 'draft'),
    });
    return NextResponse.json(post, { status: 201 });
  } catch (error) {
    console.error('POST /api/posts failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo bài viết.') }, { status: 500 });
  }
}
