'use client';

import { useState } from 'react';
import { Sparkles, Send, CheckCircle2, X, Loader2 } from 'lucide-react';
import type { FlashNoticeConfig, OverlayConfig, ScaleMode, Screen } from '@/lib/types';
import { MiniTvPreview } from './MiniTvPreview';

interface CopilotPlan {
  summary: string;
  aiMode: 'gemini' | 'fallback';
  model: string;
  flashNotice?: FlashNoticeConfig | null;
  overlayConfig?: OverlayConfig | null;
  recommendedPlaylistId?: string | null;
  recommendedScaleMode?: ScaleMode | null;
}

interface Props {
  screens: Screen[];
  onApplyPlan: (
    screenId: string,
    patch: {
      flashNotice?: FlashNoticeConfig | null;
      overlayConfig?: OverlayConfig | null;
      defaultPlaylistId?: string | null;
      scaleMode?: ScaleMode;
    },
    successLabel: string
  ) => Promise<void>;
}

const EXAMPLE_PROMPTS = [
  'Chiều nay trời mưa còn nhiều bánh bông lan, giảm 20% song ngữ Pháp–Việt trong 2 tiếng',
  'Tạm hết Bánh Mì Đặc Biệt trong 1 tiếng, báo khéo cho khách biết',
  'Bật QR đánh giá Google 5 sao và chữ chạy nhận đặt tiệc Lẩu Thái Tom-Yum',
  'Tắt thông báo đang hiển thị quay về menu thường',
];

export function AiCopilotBar({ screens, onApplyPlan }: Props) {
  const [targetScreenId, setTargetScreenId] = useState(screens[0]?.id ?? '');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<{
    screenId: string;
    screenName: string;
    geminiConfigured: boolean;
    plan: CopilotPlan;
  } | null>(null);

  if (screens.length === 0) return null;

  const effectiveScreenId = screens.some((s) => s.id === targetScreenId)
    ? targetScreenId
    : screens[0].id;

  async function handleAsk(e: React.FormEvent, overridePrompt?: string) {
    e.preventDefault();
    const text = (overridePrompt ?? prompt).trim();
    if (!text) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screenId: effectiveScreenId, prompt: text }),
      });
      const data = (await res.json()) as {
        screenId?: string;
        screenName?: string;
        geminiConfigured?: boolean;
        plan?: CopilotPlan;
        error?: string;
      };
      if (!res.ok || !data.plan || !data.screenId) {
        setError(data.error || 'Không tạo được phương án AI');
        return;
      }
      setProposal({
        screenId: data.screenId,
        screenName: data.screenName ?? 'TV',
        geminiConfigured: Boolean(data.geminiConfigured),
        plan: data.plan,
      });
    } catch {
      setError('Lỗi kết nối tới Trợ lý AI.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmApply() {
    if (!proposal) return;
    setApplying(true);
    try {
      const p = proposal.plan;
      await onApplyPlan(
        proposal.screenId,
        {
          ...(p.flashNotice !== undefined && p.flashNotice !== null
            ? { flashNotice: p.flashNotice }
            : {}),
          ...(p.overlayConfig !== undefined && p.overlayConfig !== null
            ? { overlayConfig: p.overlayConfig }
            : {}),
          ...(p.recommendedPlaylistId ? { defaultPlaylistId: p.recommendedPlaylistId } : {}),
          ...(p.recommendedScaleMode ? { scaleMode: p.recommendedScaleMode } : {}),
        },
        `Trợ lý AI đã áp dụng lệnh lên ${proposal.screenName}!`
      );
      setProposal(null);
      setPrompt('');
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#D4A853]/30 bg-gradient-to-br from-[#151821] via-[#11151C] to-[#12161E] p-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="text-xs font-bold text-white">
              Trợ Lý AI Điều Khiển TV <span className="text-[#D4A853]">· Gemini Copilot</span>
            </h3>
            <p className="text-[11px] text-zinc-400">
              Gõ 1 câu tự nhiên — AI tự soạn thông báo song ngữ Pháp–Anh–Việt, QR Code &amp; giờ tự tắt để bạn duyệt 1 chạm.
            </p>
          </div>
        </div>

        {screens.length > 1 && (
          <select
            value={effectiveScreenId}
            onChange={(e) => setTargetScreenId(e.target.value)}
            aria-label="Chọn TV cho Trợ lý AI"
            className="rounded-lg border border-white/12 bg-[#090B0F] px-2.5 py-1.5 text-[11px] text-zinc-200 outline-none focus:border-[#D4A853]"
          >
            {screens.map((s) => (
              <option key={s.id} value={s.id}>
                TV: {s.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <form onSubmit={handleAsk} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="VD: Chiều nay trời mưa ế bánh bông lan, tạo banner giảm 20% song ngữ Pháp–Việt tới 20h..."
          className="min-w-0 flex-1 rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-4 py-2.5 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          {loading ? 'AI đang soạn...' : 'Tạo phương án AI'}
        </button>
      </form>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {EXAMPLE_PROMPTS.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={(e) => {
              setPrompt(ex);
              void handleAsk(e, ex);
            }}
            className="rounded-lg border border-white/8 bg-[#090B0F]/80 px-2.5 py-1 text-[10px] text-zinc-400 transition hover:border-[#D4A853]/40 hover:text-[#F5DFAC]"
          >
            “{ex.length > 52 ? `${ex.slice(0, 52)}...` : ex}”
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      {/* Safe Human-in-the-Loop AI Action Preview with Live Mini-TV Bezel */}
      {proposal && (() => {
        const targetScreen = screens.find((s) => s.id === proposal.screenId) ?? screens[0];
        return (
          <div className="mt-4 rounded-xl border border-[#D4A853]/40 bg-[#090B0F] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#F5DFAC]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Đề xuất cho {proposal.screenName}{' '}
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-normal text-zinc-300">
                    {proposal.plan.aiMode === 'gemini' ? proposal.plan.model : 'Mẫu nhanh (Chưa có GEMINI_API_KEY)'}
                  </span>
                </p>
                <p className="mt-1 text-xs text-zinc-300">{proposal.plan.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => setProposal(null)}
                aria-label="Đóng đề xuất AI"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-12 items-center">
              <div className="space-y-2.5 sm:col-span-7">
                {proposal.plan.flashNotice && (
                  <div className="rounded-xl border border-white/10 bg-[#11151C] p-3 text-xs">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Thông báo trên TV ({proposal.plan.flashNotice.enabled ? proposal.plan.flashNotice.mode : 'TẮT'})
                    </p>
                    {proposal.plan.flashNotice.enabled ? (
                      <>
                        <p className="mt-1 font-bold text-[#F5DFAC]">{proposal.plan.flashNotice.title}</p>
                        {proposal.plan.flashNotice.message && (
                          <p className="mt-0.5 text-zinc-300">{proposal.plan.flashNotice.message}</p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1 text-zinc-400">Sẽ tắt thông báo đang phủ để quay về menu gốc.</p>
                    )}
                  </div>
                )}

                {proposal.plan.overlayConfig && (
                  <div className="rounded-xl border border-white/10 bg-[#11151C] p-3 text-xs text-zinc-300 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Lớp phủ QR &amp; Chữ chạy
                    </p>
                    <p>
                      QR Code:{' '}
                      <strong>
                        {proposal.plan.overlayConfig.qrEnabled
                          ? `BẬT (${proposal.plan.overlayConfig.qrLabel || 'QR'})`
                          : 'TẮT'}
                      </strong>
                    </p>
                    {proposal.plan.overlayConfig.tickerEnabled && (
                      <p>Chữ chạy: “{proposal.plan.overlayConfig.tickerText}”</p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-center sm:col-span-5">
                <MiniTvPreview
                  screenName={targetScreen.name}
                  orientationDeg={targetScreen.orientationDeg}
                  backdropUrl={targetScreen.lastScreenshotUrl}
                  flashNotice={proposal.plan.flashNotice ?? targetScreen.flashNotice}
                  overlayConfig={proposal.plan.overlayConfig ?? targetScreen.overlayConfig}
                  compact
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-white/8 pt-3">
              <button
                type="button"
                onClick={() => setProposal(null)}
                className="min-h-[40px] rounded-xl border border-white/12 px-4 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/5"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmApply()}
                disabled={applying}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {applying ? 'Đang đẩy lên TV...' : 'Duyệt & Đẩy Lên TV Ngay'}
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
