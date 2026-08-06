import { NextResponse } from 'next/server';
import { getFacebookAccounts, getFacebookSelection, selectFacebookPage } from '@/lib/facebook';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || 'local-owner';
  const connection = await getFacebookAccounts(ownerKey);
  const selection = await getFacebookSelection(ownerKey);
  const accounts = connection.map(account => ({ ...account, selected: account.id === selection.selectedPageId }));
  return NextResponse.json({ accounts, selected: selection.selectedPageId });
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const { pageId } = await request.json().catch(() => ({}));
  if (!pageId) return NextResponse.json({ error: 'pageId là bắt buộc.' }, { status: 400 });
  try {
    const selected = await selectFacebookPage(access.email || 'local-owner', String(pageId));
    return NextResponse.json({ success: true, page: { id: pageId, name: selected.metadata?.selectedPageName || 'Facebook Page' } });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
