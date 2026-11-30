'use client';

import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmModal({
  dialog,
  busy,
  onCancel,
  onConfirm,
}: {
  dialog: ConfirmDialogState;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      onClick={() => !busy && onCancel()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[#11151C] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                dialog.destructive
                  ? 'bg-red-500/15 text-red-400 ring-1 ring-red-500/35'
                  : 'bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{dialog.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{dialog.message}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Đóng"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[42px] rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-50 ${
              dialog.destructive
                ? 'bg-red-500 text-white hover:bg-red-400'
                : 'bg-gradient-to-r from-[#D4A853] to-[#B98B35] text-black hover:brightness-110'
            }`}
          >
            {busy ? 'Đang xử lý...' : dialog.confirmLabel || 'Xác nhận'}
          </button>
        </div>
      </div>
    </div>
  );
}
