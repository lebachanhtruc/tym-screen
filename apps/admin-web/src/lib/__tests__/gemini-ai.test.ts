import { describe, expect, it } from 'vitest';
import { buildFallbackCopilotPlan } from '../gemini-ai';

describe('Sprint 6 Gemini AI Copilot — Bilingual Fallback Planner', () => {
  it('generates bilingual Flash Sale notice with auto-expiry from Vietnamese prompt', () => {
    const plan = buildFallbackCopilotPlan({
      prompt: 'Chiều nay trời mưa giảm 20% bánh bông lan trong 2 tiếng',
    });
    expect(plan.flashNotice?.enabled).toBe(true);
    expect(plan.flashNotice?.theme).toBe('gold');
    expect(plan.flashNotice?.title).toContain('-20%');
    expect(plan.flashNotice?.expiresAt).toBeTruthy();
  });

  it('generates urgent sold-out notice and enables QR + Ticker when requested', () => {
    const soldOut = buildFallbackCopilotPlan({
      prompt: 'Tạm hết Bánh Mì Đặc Biệt trong 1 tiếng',
    });
    expect(soldOut.flashNotice?.theme).toBe('urgent');
    expect(soldOut.flashNotice?.mode).toBe('banner');

    const overlay = buildFallbackCopilotPlan({
      prompt: 'Bật QR đánh giá Google 5 sao và chữ chạy nhận đặt tiệc',
    });
    expect(overlay.overlayConfig?.qrEnabled).toBe(true);
    expect(overlay.overlayConfig?.tickerEnabled).toBe(true);
  });

  it('turns off flash notice cleanly when asked to clear', () => {
    const clear = buildFallbackCopilotPlan({
      prompt: 'Tắt thông báo quay về menu thường',
    });
    expect(clear.flashNotice?.enabled).toBe(false);
  });
});
