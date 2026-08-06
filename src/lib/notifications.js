import { getNotificationChannel, addNotificationLog } from '@/lib/db-runtime';
import { decryptSecret } from '@/lib/secure';

function safeWebhookUrl(value, provider) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase();
  if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host) || host.endsWith('.local')) return null;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(host)) return null;
  if (provider === 'discord' && !['discord.com', 'discordapp.com'].includes(host)) return null;
  if (provider === 'slack' && host !== 'hooks.slack.com') return null;
  if (provider === 'telegram' && host !== 'api.telegram.org') return null;
  return url.toString();
}

function buildBody(provider, event, message, payload = {}) {
  if (provider === 'discord') return { content: `WangHie · ${event}\n${message}`, embeds: [{ title: event, description: message, fields: Object.entries(payload).slice(0, 8).map(([name, value]) => ({ name, value: String(value).slice(0, 300), inline: true })) }] };
  if (provider === 'slack') return { text: `WangHie · ${event}\n${message}\n${Object.entries(payload).map(([key, value]) => `${key}: ${value}`).join('\n')}` };
  if (provider === 'telegram') return { text: `WangHie · ${event}\n${message}\n${Object.entries(payload).map(([key, value]) => `${key}: ${value}`).join('\n')}` };
  return { event, message, payload, sentAt: new Date().toISOString() };
}

export async function notifyCampaign({ ownerKey, event, message, payload = {} }) {
  const channels = (await Promise.all(['webhook', 'discord', 'telegram'].map(async provider => ({ provider, row: await getNotificationChannel(ownerKey, provider) })))).filter(item => item.row);
  if (!channels.length) return [];
  return Promise.all(channels.map(async ({ provider, row }) => {
    let url = null;
    try { url = safeWebhookUrl(decryptSecret(row.secret_encrypted), provider); } catch { url = null; }
    if (!url) {
      await addNotificationLog({ ownerKey, provider, event, status: 'failed', payload, error: 'Webhook URL không hợp lệ.' });
      return { provider, status: 'failed' };
    }
    const body = buildBody(provider, event, message, payload);
    if (provider === 'telegram') {
      let metadata = {};
      try { metadata = row.metadata ? JSON.parse(row.metadata) : {}; } catch { metadata = {}; }
      const chatId = metadata.chatId;
      if (!chatId) {
        await addNotificationLog({ ownerKey, provider, event, status: 'failed', payload, error: 'Thiếu chatId Telegram.' });
        return { provider, status: 'failed' };
      }
      const telegramUrl = new URL(url);
      telegramUrl.searchParams.set('chat_id', chatId);
      telegramUrl.searchParams.set('text', body.text);
      url = telegramUrl.toString();
      body.text = undefined;
    }
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: provider === 'telegram' ? undefined : JSON.stringify(body) });
      const responseText = await response.text().catch(() => '');
      await addNotificationLog({ ownerKey, provider, event, status: response.ok ? 'sent' : 'failed', payload, response: responseText.slice(0, 500), error: response.ok ? null : `HTTP ${response.status}` });
      return { provider, status: response.ok ? 'sent' : 'failed' };
    } catch (error) {
      await addNotificationLog({ ownerKey, provider, event, status: 'failed', payload, error: error.message });
      return { provider, status: 'failed' };
    }
  }));
}
