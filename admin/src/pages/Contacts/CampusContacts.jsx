import { useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { securityContacts, medicalContacts, supportContacts } from '../../services/phase2Service';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import '../Administration/phase2.css';

const categories = {
  security: ['Campus Security', 'Other Emergency Contacts'],
  medical: ['Medical Emergency', 'School Clinic', 'Accident Response'],
  support: ['Student Affairs', 'Registration Support', 'School Portal Support', 'Payment Support', 'Hostel Support', 'General Student Support'],
};
const blank = domain => ({ category: categories[domain][0], name: '', officialPhone: '', location: '', hours: '', description: '', isActive: true });
export default function CampusContacts({ domain }) {
  const service = domain === 'security' ? securityContacts : domain === 'medical' ? medicalContacts : supportContacts;
  const title = domain === 'security' ? 'Security Contacts' : domain === 'medical' ? 'Medical Contacts' : 'Support Contacts';
  const [result, setResult] = useState(null); const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const [search, setSearch] = useState(''); const [category, setCategory] = useState(''); const [status, setStatus] = useState('');
  const [filters, setFilters] = useState({}); const [page, setPage] = useState(1); const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState(null); const [selected, setSelected] = useState(null);
  const reload = () => setAttempt(value => value + 1);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    service.list({ page, limit: 10, ...filters }, controller.signal)
      .then(value => { if (!controller.signal.aborted) setResult(value); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [domain, page, filters, attempt]);
  const change = (field, value) => setForm(current => ({ ...current, [field]: value }));
  const edit = record => { setSelected(record); setForm(Object.fromEntries(Object.keys(blank(domain)).map(key => [key, record[key] ?? '']))); setError(''); setSuccess(''); };
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess('');
    try { if (selected) await service.update(selected._id, form); else await service.create(form);
      setSuccess(selected ? 'Contact updated.' : 'Contact created as a draft.'); setForm(null); setSelected(null); reload(); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const publish = async (record, next) => {
    setBusy(true); setError(''); setSuccess('');
    try { await service.publication(record._id, next); setSuccess(next === 'published' ? 'Contact published.' : 'Contact unpublished.'); reload(); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const toggleActive = async record => {
    setBusy(true); setError(''); setSuccess('');
    try { await service.update(record._id, { isActive: !record.isActive }); setSuccess(record.isActive ? 'Contact deactivated.' : 'Contact activated.'); reload(); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  return <div className="phase2-page"><div className="phase2-heading page-heading"><div><h1>{title}</h1>
    <p>Manage official contact details and publication for student USSD lookup.</p></div>
    <Button onClick={() => { setSelected(null); setForm(blank(domain)); setError(''); setSuccess(''); }}><Plus size={16} />Add contact</Button></div>
    <form className="phase2-filter" onSubmit={event => { event.preventDefault(); setPage(1); setFilters({ ...(search && { search }), ...(category && { category }), ...(status && { status }) }); }}>
      <label>Search<input value={search} onChange={event => setSearch(event.target.value)} maxLength={100} placeholder="Name or location" /></label>
      <label>Category<select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories[domain].map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Status<select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="unpublished">Unpublished</option></select></label>
      <Button type="submit">Search</Button><Button type="button" variant="secondary" onClick={reload}><RefreshCw size={16} />Refresh</Button>
    </form>
    {success && <p role="status" className="phase2-success">{success}</p>}
    {error && <p role="alert" className="phase2-error">{error}</p>}
    {form && <section className="phase2-panel"><h2>{selected ? 'Edit contact' : 'New contact'}</h2>
      <form className="phase2-form" onSubmit={save}>
        <label>Category<select value={form.category} onChange={event => change('category', event.target.value)}>{categories[domain].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Contact name<input required maxLength={150} value={form.name} onChange={event => change('name', event.target.value)} /></label>
        <label>Official phone<input required type="tel" pattern="\+[1-9][0-9]{7,14}" placeholder="+2348012345678" value={form.officialPhone} onChange={event => change('officialPhone', event.target.value)} /></label>
        <label>Office or location<input required maxLength={200} value={form.location} onChange={event => change('location', event.target.value)} /></label>
        <label>Hours<input maxLength={200} value={form.hours} onChange={event => change('hours', event.target.value)} /></label>
        <label>Description<textarea maxLength={500} value={form.description} onChange={event => change('description', event.target.value)} /></label>
        <label className="phase2-check"><input type="checkbox" checked={form.isActive} onChange={event => change('isActive', event.target.checked)} />Active</label>
        <div className="phase2-actions phase2-full"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save contact'}</Button>
          <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button></div>
      </form><p className="phase2-muted">Only active, published contacts appear in student USSD menus.</p></section>}
    {loading ? <Loading label={`Loading ${title.toLowerCase()}…`} /> : result && <section className="phase2-panel"><h2>Contact records</h2>
      {!result.data.length ? <p className="phase2-muted">No contacts match this filter.</p> : <div className="table-scroll" role="region" tabIndex={0} aria-label={`${title} table`}>
        <table><thead><tr><th>Name</th><th>Category</th><th>Phone / location</th><th>Status</th><th>Actions</th></tr></thead><tbody>{result.data.map(record =>
          <tr key={record._id}><td>{record.name}</td><td>{record.category}</td><td>{record.officialPhone}<br />{record.location}</td>
            <td>{record.status} · {record.isActive ? 'Active' : 'Inactive'}</td><td><div className="phase2-actions">
              <button type="button" className="view-link" onClick={() => edit(record)}>Edit</button>
              <button type="button" className="view-link" disabled={busy} onClick={() => publish(record, record.status === 'published' ? 'unpublished' : 'published')}>{record.status === 'published' ? 'Unpublish' : 'Publish'}</button>
              <button type="button" className="view-link" disabled={busy} onClick={() => toggleActive(record)}>{record.isActive ? 'Deactivate' : 'Activate'}</button>
            </div></td></tr>)}</tbody></table></div>}
      <div className="pagination"><p>{result.pagination.total} contacts</p><nav aria-label="Pagination">
        <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {result.pagination.pages || 1}</span>
        <Button variant="secondary" disabled={page >= result.pagination.pages} onClick={() => setPage(page + 1)}>Next</Button></nav></div>
    </section>}
  </div>;
}
