'use client';

import { useState } from 'react';
import {
  BookOpen,
  X,
  ArrowRight,
  UploadCloud,
  Megaphone,
  Moon,
  Camera,
  Tv,
  Store,
  Bell,
  Building2,
  ShieldCheck,
} from 'lucide-react';

interface Props {
  isAdmin: boolean;
  onClose: () => void;
  onAction: (action: 'publish' | 'notice' | 'hours' | 'pair' | 'venues' | 'alerts' | 'analytics') => void;
}

/**
 * Always-accessible Plain-Vietnamese Quick-Start Guide tailored for both:
 * 1) Restaurant Owners (Chủ tiệm ăn mới dùng lần đầu)
 * 2) New TYM Admins (Quy trình setup quán & TV mới từ A->Z)
 */
export function QuickGuideModal({ isAdmin, onClose, onAction }: Props) {
  const [roleView, setRoleView] = useState<'owner' | 'admin'>(isAdmin ? 'admin' : 'owner');

  const ownerSteps = [
    {
      icon: <UploadCloud className="h-5 w-5 text-[#D4A853]" />,
      title: '1. Muốn đăng video hoặc ảnh mới lên TV?',
      desc: 'Bấm nút "Đưa Video lên TV" ngay đầu trang → chọn file từ điện thoại/máy tính → bấm Đưa Lên TV Ngay. TV sẽ tự tải về bộ nhớ trong và chạy mượt ngay cả khi rớt Wi-Fi.',
      cta: 'Thử đưa Video lên TV',
      action: 'publish' as const,
    },
    {
      icon: <Megaphone className="h-5 w-5 text-amber-300" />,
      title: '2. Quán đột xuất hết món hoặc muốn giảm giá hôm nay?',
      desc: 'Bấm "Khuyến mãi / Hết món" → gõ 1 câu tiếng Việt (vd: "Giảm 20% bánh tới 20h"), trợ lý AI sẽ tự viết câu song ngữ Pháp–Việt và cho bạn xem trước mặt TV trước khi phát.',
      cta: 'Mở bảng Khuyến mãi & AI',
      action: 'notice' as const,
    },
    {
      icon: <Moon className="h-5 w-5 text-indigo-300" />,
      title: '3. Hẹn giờ tự tắt màn hình buổi tối & đổi Menu Sáng–Tối',
      desc: 'Bấm "Giờ ngủ đen" để TV tự tắt sáng tiết kiệm điện sau giờ đóng cửa, hoặc vào mục "Lịch Giờ" để đặt buổi sáng chiếu Menu sáng, buổi chiều chiếu Menu chiều.',
      cta: 'Chỉnh giờ mở / tắt TV',
      action: 'hours' as const,
    },
    {
      icon: <Camera className="h-5 w-5 text-emerald-300" />,
      title: '4. Kiểm tra xem TV ngoài quán có đang chiếu đúng không',
      desc: 'Ở thẻ TV của quán, bấm "Chụp TV" để nhận ảnh chụp thật ngay tại quán (mất khoảng 10–60 giây) hoặc bấm "Xem thử TV" để xem trước vòng lặp video.',
      cta: null,
      action: null,
    },
  ];

  const adminSteps = [
    {
      icon: <Store className="h-5 w-5 text-[#D4A853]" />,
      title: 'Bước 1 · Tạo Quán mới & cấp tài khoản Chủ quán',
      desc: 'Vào mục "Quán" để thêm tên nhà hàng & múi giờ. Sau đó vào "Báo Cáo & Agency" → "Cổng Khách Hàng" để tạo email/mật khẩu riêng cho chủ quán (họ chỉ thấy đúng TV của quán mình).',
      cta: 'Mở danh sách Quán',
      action: 'venues' as const,
    },
    {
      icon: <Tv className="h-5 w-5 text-emerald-300" />,
      title: 'Bước 2 · Cài App & Ghép TV ngoài quán (30 giây)',
      desc: 'Trên TV TCL / Fire TV, tải app từ link ngắn tym-screen.vercel.app/apk → mở app lấy mã ghép 6 ký tự trên màn hình → bấm "+ Ghép TV Mới" nhập mã đó vào là xong.',
      cta: 'Ghép TV Mới ngay',
      action: 'pair' as const,
    },
    {
      icon: <UploadCloud className="h-5 w-5 text-sky-300" />,
      title: 'Bước 3 · Đưa Video đầu tiên & chỉnh góc xoay TV',
      desc: 'Bấm "Đưa Video lên TV" để tải clip đầu tiên cho khách. Nếu TV treo dọc, mở mục "Cài đặt kỹ thuật" dưới thẻ TV và chọn góc xoay 90° hoặc 270°.',
      cta: 'Đưa Video lên TV',
      action: 'publish' as const,
    },
    {
      icon: <Bell className="h-5 w-5 text-amber-300" />,
      title: 'Bước 4 · Bật Cảnh báo Telegram chống TV rớt mạng',
      desc: 'Bấm biểu tượng chuông 🔔 trên thanh công cụ để nhập Telegram Bot. Nếu TV ngoài quán mất mạng trong giờ mở cửa, điện thoại bạn sẽ nhận tin nhắn ngay (tự bỏ qua giờ ngủ ban đêm).',
      cta: 'Cấu hình cảnh báo ngay',
      action: 'alerts' as const,
    },
  ];

  const list = roleView === 'owner' ? ownerSteps : adminSteps;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D4A853]/40 bg-[#11151C] p-5 shadow-2xl sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Hướng Dẫn Sử Dụng Nhanh (3 Phút)</h2>
              <p className="text-xs text-zinc-400">
                Chọn đúng vai trò của bạn để xem các bước làm dễ hiểu nhất — không cần biết kỹ thuật.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Role Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1">
          <button
            type="button"
            onClick={() => setRoleView('owner')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
              roleView === 'owner'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Tôi là Chủ Tiệm Ăn
          </button>
          <button
            type="button"
            onClick={() => setRoleView('admin')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
              roleView === 'admin'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Tôi là Admin TYM
          </button>
        </div>

        {/* Steps */}
        <div className="space-y-3">
          {list.map((item, idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#090B0F] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5">
                  {item.icon}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
                </div>
              </div>
              {item.cta && item.action && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAction(item.action);
                  }}
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/15 px-3.5 py-2 text-xs font-bold text-[#F5DFAC] transition hover:bg-[#D4A853]/25"
                >
                  {item.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-white/8 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl bg-[#D4A853] px-5 py-2 text-xs font-bold text-black hover:bg-[#E8C77B]"
          >
            Đã hiểu, bắt đầu sử dụng
          </button>
        </div>
      </div>
    </div>
  );
}
