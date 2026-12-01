import { isAdminAuthenticated } from '@/lib/auth';
import { LandingPage } from '@/components/LandingPage';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const authenticated = await isAdminAuthenticated();
  return <LandingPage isAuthenticated={authenticated} />;
}
