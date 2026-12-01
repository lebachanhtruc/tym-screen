import { redirect } from 'next/navigation';
import { getStudioSession } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/store';
import { StudioShell } from '@/components/StudioShell';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const session = await getStudioSession();
  // Never expose Admin portal if a client account is currently signed in
  if (session && session.role !== 'admin') {
    redirect('/studio');
  }

  const isCloud = isSupabaseConfigured();

  return (
    <StudioShell
      portalMode="admin"
      initialAuthenticated={session?.role === 'admin'}
      isCloudMode={isCloud}
    />
  );
}
