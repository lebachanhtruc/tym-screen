'use client';

import { useState } from 'react';
import { Bell, Send, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { AlertSettings, OfflineAlertItem } from '@/lib/types';

interface Props {
  initialSettings: AlertSettings;
  activeAlerts: OfflineAlertItem[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function AlertSettingsModal({
  initialSettings,
  activeAlerts,
  onClose,
  onSaved,
}: Props) {
  const [thresholdMin, setThresholdMin] = useState(initialSettings.offlineThresholdMin || 15);
  const [telegramBotToken, setTelegramBotToken] = useState(initialSettings.telegramBotToken || '');
  const [telegramChatId, setTelegramChatId] = useState(initialSettings.telegramChatId || '');
  const [webhookUrl, setWebhookUrl] = useState(initialSettings.webhookUrl || '');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/alerts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offlineThresholdMin: thresholdMin,
          telegramBotToken: telegramBotToken.trim() || null,
          telegramChatId: telegramChatId.trim() || null,
          webhookUrl: webhookUrl.trim() || null,
        }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setStatusMsg(`Lỗi: ${d.error || 'Không thể lưu cấu hình cảnh báo'}`);
        return;
      }
      await onSaved();
      setStatusMsg('Đã lưu cấu hình cảnh báo rớt mạng!');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setStatusMsg(null);
    try {
      const putRes = await fetch('/api/alerts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offlineThresholdMin: thresholdMin,
          telegramBotToken: telegramBotToken.trim() || null,
          telegramChatId: telegramChatId.trim() || null,
          webhookUrl: webhookUrl.trim() || null,
        }),
      });
      if (!putRes.ok) {
        const errData = (await putRes.json()) as { error?: string };
        setStatusMsg(`Lỗi: ${errData.error || 'Cấu hình cảnh báo không hợp lệ'}`);
        return;
      }
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test: true }),
      });
      const data = (await res.json()) as {
        dispatch?: { telegramSent: boolean; webhookSent: boolean; errors: string[] };
      };
      const d = data.dispatch;
      if (d?.telegramSent || d?.webhookSent) {
        setStatusMsg(
          `Đã gửi tin thử thành công (${[
            d.telegramSent ? 'Telegram' : '',
            d.webhookSent ? 'Webhook' : '',
          ]
            .filter(Boolean)
            .join(' + ')})!`
        );
      } else if (d?.errors?.length) {
        setStatusMsg(`Không gửi được: ${d.errors.join('; ')}`);
      } else {
        setStatusMsg('Bạn chưa nhập Telegram hoặc Webhook URL để gửi thử.');
      }
    } finally {
      setTesting(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-[#D4A853]/35 bg-[#11151C] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Cảnh Báo TV Rớt Mạng Thông Minh</h3>
              <p className="text-xs text-zinc-400">
                Chỉ cảnh báo khi TV mất tín hiệu trong giờ quán mở cửa (bỏ qua giờ Ngủ đen).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {activeAlerts.length > 0 && (
          <div className="mt-4 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
            <p className="flex items-center gap-1.5 font-bold text-red-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Đang có {activeAlerts.length} TV rớt mạng trong giờ mở cửa:
            </p>
            <ul className="mt-1.5 space-y-1 pl-4 list-disc">
              {activeAlerts.map((a) => (
                <li key={a.screenId}>
                  <strong>{a.screenName}</strong> ({a.venueName}) — mất tín hiệu {a.minutesOffline} phút
                </li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={handleSave} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-300">
              Ngưỡng mất tín hiệu trước khi báo động (phút)
            </label>
            <input
              type="number"
              min={3}
              max={240}
              value={thresholdMin}
              onChange={(e) => setThresholdMin(Number(e.target.value) || 15)}
              className="mt-1 w-32 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-[#090B0F] p-3.5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#E8C77B]">
              Telegram Bot (Miễn phí · Nhắn ngay về điện thoại)
            </p>
            <input
              type="text"
              value={telegramBotToken}
              onChange={(e) => setTelegramBotToken(e.target.value)}
              placeholder="Bot Token từ @BotFather (vd: 123456:ABC-DEF...)"
              className="w-full rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
            />
            {initialSettings.hasTelegramBotToken && (
              <p className="text-[10px] text-emerald-300/80">
                Bot Token đang được mã hóa ẩn (••••) để bảo mật. Để nguyên nếu giữ token cũ, hoặc nhập token mới / xóa trắng để gỡ.
              </p>
            )}
            <input
              type="text"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="Chat ID của bạn hoặc nhóm vận hành (vd: 987654321)"
              className="w-full rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300">
              Webhook URL (Tùy chọn: Discord, Slack, Zapier, Make, n8n)
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/... hoặc Discord Webhook"
              className="mt-1 w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
            />
          </div>

          {statusMsg && (
            <p className="flex items-center gap-1.5 rounded-lg border border-[#D4A853]/30 bg-[#D4A853]/10 px-3 py-2 text-xs text-[#F5DFAC]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {testing ? 'Đang gửi thử...' : 'Gửi tin thử nghiệm'}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#D4A853] px-4 py-2 text-xs font-bold text-[#090B0F] hover:bg-[#E8C77B] disabled:opacity-50"
              >
                {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
