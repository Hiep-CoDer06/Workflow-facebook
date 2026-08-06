import { NextResponse } from 'next/server';
import { getPost, updatePost, deletePost } from '@/lib/db-runtime';
import { getWorkspaceIdentity, checkWorkspaceRole } from '@/lib/identity';
import { parseStoredDate } from '@/lib/time';
import { safeErrorMessage } from '@/lib/rateLimit';

const ALLOWED_STATUSES = new Set(['draft', 'scheduled']);
const ALLOWED_APPROVALS = new Set(['draft', 'review', 'approved', 'rejected']);

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const access = await getWorkspaceIdentity(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const post = await getPost(id, access.ownerKey);
    if (!post) return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
    return NextResponse.json(post);
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const access = await getWorkspaceIdentity(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const data = await request.json();
    if (data.approval_status !== undefined) {
      const approvalAccess = await checkWorkspaceRole(request, ['owner', 'reviewer']);
      if (!approvalAccess.allowed) return NextResponse.json({ error: approvalAccess.error }, { status: approvalAccess.status });
    }
    if (data.platform && data.platform !== 'facebook') {
      return NextResponse.json({ error: 'Phiên bản hiện tại chỉ hỗ trợ Facebook' }, { status: 400 });
    }
    if (data.approval_status && !ALLOWED_APPROVALS.has(data.approval_status)) {
      return NextResponse.json({ error: 'Trạng thái duyệt không hợp lệ.' }, { status: 400 });
    }
    if (data.content !== undefined && (typeof data.content !== 'string' || data.content.trim().length > 20_000)) {
      return NextResponse.json({ error: 'Nội dung vượt quá giới hạn cho phép.' }, { status: 413 });
    }
    if (data.status && !ALLOWED_STATUSES.has(data.status)) {
      return NextResponse.json({ error: 'Trạng thái bài viết không hợp lệ' }, { status: 400 });
    }
    const current = await getPost(id, access.ownerKey);
    if (!current) return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
    const scheduledAt = data.scheduled_at !== undefined ? data.scheduled_at : current.scheduled_at;
    if (data.status === 'scheduled' && !scheduledAt) {
      return NextResponse.json({ error: 'Bài lên lịch phải có thời gian đăng.' }, { status: 400 });
    }
    if (data.scheduled_at) {
      const scheduledDate = parseStoredDate(data.scheduled_at);
      if (!scheduledDate) return NextResponse.json({ error: 'Thời gian đăng không hợp lệ.' }, { status: 400 });
      if (data.status === 'scheduled' && scheduledDate.getTime() <= Date.now()) {
        return NextResponse.json({ error: 'Thời gian đăng phải nằm trong tương lai.' }, { status: 400 });
      }
    }
    const post = await updatePost(id, data, access.ownerKey);
    if (!post) return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
    return NextResponse.json(post);
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    await deletePost(id, access.email || 'local-owner');
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 500 });
  }
}
