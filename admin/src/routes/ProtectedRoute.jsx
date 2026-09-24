import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Loading from '../components/common/Loading';

export default function ProtectedRoute() {
  const { authenticated, loading } = useAuth();
  if (loading) return <Loading fullPage label="Checking your session…" />;
  return authenticated ? <Outlet /> : <Navigate to="/login" replace />;
}
