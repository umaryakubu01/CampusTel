import { useEffect, useMemo, useState } from 'react';
import { Building2, UsersRound, Plus, RefreshCw } from 'lucide-react';
import { departments, administrators } from '../../services/phase2Service';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import './phase2.css';

const roleLabels = { super_admin: 'Super Admin', department_admin: 'Department Admin', security_admin: 'Campus Security', medical_admin: 'Medical Admin', support_admin: 'Student Support', admin: 'Legacy account' };
const initialDepartment = { name: '', code: '', faculty: '', description: '', isActive: true };
const initialAdmin = { name: '', email: '', password: '', role: 'department_admin', departmentId: '', isActive: true };
export default function ManagementPage({ type }) {
  const isAdmin = type === 'administrators';
  const service = isAdmin ? administrators : departments;
  const [records, setRecords] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [roleFilter, setRoleFilter] = useState(new URLSearchParams(window.location.search).get('role') || 'all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(null);
  const reload = () => setAttempt(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    Promise.all([service.list(controller.signal), ...(isAdmin ? [departments.list(controller.signal)] : [])])
      .then(([data, options]) => { if (!controller.signal.aborted) { setRecords(data); if (options) setDepartmentOptions(options); } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [type, attempt]);
  const shown = useMemo(() => records.filter(record => {
    const text = isAdmin ? `${record.name} ${record.email} ${roleLabels[record.role] || record.role}`
      : `${record.name} ${record.code} ${record.faculty || ''}`;
    return text.toLowerCase().includes(search.trim().toLowerCase())
      && (status === 'all' || status === 'archived' ? status === 'all' || Boolean(record.archivedAt) : !record.archivedAt && record.isActive === (status === 'active'))
      && (!isAdmin || roleFilter === 'all' || record.role === roleFilter)
      && (!isAdmin || departmentFilter === 'all' || record.departmentId === departmentFilter);
  }), [records, search, status, roleFilter, departmentFilter, isAdmin]);
  const edit = record => {
    setSelected(record);
    setSuccess(''); setError('');
    setForm(isAdmin ? { name: record.name, role: record.role, departmentId: record.departmentId || '', isActive: record.isActive }
      : { name: record.name, code: record.code, faculty: record.faculty || '', description: record.description || '', isActive: record.isActive });
  };
  const create = () => { setSelected(null); setError(''); setSuccess(''); setForm({ ...(isAdmin ? initialAdmin : initialDepartment) }); };
  const change = (field, value) => setForm(current => ({ ...current, [field]: value,
    ...(field === 'role' && value !== 'department_admin' ? { departmentId: '' } : {}) }));
  const submit = async event => {
    event.preventDefault();
    setError(''); setSuccess('');
    if (!isAdmin && !/^[A-Za-z][A-Za-z0-9-]{1,19}$/.test(form.code.trim())) return setError('Department code must be 2–20 letters, digits or hyphens, starting with a letter.');
    if (isAdmin && form.role === 'department_admin' && !form.departmentId) return setError('Choose an active department for this administrator.');
    setBusy(true);
    try {
      const payload = isAdmin
        ? { name: form.name, role: form.role, isActive: form.isActive,
          ...(form.role === 'department_admin' ? { departmentId: form.departmentId } : {}),
          ...(!selected ? { email: form.email, password: form.password } : {}) }
        : form;
      await (selected ? service.update(selected._id, payload) : service.create(payload));
      setSuccess(selected ? `${isAdmin ? 'Administrator' : 'Department'} updated.` : `${isAdmin ? 'Administrator' : 'Department'} created.`);
      setForm(null); setSelected(null); reload();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const title = isAdmin ? 'Administrators' : 'Departments';
  const archive = async record => {
    if (!window.confirm(`Archive ${record.name}? This immediately blocks login and preserves their records.`)) return;
    setBusy(true); setError(''); setSuccess('');
    try { await service.archive(record._id); setSuccess('Administrator archived.'); reload(); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const Icon = isAdmin ? UsersRound : Building2;
  return <div className="phase2-page">
    <div className="phase2-heading page-heading"><div><h1>{title}</h1><p>{isAdmin ? 'Assign roles and manage administrator access.' : 'Manage institutional departments and their availability.'}</p></div>
      <Button onClick={create}><Plus size={17} />{isAdmin ? 'Add administrator' : 'Add department'}</Button></div>
    {success && <p role="status" className="phase2-success">{success}</p>}
    <div className="phase2-filter"><label>Search <input value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}`} /></label>
      <label>Status <select value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>{isAdmin && <option value="archived">Archived</option>}</select></label>
      {isAdmin && <><label>Role <select value={roleFilter} onChange={event => setRoleFilter(event.target.value)}><option value="all">All roles</option>{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Department <select value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)}><option value="all">All departments</option>{departmentOptions.map(item => <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select></label></>}
      <Button variant="secondary" onClick={reload}><RefreshCw size={15} />Refresh</Button></div>
    {error && <p role="alert" className="phase2-error">{error}</p>}
    {form && <section className="phase2-panel" aria-label={selected ? `Edit ${isAdmin ? 'administrator' : 'department'}` : `New ${isAdmin ? 'administrator' : 'department'}`}>
      <h2>{selected ? `Edit ${isAdmin ? 'administrator' : 'department'}` : `New ${isAdmin ? 'administrator' : 'department'}`}</h2>
      <form className="phase2-form" onSubmit={submit}>
        <label>Name <input required maxLength={isAdmin ? 100 : 150} value={form.name} onChange={event => change('name', event.target.value)} /></label>
        {isAdmin ? <>
          {!selected && <><label>Email <input required type="email" maxLength={254} autoComplete="off" value={form.email} onChange={event => change('email', event.target.value)} /></label>
            <label>Initial password <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" value={form.password} onChange={event => change('password', event.target.value)} /></label></>}
          <label>Role <select value={form.role} onChange={event => change('role', event.target.value)}>
            {Object.entries(roleLabels).filter(([value]) =>
              (value !== 'admin' || selected?.role === 'admin') && (value !== 'super_admin' || selected?.role === 'super_admin')).map(([value, label]) =>
              <option key={value} value={value} disabled={value === 'admin'}>{label}</option>)}</select></label>
          {form.role === 'department_admin' && <label>Department <select required value={form.departmentId} onChange={event => change('departmentId', event.target.value)}>
            <option value="">Choose an active department</option>{departmentOptions.filter(item => item.isActive).map(item =>
              <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select></label>}
        </> : <><label>Code <input required maxLength={20} value={form.code} onChange={event => change('code', event.target.value.toUpperCase())} /></label>
          <label>Faculty <input maxLength={150} value={form.faculty} onChange={event => change('faculty', event.target.value)} /></label>
          <label className="phase2-full">Description <textarea maxLength={1000} value={form.description} onChange={event => change('description', event.target.value)} /></label></>}
        <label className="phase2-check"><input type="checkbox" checked={form.isActive} onChange={event => change('isActive', event.target.checked)} />Active</label>
        <div className="phase2-actions phase2-full"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          <Button type="button" variant="secondary" onClick={() => { setForm(null); setError(''); }}>Cancel</Button></div>
      </form>
      {isAdmin && <p className="phase2-muted">There is one designated Super Admin. New administrator accounts must change their temporary password on first login.</p>}
    </section>}
    {loading ? <Loading label={`Loading ${title.toLowerCase()}…`} /> :
      <section className="phase2-panel"><h2><Icon size={19} aria-hidden="true" /> {shown.length} {title.toLowerCase()}</h2>
        {!shown.length ? <p className="phase2-muted">No {title.toLowerCase()} match this filter.</p> :
          <div className="table-scroll" role="region" tabIndex={0} aria-label={`${title} table`}><table><thead><tr>
            <th scope="col">Name</th><th scope="col">{isAdmin ? 'Role' : 'Code'}</th>
            <th scope="col">{isAdmin ? 'Department / email' : 'Faculty'}</th><th scope="col">Status</th><th scope="col">Action</th>
          </tr></thead><tbody>{shown.map(record => <tr key={record._id}>
            <td>{record.name}</td><td>{isAdmin ? roleLabels[record.role] || record.role : record.code}</td>
            <td>{isAdmin ? <>{departmentOptions.find(item => item._id === record.departmentId)?.name || (record.departmentId ? 'Inactive department' : '—')}<br />{record.email}</> : record.faculty || '—'}</td>
            <td>{record.archivedAt ? 'Archived' : record.isActive ? 'Active' : 'Inactive'}</td><td><button className="view-link" type="button" onClick={() => edit(record)} disabled={Boolean(record.archivedAt)}>Edit</button>
              {isAdmin && record.role !== 'super_admin' && !record.archivedAt && <button className="delete-link" type="button" disabled={busy} onClick={() => archive(record)}>Archive</button>}</td>
          </tr>)}</tbody></table></div>}
      </section>}
  </div>;
}
