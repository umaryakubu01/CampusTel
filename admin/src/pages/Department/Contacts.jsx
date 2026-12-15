import { useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { contacts, departments } from '../../services/phase2Service';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import '../Administration/phase2.css';
const kinds = ['Head of Department', 'Examination Officer', 'Level Adviser', 'Department Office'];
const blank = () => ({ departmentId: '', contactType: 'Head of Department', name: '', level: '', officialPhone: '', officeLocation: '', officeHours: '', isActive: true });
export default function Contacts() {
  const { admin } = useAuth();
  const [result, setResult] = useState(null); const [departmentOptions, setDepartmentOptions] = useState([]);
  const [page, setPage] = useState(1); const [search, setSearch] = useState(''); const [status, setStatus] = useState('');
  const [filterType, setFilterType] = useState(''); const [filters, setFilters] = useState({});
  const [departmentFilter, setDepartmentFilter] = useState(''); const [activeFilter, setActiveFilter] = useState('');
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const [attempt, setAttempt] = useState(0); const [form, setForm] = useState(null); const [selected, setSelected] = useState(null);
  const [directoryDetail, setDirectoryDetail] = useState(null);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    Promise.all([contacts.list({ page, limit: 10, ...filters }, controller.signal),
      admin?.role === 'super_admin' ? departments.list(controller.signal) : Promise.resolve([])])
      .then(([list, options]) => { if (!controller.signal.aborted) { setResult(list); setDepartmentOptions(options); } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, filters, attempt, admin?.role]);
  const reload = () => setAttempt(value => value + 1);
  const change = (field, value) => setForm(current => ({ ...current, [field]: value,
    ...(field === 'contactType' && value !== 'Level Adviser' ? { level: '' } : {}) }));
  const edit = record => { setSelected(record); setForm({ departmentId: record.departmentId, contactType: record.contactType,
    name: record.name, level: record.level || '', officialPhone: record.officialPhone,
    officeLocation: record.officeLocation, officeHours: record.officeHours || '', isActive: record.isActive }); setError(''); setSuccess(''); };
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess('');
    try {
      const payload = { ...form }; if (payload.contactType !== 'Level Adviser') delete payload.level;
      else if (!payload.level) throw new Error('Academic level is required for Level Advisers.');
      if (selected) { delete payload.departmentId; await contacts.update(selected._id, payload); }
      else await contacts.create(payload);
      setSuccess(selected ? 'Contact updated.' : 'Contact created as a draft.'); setForm(null); setSelected(null); reload();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const setPublication = async (record, next) => {
    setBusy(true); setError(''); setSuccess('');
    try { await contacts.publication(record._id, next); setSuccess(next === 'approved' ? 'Contact approved for future public lookup.' : 'Contact unpublished.'); reload(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const remove = async record => {
    if (!window.confirm(`Delete ${record.name}'s contact record?`)) return;
    setBusy(true); setError('');
    try { await contacts.remove(record._id); setSuccess('Contact deleted.'); reload(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  return <div className="phase2-page"><div className="phase2-heading page-heading"><div><h1>Department contacts</h1>
    <p>{admin?.role === 'super_admin' ? 'Read-only directory of departmental contacts.' : 'Maintain official contacts and control when they are approved.'}</p></div>
    {admin?.role === 'department_admin' && <Button onClick={() => { setSelected(null); setForm(blank()); setError(''); setSuccess(''); }}><Plus size={16} />Add contact</Button>}</div>
    <form className="phase2-filter" onSubmit={event => { event.preventDefault(); setPage(1); setFilters({ ...(search && { search }), ...(status && { status }), ...(filterType && { contactType: filterType }), ...(departmentFilter && { departmentId: departmentFilter }), ...(activeFilter && { isActive: activeFilter }) }); }}>
      <label>Search <input value={search} maxLength={100} onChange={event => setSearch(event.target.value)} placeholder="Name or office" /></label>
      <label>Contact type <select value={filterType} onChange={event => setFilterType(event.target.value)}><option value="">All types</option>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
      <label>Status <select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="approved">Approved</option><option value="unpublished">Unpublished</option></select></label>
      {admin?.role === 'super_admin' && <label>Department <select value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)}><option value="">All departments</option>{departmentOptions.map(item => <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select></label>}
      <label>Active <select value={activeFilter} onChange={event => setActiveFilter(event.target.value)}><option value="">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label>
      <Button type="submit">Search</Button><Button type="button" variant="secondary" onClick={reload}><RefreshCw size={15} />Refresh</Button></form>
    {success && <p role="status" className="phase2-success">{success}</p>}
    {error && <p role="alert" className="phase2-error">{error}</p>}
    {admin?.role === 'super_admin' && directoryDetail && <section className="phase2-panel" aria-label="Department contact details">
      <div className="phase2-heading"><h2>{directoryDetail.name}</h2><Button variant="secondary" onClick={() => setDirectoryDetail(null)}>Close details</Button></div>
      <p><strong>Department:</strong> {departmentOptions.find(item => item._id === directoryDetail.departmentId)?.name || 'Unknown department'}</p>
      <p><strong>Office:</strong> {directoryDetail.contactType}{directoryDetail.level ? ` · ${directoryDetail.level}` : ''}</p>
      <p><strong>Official phone:</strong> {directoryDetail.officialPhone}</p><p><strong>Location:</strong> {directoryDetail.officeLocation}</p>
      <p><strong>Hours:</strong> {directoryDetail.officeHours || 'Not provided'}</p>
      <p><strong>Status:</strong> {directoryDetail.status} · {directoryDetail.isActive ? 'Active' : 'Inactive'}</p>
    </section>}
    {form && <section className="phase2-panel"><h2>{selected ? 'Edit contact' : 'New contact'}</h2>
      <form className="phase2-form" onSubmit={save}>
        {admin?.role === 'super_admin' && !selected && <label>Department <select required value={form.departmentId} onChange={event => change('departmentId', event.target.value)}>
          <option value="">Choose department</option>{departmentOptions.filter(item => item.isActive).map(item => <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select></label>}
        <label>Contact type <select value={form.contactType} onChange={event => change('contactType', event.target.value)}>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
        <label>Name <input required maxLength={150} value={form.name} onChange={event => change('name', event.target.value)} /></label>
        {form.contactType === 'Level Adviser' && <label>Academic level <input required pattern="[1-9][0-9]{1,3}" placeholder="100" value={form.level} onChange={event => change('level', event.target.value)} /></label>}
        <label>Official phone <input required type="tel" placeholder="+2348012345678" pattern="\+[1-9][0-9]{7,14}" value={form.officialPhone} onChange={event => change('officialPhone', event.target.value)} /></label>
        <label>Office location <input required maxLength={200} value={form.officeLocation} onChange={event => change('officeLocation', event.target.value)} /></label>
        <label>Office hours <input maxLength={200} value={form.officeHours} onChange={event => change('officeHours', event.target.value)} /></label>
        <label className="phase2-check"><input type="checkbox" checked={form.isActive} onChange={event => change('isActive', event.target.checked)} />Active</label>
        <div className="phase2-actions phase2-full"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save contact'}</Button>
          <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button></div>
      </form>
      <p className="phase2-muted">Only approved and active contacts are eligible for future student lookup.</p>
    </section>}
    {loading ? <Loading label="Loading contacts…" /> : result && <section className="phase2-panel"><h2>Contact records</h2>
      {!result.data.length ? <p className="phase2-muted">No contacts match this filter.</p> :
        <div className="table-scroll" role="region" tabIndex={0} aria-label="Contacts table"><table><thead><tr><th>Name</th><th>Department</th><th>Type / level</th><th>Phone / location</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {result.data.map(record => <tr key={record._id}><td>{record.name}</td><td>{departmentOptions.find(item => item._id === record.departmentId)?.name || (admin?.role === 'department_admin' ? 'Assigned department' : 'Unknown department')}</td><td>{record.contactType}{record.level ? ` · ${record.level}` : ''}</td>
            <td>{record.officialPhone}<br />{record.officeLocation}</td><td>{record.status} · {record.isActive ? 'Active' : 'Inactive'}</td>
            <td>{admin?.role === 'super_admin' ? <button type="button" className="view-link" onClick={() => setDirectoryDetail(record)}>View details</button> : <div className="phase2-actions"><button type="button" className="view-link" onClick={() => edit(record)}>Edit</button>
              <button type="button" className="view-link" disabled={busy} onClick={() => setPublication(record, record.status === 'approved' ? 'unpublished' : 'approved')}>{record.status === 'approved' ? 'Unpublish' : 'Approve'}</button>
              <button type="button" className="delete-link" disabled={busy} onClick={() => remove(record)}>Delete</button></div>}</td></tr>)}
        </tbody></table></div>}
      <div className="pagination"><p>{result.pagination.total} contacts</p><nav aria-label="Pagination">
        <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {result.pagination.pages || 1}</span>
        <Button variant="secondary" disabled={page >= result.pagination.pages} onClick={() => setPage(page + 1)}>Next</Button></nav></div>
    </section>}
  </div>;
}
