import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Button from '../common/Button';
import Loading from '../common/Loading';
import { label } from './resources';
import { useAuth } from '../../context/AuthContext';
import '../management/management.css';
import './content.css';

export default function ContentForm({ resource }) {
  const { id } = useParams();
  return <Form key={resource.path + (id || '/new')} resource={resource} id={id} />;
}
function Form({ resource, id }) {
  const { admin } = useAuth();
  const announcement = resource.path === '/announcements';
  const allowedCategories = announcement ? {
    super_admin: ['academic', 'exam', 'registration', 'event', 'general'], department_admin: ['department'],
    security_admin: ['security'], medical_admin: ['medical'], support_admin: ['support'],
  }[admin?.role] || [] : resource.categories;
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from;
  const back = typeof from === 'string' && (from === resource.path || from.startsWith(resource.path + '?')) ? from : resource.path;
  const [values, setValues] = useState({ title: '', [resource.category]: '', [resource.body]: '', isActive: true, ...(resource.body === 'description' ? { deadline: '' } : {}) });
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(location.state?.created ? `${resource.singular} created successfully.` : '');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const fieldsFrom = record => ({ title: record.title, [resource.category]: record[resource.category], [resource.body]: record[resource.body], isActive: record.isActive,
    ...(resource.body === 'description' ? { deadline: record.deadline?.slice(0, 10) || '' } : {}) });
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setLoading(true); setLoadError(null);
    resource.get(id, controller.signal).then(result => { if (!controller.signal.aborted) setValues(fieldsFrom(result.data)); })
      .catch(failure => { if (!controller.signal.aborted) setLoadError(failure); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, resource, attempt]);
  const change = (field, value) => { setValues(previous => ({ ...previous, [field]: value })); setSuccess(''); };
  const submit = async event => {
    event.preventDefault();
    if (busy.current) return;
    setError(''); setSuccess('');
    if (!values.title.trim() || !values[resource.body].trim() || !allowedCategories.includes(values[resource.category])
      || values.title.trim().length > 100 || values[resource.body].trim().length > resource.maxLength
      || (resource.body === 'description' && !values.deadline)) {
      setError('Complete all required fields and check the text lengths.'); return;
    }
    busy.current = true; setSaving(true);
    try {
      const result = id ? await resource.update(id, values) : await resource.create(values);
      if (!active.current) return;
      if (!id) navigate(resource.path + '/' + result.data._id + '/edit', { replace: true, state: { from: back, created: true } });
      else { setValues(fieldsFrom(result.data)); setSuccess(`${resource.singular} updated successfully.`); }
    } catch (failure) { if (active.current) setError(failure.message); }
    finally { busy.current = false; if (active.current) setSaving(false); }
  };
  return <div className="management-page content-form-page">
    <Link className="back-link" to={back}><ArrowLeft size={16} />Back to {resource.title.toLowerCase()}</Link>
    <div className="page-heading"><h1>{id ? 'Edit' : 'Create'} {resource.singular}</h1><p>Keep campus content accurate and up to date.</p></div>
    {loading ? <Loading label="Loading content…" /> : loadError ? <section className="error-card" role="alert">
      <h2>{loadError.status === 404 ? `${resource.singular} not found.` : 'Unable to load content.'}</h2>
      <p>{loadError.message}</p>{loadError.status !== 404 && <Button onClick={() => setAttempt(value => value + 1)}>Retry</Button>}
    </section> : <section className="details-card">
      <form className="content-form" onSubmit={submit}>
        {success && <p role="status" className="save-success">{success}</p>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <fieldset disabled={saving}>
          <div className="content-field"><label htmlFor="title">Title</label><input id="title" required maxLength={100} value={values.title} onChange={event => change('title', event.target.value)} /></div>
          <div className="content-field"><label htmlFor="category">{label(resource.category)}</label><select id="category" required value={values[resource.category]} onChange={event => change(resource.category, event.target.value)}>
            <option value="">Select {resource.category}</option>{allowedCategories.map(value => <option key={value} value={value}>{label(value)}</option>)}
          </select></div>
          {resource.body === 'content' && <p className="form-help">Only one active item per category is allowed. Edit or deactivate the current item before activating a replacement.</p>}
          {resource.body === 'content' && ['important_contacts', 'security_contact', 'medical_contact', 'student_affairs', 'portal_help', 'payment_help', 'hostel_information'].includes(values.category) &&
            <p className="form-help">Student contact details now come from Security Contacts or Support Contacts. This legacy information category is not used by those USSD menus.</p>}
          <div className="content-field"><label htmlFor="body">{label(resource.body)}</label><textarea id="body" required rows={8} maxLength={resource.maxLength} value={values[resource.body]}
            onChange={event => change(resource.body, event.target.value)} aria-describedby="body-help" />
            <p className="form-help" id="body-help">{values[resource.body].length}/{resource.maxLength} characters. Students can request longer details by SMS where available.</p></div>
          {resource.body === 'description' && <div className="content-field"><label htmlFor="deadline">Deadline</label><input id="deadline" type="date" required value={values.deadline} onChange={event => change('deadline', event.target.value)} />
            <p className="form-help">A deadline is required. Expired opportunities stay stored; use Active to control student visibility.</p></div>}
          <div className="active-field"><label htmlFor="active"><input id="active" type="checkbox" checked={values.isActive} onChange={event => change('isActive', event.target.checked)} />Active</label>
            <p className="form-help">{announcement ? 'An announcement must also be published before students can see it.' : 'Active content is available to students through CampusTel. Inactive content remains stored and is hidden from USSD.'}</p></div>
          <div className="button-row"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : id ? 'Save Changes' : 'Create ' + resource.singular}</Button>
            <Button variant="secondary" disabled={saving} onClick={() => navigate(back)}>Cancel</Button></div>
        </fieldset>
      </form>
    </section>}
  </div>;
}
