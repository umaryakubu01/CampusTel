import ContentList from './components/content/ContentList';
import ContentForm from './components/content/ContentForm';
import { contentResources } from './components/content/resources';
import Incidents from './pages/Incidents/Incidents';
import IncidentsDetails from './pages/Incidents/IncidentsDetails';
import Support from './pages/Support/Support';
import SupportDetails from './pages/Support/SupportDetails';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import RoleRoute from './routes/RoleRoute';
import AccessDenied from './components/common/AccessDenied';
import { homeForRole } from './routes/permissions';
import ProtectedRoute from './routes/ProtectedRoute';
import AdminLayout from './components/layout/AdminLayout';
import Login from './pages/Login/Login';
import Dashboard from './pages/Dashboard/Dashboard';
import RoleOverview from './pages/Overview/RoleOverview';
import ManagementPage from './pages/Administration/ManagementPage';
import AcademicSettingsPage from './pages/Administration/AcademicSettings';
import Timetables from './pages/Department/Timetables';
import TimetableEditor from './pages/Department/TimetableEditor';
import Contacts from './pages/Department/Contacts';
import Loading from './components/common/Loading';
import Button from './components/common/Button';
import ChangePassword from './pages/ChangePassword/ChangePassword';
import CampusContacts from './pages/Contacts/CampusContacts';

export default function App() {
  const { admin, authenticated, loading, sessionError, restoreSession, logout } = useAuth();
  const location = useLocation();
  if (loading) return <Loading fullPage label="Checking your session…" />;
  if (sessionError) return <main className="session-error"><section className="error-card" role="alert">
    <h1>{sessionError.status === 403 ? 'Access denied' : 'Unable to restore your session'}</h1><p>{sessionError.message}</p>
    <div className="button-row"><Button onClick={restoreSession}>Retry</Button><Button variant="secondary" onClick={logout}>Back to sign in</Button></div>
  </section></main>;
  if (authenticated && admin?.mustChangePassword && location.pathname !== '/change-password')
    return <Navigate to="/change-password" replace />;
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route element={<ProtectedRoute />}><Route path="/change-password" element={<ChangePassword />} /></Route>
    <Route element={<ProtectedRoute />}><Route element={<AdminLayout />}><Route element={<RoleRoute />}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/department/overview" element={<RoleOverview />} />
      <Route path="/security/overview" element={<RoleOverview />} />
      <Route path="/medical/overview" element={<RoleOverview />} />
      <Route path="/support/overview" element={<RoleOverview />} />
      <Route path="/security-contacts" element={<CampusContacts domain="security" />} />
      <Route path="/medical-contacts" element={<CampusContacts domain="medical" />} />
      <Route path="/support-contacts" element={<CampusContacts domain="support" />} />
      <Route path="/departments" element={<ManagementPage type="departments" />} />
      <Route path="/administrators" element={<ManagementPage type="administrators" />} />
      <Route path="/academic-settings" element={<AcademicSettingsPage />} />
      <Route path="/timetables" element={<Timetables />} />
      <Route path="/timetables/:id" element={<TimetableEditor />} />
      <Route path="/contacts" element={<Contacts />} />
      <Route path="/incidents" element={<Incidents />} />
      <Route path="/incidents/:id" element={<IncidentsDetails />} />
      <Route path="/support" element={<Support />} />
      <Route path="/support/:id" element={<SupportDetails />} />
      {contentResources.map(resource => <Route key={resource.path} path={resource.path}>
        <Route index element={<ContentList key={resource.path} resource={resource} />} />
        <Route path="new" element={<ContentForm resource={resource} />} />
        <Route path=":id/edit" element={<ContentForm resource={resource} />} />
      </Route>)}
      <Route path="/access-denied" element={<AccessDenied />} />
    </Route></Route></Route>
    <Route path="*" element={<Navigate to={authenticated ? homeForRole(admin?.role) : '/login'} replace />} />
  </Routes>;
}
