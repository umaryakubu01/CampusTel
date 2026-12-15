import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AccessDenied from '../components/common/AccessDenied';
import { canAccessPage } from './permissions';

export default function RoleRoute() {
  const { admin } = useAuth();
  const { pathname } = useLocation();
  return canAccessPage(admin?.role, pathname) ? <Outlet /> : <AccessDenied />;
}
