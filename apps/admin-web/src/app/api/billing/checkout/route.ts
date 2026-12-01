import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { getDashboardState } from '@/lib/store';

export async function POST(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim();
    const body = (await req.json()) as {
      venueId?: string;
      customerEmail?: string;
    };

    if (!body.venueId) {
      return NextResponse.json({ error: 'Thiếu venueId.' }, { status: 400 });
    }

    const state = await getDashboardState();
    const venue = state.venues.find((v) => v.id === body.venueId);
    if (!venue) {
      return NextResponse.json({ error: 'Không tìm thấy quán.' }, { status: 404 });
    }

    if (!stripeSecretKey) {
      return NextResponse.json({
        configured: false,
        message:
          'Stripe chưa được nối khóa STRIPE_SECRET_KEY trên Vercel. Bạn vẫn có thể đổi trạng thái gói cước (Trial / Active / Suspended) thủ công ngay tại đây, và khi thêm STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET hệ thống sẽ tự tạo link thanh toán & gia hạn tự động!',
      });
    }

    const url = new URL(req.url);
    const origin = `${url.protocol}//${url.host}`;
    const priceCad = Math.max(1, Math.round(venue.monthlyPriceCad ?? 89));

    const form = new URLSearchParams();
    form.set('mode', 'subscription');
    form.set('success_url', `${origin}/studio?billing=success&venue=${venue.id}`);
    form.set('cancel_url', `${origin}/studio?billing=cancel&venue=${venue.id}`);
    form.set('client_reference_id', venue.id);
    form.set('metadata[venueId]', venue.id);
    form.set('subscription_data[metadata][venueId]', venue.id);
    form.set('line_items[0][quantity]', '1');
    form.set('line_items[0][price_data][currency]', 'cad');
    form.set('line_items[0][price_data][unit_amount]', String(priceCad * 100));
    form.set('line_items[0][price_data][recurring][interval]', 'month');
    form.set(
      'line_items[0][price_data][product_data][name]',
      `TYM Screen ${(venue.planTier ?? 'pro').toUpperCase()} — ${venue.name}`
    );
    if (body.customerEmail?.trim()) {
      form.set('customer_email', body.customerEmail.trim());
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !data.url) {
      return NextResponse.json(
        { error: data.error?.message || 'Stripe Checkout creation failed' },
        { status: 502 }
      );
    }

    return NextResponse.json({ configured: true, checkoutUrl: data.url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Billing checkout failed' },
      { status: 500 }
    );
  }
}
