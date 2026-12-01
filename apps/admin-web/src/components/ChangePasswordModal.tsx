'use client';

import { useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import type { StudioLocale } from '@/lib/i18n';

const PW_COPY = {
  vi: {
    title: 'Đổi mật khẩu tài khoản',
    subtitle: 'Bảo vệ tài khoản Cổng Khách Hàng của cửa hàng bằng mật khẩu riêng (tối thiểu 8 ký tự).',
    currentLabel: 'Mật khẩu hiện tại',
    newLabel: 'Mật khẩu mới (ít nhất 8 ký tự)',
    confirmLabel: 'Nhập lại mật khẩu mới',
    mismatch: 'Mật khẩu mới nhập lại không khớp.',
    tooShort: 'Mật khẩu mới cần tối thiểu 8 ký tự.',
    cancel: 'Hủy',
    save: 'Lưu mật khẩu mới',
    saving: 'Đang lưu...',
    success: 'Đã đổi mật khẩu thành công!',
  },
  fr: {
    title: 'Changer mon mot de passe',
    subtitle: 'Sécurisez votre Portail Client avec un mot de passe personnel (8 caractères minimum).',
    currentLabel: 'Mot de passe actuel',
    newLabel: 'Nouveau mot de passe (min. 8 caractères)',
    confirmLabel: 'Confirmer le nouveau mot de passe',
    mismatch: 'Les deux nouveaux mots de passe ne correspondent pas.',
    tooShort: 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
    cancel: 'Annuler',
    save: 'Enregistrer',
    saving: 'Enregistrement...',
    success: 'Mot de passe mis à jour avec succès !',
  },
  en: {
    title: 'Change Account Password',
    subtitle: 'Protect your Client Portal with a personal password (minimum 8 characters).',
    currentLabel: 'Current password',
    newLabel: 'New password (min. 8 characters)',
    confirmLabel: 'Confirm new password',
    mismatch: 'New passwords do not match.',
    tooShort: 'New password must be at least 8 characters.',
    cancel: 'Cancel',
    save: 'Save New Password',
    saving: 'Saving...',
    success: 'Password updated successfully!',
  },
} as const;

export function ChangePasswordModal({
  locale,
  onClose,
  onSuccess,
}: {
  locale: StudioLocale;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const copy = PW_COPY[locale];
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError(copy.tooShort);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(copy.mismatch);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Error');
        return;
      }
      onSuccess(copy.success);
      onClose();
    } catch {
      setError('Network error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#11151C] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">{copy.title}</h2>
              <p className="text-xs text-zinc-400">{copy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">
              {copy.currentLabel}
            </label>
            <div className="relative">
              <input
                type={show ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 pr-10 text-sm text-white outline-none focus:border-[#D4A853]"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:text-white"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">
              {copy.newLabel}
            </label>
            <input
              type={show ? 'text' : 'password'}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#D4A853]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">
              {copy.confirmLabel}
            </label>
            <input
              type={show ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#D4A853]"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-extrabold text-black transition hover:brightness-110 disabled:opacity-50"
            >
              {busy ? copy.saving : copy.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
