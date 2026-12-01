import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { createVenue, deleteVenue, recordAuditLog, updateVenue } from '@/lib/store';
import type { VenueBillingStatus, VenuePlanTier } from '@/lib/types';

const VALID_BILLING_STATUSES = new Set<VenueBillingStatus>(['trial', 'active', 'past_due', 'suspended']);
const VALID_PLAN_TIERS = new Set<VenuePlanTier>(['starter', 'pro', 'agency']);

export async function POST(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession('admin');
    if (errorResponse || !session) return errorResponse!;
    const body = (await req.json()) as {
      name?: string;
      timezone?: string;
      address?: string;
      phone?: string;
      billingStatus?: VenueBillingStatus;
      planTier?: VenuePlanTier;
      monthlyPriceCad?: number;
      maxScreens?: number;
    };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: 'Tên quán không được để trống.' }, { status: 400 });
    }
    const billingStatus =
      body.billingStatus && VALID_BILLING_STATUSES.has(body.billingStatus)
        ? body.billingStatus
        : 'trial';
    const planTier =
      body.planTier && VALID_PLAN_TIERS.has(body.planTier) ? body.planTier : 'pro';

    const venue = await createVenue({
      name: body.name.trim(),
      timezone: body.timezone || 'America/Toronto',
      address: body.address,
      phone: body.phone,
      billingStatus,
      planTier,
      monthlyPriceCad:
        body.monthlyPriceCad !== undefined ? Math.max(0, Math.round(Number(body.monthlyPriceCad))) : undefined,
      maxScreens:
        body.maxScreens !== undefined ? Math.max(1, Math.min(200, Math.round(Number(body.maxScreens)))) : undefined,
    });

    await recordAuditLog({
      session,
      venueId: venue.id,
      action: 'venue.create',
      targetType: 'venue',
      targetId: venue.id,
      targetName: venue.name,
      summary: `Tạo quán mới "${venue.name}" (Gói ${planTier.toUpperCase()} · ${billingStatus})`,
    });

    return NextResponse.json({ venue }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create venue' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession('admin');
    if (errorResponse || !session) return errorResponse!;
    const body = (await req.json()) as {
      id?: string;
      name?: string;
      timezone?: string;
      address?: string | null;
      phone?: string | null;
      billingStatus?: VenueBillingStatus;
      planTier?: VenuePlanTier;
      monthlyPriceCad?: number;
      maxScreens?: number;
      billingPeriodEnd?: string | null;
      suspendedReason?: string | null;
    };
    if (!body.id) {
      return NextResponse.json({ error: 'Thiếu mã quán (id).' }, { status: 400 });
    }
    if (body.name !== undefined && !body.name.trim()) {
      return NextResponse.json({ error: 'Tên quán không được để trống.' }, { status: 400 });
    }
    if (body.billingStatus !== undefined && !VALID_BILLING_STATUSES.has(body.billingStatus)) {
      return NextResponse.json({ error: 'Trạng thái gói cước không hợp lệ.' }, { status: 400 });
    }
    if (body.planTier !== undefined && !VALID_PLAN_TIERS.has(body.planTier)) {
      return NextResponse.json({ error: 'Hạng gói cước không hợp lệ.' }, { status: 400 });
    }

    const venue = await updateVenue(body.id, {
      name: body.name,
      timezone: body.timezone,
      address: body.address,
      phone: body.phone,
      billingStatus: body.billingStatus,
      planTier: body.planTier,
      monthlyPriceCad:
        body.monthlyPriceCad !== undefined ? Math.max(0, Math.round(Number(body.monthlyPriceCad))) : undefined,
      maxScreens:
        body.maxScreens !== undefined ? Math.max(1, Math.min(200, Math.round(Number(body.maxScreens)))) : undefined,
      billingPeriodEnd: body.billingPeriodEnd,
      suspendedReason: body.suspendedReason,
    });

    const billingChanged =
      body.billingStatus !== undefined || body.planTier !== undefined || body.monthlyPriceCad !== undefined;
    await recordAuditLog({
      session,
      venueId: venue.id,
      action: billingChanged ? 'venue.billing_update' : 'venue.update',
      targetType: 'venue',
      targetId: venue.id,
      targetName: venue.name,
      summary: billingChanged
        ? `Cập nhật gói cước "${venue.name}" → ${(venue.planTier ?? 'pro').toUpperCase()} · ${venue.billingStatus ?? 'active'} ($${venue.monthlyPriceCad ?? 69} CAD/tháng)`
        : `Cập nhật thông tin quán "${venue.name}"`,
    });

    return NextResponse.json({ venue });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update venue' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession('admin');
    if (errorResponse || !session) return errorResponse!;
    const url = new URL(req.url);
    const id = url.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Thiếu mã quán (id).' }, { status: 400 });
    }
    const ok = await deleteVenue(id);
    if (!ok) {
      return NextResponse.json({ error: 'Không tìm thấy quán.' }, { status: 404 });
    }
    await recordAuditLog({
      session,
      action: 'venue.delete',
      targetType: 'venue',
      targetId: id,
      summary: `Xóa quán ID ${id}`,
    });
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete venue' },
      { status: 400 }
    );
  }
}
