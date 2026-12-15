import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { homeForRole } from '../../routes/permissions';
import Button from './Button';

export default function AccessDenied() {
  const { admin, restoreSession } = useAuth();
  const home = homeForRole(admin?.role);
  const { pathname } = useLocation();
  if (pathname === '/access-denied' && home !== '/access-denied') return <Navigate to={home} replace />;
  return <section className="error-card" role="alert">
    <h1>Access denied</h1>
    <p>{home === '/access-denied'
      ? 'Your account needs an assigned administrator role. Contact a Super Admin to complete your account migration. If no Super Admin exists, the system operator must use the documented Super Admin bootstrap procedure.'
      : 'Your administrator role does not have access to this page.'}</p>
    <div className="button-row">
      {home !== '/access-denied' && <Link className="button button--secondary" to={home}>Go to your authorized page</Link>}
      <Button onClick={restoreSession}>Refresh permissions</Button>
    </div>
  </section>;
}
