import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { homeForRole } from '../../routes/permissions';
import Brand from '../../components/common/Brand';
import Button from '../../components/common/Button';
import '../Administration/phase2.css';

export default function ChangePassword() {
  const { admin, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!admin?.mustChangePassword) return <Navigate to={homeForRole(admin?.role)} replace />;
  const submit = async event => {
    event.preventDefault(); setError('');
    if (newPassword !== confirmPassword) return setError('New passwords do not match.');
    setBusy(true);
    try { await changePassword(currentPassword, newPassword, confirmPassword); navigate(homeForRole(admin.role), { replace: true }); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  return <main className="password-gate"><section className="phase2-panel password-gate-card">
    <Brand /><h1>Change your temporary password</h1>
    <p>Set a new password before opening your dashboard. Use at least 12 characters with upper- and lowercase letters, a number and a symbol.</p>
    {error && <p role="alert" className="phase2-error">{error}</p>}
    <form className="phase2-form" onSubmit={submit}>
      <label>Temporary password<input type="password" autoComplete="current-password" required value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /></label>
      <label>New password<input type="password" autoComplete="new-password" required minLength={12} value={newPassword} onChange={event => setNewPassword(event.target.value)} /></label>
      <label>Confirm new password<input type="password" autoComplete="new-password" required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></label>
      <div className="phase2-actions phase2-full"><Button type="submit" disabled={busy}>{busy ? 'Updating…' : 'Change password'}</Button>
        <Button type="button" variant="secondary" onClick={logout}>Sign out</Button></div>
    </form>
  </section></main>;
}
