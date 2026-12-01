import { isAdminAuthenticated } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/store';
import { StudioShell } from '@/components/StudioShell';

export const dynamic = 'force-dynamic';

export default async function StudioPage() {
  const authenticated = await isAdminAuthenticated();
  const isCloud = isSupabaseConfigured();

  return <StudioShell initialAuthenticated={authenticated} isCloudMode={isCloud} />;
}
