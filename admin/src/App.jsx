import ContentList from './components/content/ContentList';
import ContentForm from './components/content/ContentForm';
import { contentResources } from './components/content/resources';
import Incidents from './pages/Incidents/Incidents';
import IncidentsDetails from './pages/Incidents/IncidentsDetails';
import Support from './pages/Support/Support';
import SupportDetails from './pages/Support/SupportDetails';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import AdminLayout from './components/layout/AdminLayout';
import Login from './pages/Login/Login';
import Dashboard from './pages/Dashboard/Dashboard';
import Loading from './components/common/Loading';
import Button from './components/common/Button';

export default function App() {
  const { authenticated, loading, sessionError, restoreSession, logout } = useAuth();
  if (loading) return <Loading fullPage label="Checking your session…" />;
  if (sessionError) return <main className="session-error"><section className="error-card" role="alert">
    <h1>Unable to restore your session</h1><p>{sessionError}</p>
    <div className="button-row"><Button onClick={restoreSession}>Retry</Button><Button variant="secondary" onClick={logout}>Back to sign in</Button></div>
  </section></main>;
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route element={<ProtectedRoute />}><Route element={<AdminLayout />}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/incidents" element={<Incidents />} />
      <Route path="/incidents/:id" element={<IncidentsDetails />} />
      <Route path="/support" element={<Support />} />
      <Route path="/support/:id" element={<SupportDetails />} />
      {contentResources.map(resource => <Route key={resource.path} path={resource.path}>
        <Route index element={<ContentList key={resource.path} resource={resource} />} />
        <Route path="new" element={<ContentForm resource={resource} />} />
        <Route path=":id/edit" element={<ContentForm resource={resource} />} />
      </Route>)}
    </Route></Route>
    <Route path="*" element={<Navigate to={authenticated ? '/dashboard' : '/login'} replace />} />
  </Routes>;
}
