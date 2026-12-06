import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import Loading from '../components/Loading';

export default function ProtectedRoute({ admin = false, roles = [] }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking your session…" />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  if (admin && user?.platformRole !== 'admin') return <Navigate to="/dashboard" replace />;
  if (roles.length && !roles.some((role) => user?.roles?.includes(role)) && user?.platformRole !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}
