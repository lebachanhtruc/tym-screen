import { redirect } from 'next/navigation';
import { getStudioSession } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/store';
import { StudioShell } from '@/components/StudioShell';

export const dynamic = 'force-dynamic';

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  if (params?.mode === 'admin') {
    redirect('/admin');
  }

  const session = await getStudioSession();
  const isCloud = isSupabaseConfigured();

  return (
    <StudioShell
      portalMode="client"
      initialAuthenticated={Boolean(session)}
      isCloudMode={isCloud}
    />
  );
}
