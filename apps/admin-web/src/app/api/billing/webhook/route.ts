import { NextResponse } from 'next/server';
import { verifyStripeWebhookSignature } from '@/lib/security';
import { updateVenueByStripeIdentifier } from '@/lib/store';

export async function POST(req: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: 'Stripe webhook secret is not configured.' },
      { status: 503 }
    );
  }

  const rawBody = await req.text();
  const signatureHeader = req.headers.get('stripe-signature');

  const valid = verifyStripeWebhookSignature({
    rawBody,
    signatureHeader,
    webhookSecret,
  });

  if (!valid) {
    return NextResponse.json({ error: 'Invalid Stripe signature.' }, { status: 400 });
  }

  let event: {
    type?: string;
    data?: {
      object?: {
        id?: string;
        client_reference_id?: string | null;
        customer?: string | null;
        subscription?: string | null;
        current_period_end?: number | null;
        metadata?: { venueId?: string };
      };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body' }, { status: 400 });
  }

  const obj = event.data?.object ?? {};
  const venueId = obj.metadata?.venueId ?? obj.client_reference_id ?? null;
  const stripeCustomerId = typeof obj.customer === 'string' ? obj.customer : null;
  const stripeSubscriptionId =
    typeof obj.subscription === 'string'
      ? obj.subscription
      : event.type?.startsWith('customer.subscription.') && typeof obj.id === 'string'
        ? obj.id
        : null;
  const periodEndIso =
    typeof obj.current_period_end === 'number'
      ? new Date(obj.current_period_end * 1000).toISOString()
      : null;

  switch (event.type) {
    case 'checkout.session.completed':
    case 'invoice.paid':
      await updateVenueByStripeIdentifier({
        venueId,
        stripeCustomerId,
        stripeSubscriptionId,
        billingStatus: 'active',
        billingPeriodEnd: periodEndIso,
      });
      break;
    case 'invoice.payment_failed':
      await updateVenueByStripeIdentifier({
        venueId,
        stripeCustomerId,
        stripeSubscriptionId,
        billingStatus: 'past_due',
      });
      break;
    case 'customer.subscription.deleted':
      await updateVenueByStripeIdentifier({
        venueId,
        stripeCustomerId,
        stripeSubscriptionId,
        billingStatus: 'suspended',
        suspendedReason: 'Gói thuê bao Stripe đã kết thúc hoặc bị hủy.',
      });
      break;
    default:
      break;
  }

  return NextResponse.json({ received: true, type: event.type ?? 'unknown' });
}
