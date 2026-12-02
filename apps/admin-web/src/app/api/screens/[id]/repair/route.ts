import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { normalizePairingCode, recordAuditLog, repairScreenByCode } from '@/lib/store';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { session, errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const body = (await req.json()) as { pairingCode?: string };
    const rawCode = body.pairingCode?.trim() ?? '';
    if (!rawCode) {
      return NextResponse.json(
        { error: 'Vui lòng nhập mã ghép 6 ký tự đang hiển thị trên TV.' },
        { status: 400 }
      );
    }

    const result = await repairScreenByCode({
      screenId: id,
      pairingCode: rawCode,
    });

    await recordAuditLog({
      session,
      venueId: result.screen.venueId,
      action: 'screen.repair',
      targetType: 'screen',
      targetId: result.screen.id,
      targetName: result.screen.name,
      summary: `${result.screen.name}: ghép lại mã ${normalizePairingCode(rawCode)} (giữ nguyên toàn bộ cài đặt)`,
    });

    return NextResponse.json({ screen: result.screen }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Re-pair failed' },
      { status: 400 }
    );
  }
}
