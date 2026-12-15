import PageLoader from '@/components/PageLoader';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { signInPath } from '@/lib/safeRedirect';

export default function RequireSession() {
  const { loading, user } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (loading) return <PageLoader session />;
  if (!user) return <Navigate replace to={signInPath(pathname + search + hash)} />;
  return <Outlet key={user.id} />;
}
