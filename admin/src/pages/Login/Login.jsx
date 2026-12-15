import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Bell, UsersRound, SquareCheckBig, Mail, LockKeyhole, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { homeForRole } from '../../routes/permissions';
import Brand from '../../components/common/Brand';
import Button from '../../components/common/Button';
import './Login.css';

// Add campus-login.jpg to this folder; Vite includes it automatically on rebuild.
const campusImages = import.meta.glob('../../assets/images/campus-login.jpg', { eager: true, query: '?url', import: 'default' });
const campusImage = Object.values(campusImages)[0];
const features = [
  [Bell, 'Stay informed', 'Manage campus announcements'],
  [UsersRound, 'Support students', 'Handle support requests efficiently'],
  [SquareCheckBig, 'Improve campus life', 'Track incidents and opportunities'],
];

export default function Login() {
  const { admin, authenticated, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  if (authenticated) return <Navigate to={admin?.mustChangePassword ? '/change-password' : homeForRole(admin?.role)} replace />;
  const submit = async event => {
    event.preventDefault();
    if (submitting) return;
    const fields = {};
    if (!email.trim()) fields.email = 'Email address is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fields.email = 'Enter a valid email address.';
    if (!password) fields.password = 'Password is required.';
    setFieldErrors(fields);
    setError('');
    if (Object.keys(fields).length) return;
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      setPassword('');
    } catch (failure) {
      setError(failure.message);
    } finally { setSubmitting(false); }
  };
  return <main className="login-page">
    <section className="login-branding" aria-label="About CampusTel">
      {campusImage && <img className="campus-image" src={campusImage} alt="" />}
      <div className="campus-placeholder" aria-hidden="true"><div /><div /><div /><div /><div /></div>
      <div className="login-brand-heading"><Brand large /><h1>Admin Dashboard</h1>
        <p>Manage campus communications<br />and student support services</p>
      </div>
      <div className="login-features">{features.map(([Icon, title, text]) => <div className="login-feature" key={title}>
        <span><Icon size={21} aria-hidden="true" /></span><div><h2>{title}</h2><p>{text}</p></div>
      </div>)}</div>
      <div className="branding-footer">Your campus. One connection.</div>
    </section>
    <section className="login-form-panel" aria-labelledby="login-title">
      <div className="login-card">
        <h2 id="login-title">Welcome Back</h2>
        <p className="login-subtitle">Sign in to your CampusTel admin account</p>
        <form onSubmit={submit} noValidate>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="form-field"><label htmlFor="email">Email address</label>
            <div className={`input-wrap ${fieldErrors.email ? 'input-wrap--invalid' : ''}`}>
              <Mail size={18} aria-hidden="true" /><input id="email" type="email" autoComplete="username" inputMode="email"
                value={email} onChange={event => setEmail(event.target.value)} placeholder="Enter your email address"
                required disabled={submitting} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'email-error' : undefined} />
            </div>
            {fieldErrors.email && <p className="field-error" id="email-error" role="alert">{fieldErrors.email}</p>}
          </div>
          <div className="form-field"><label htmlFor="password">Password</label>
            <div className={`input-wrap ${fieldErrors.password ? 'input-wrap--invalid' : ''}`}>
              <LockKeyhole size={18} aria-hidden="true" /><input id="password" type={showPassword ? 'text' : 'password'}
                autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)}
                placeholder="Enter your password" required disabled={submitting} aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'password-error' : undefined} />
              <button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {fieldErrors.password && <p className="field-error" id="password-error" role="alert">{fieldErrors.password}</p>}
          </div>
          <Button type="submit" className="sign-in-button" disabled={submitting}>
            {submitting && <span className="spinner spinner--small" aria-hidden="true" />}
            {submitting ? 'Signing in…' : 'Sign In'}
          </Button>
        </form>
        <p className="login-note"><LockKeyhole size={13} aria-hidden="true" />Administrator access only</p>
      </div>
      <p className="login-footer">CampusTel · Campus communications & student support</p>
    </section>
  </main>;
}
