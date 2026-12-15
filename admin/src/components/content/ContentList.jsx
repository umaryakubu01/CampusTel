import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Search, Plus, RefreshCw } from 'lucide-react';
import Button from '../common/Button';
import Loading from '../common/Loading';
import EmptyState from '../common/EmptyState';
import StatusBadge from '../common/StatusBadge';
import DateCell from '../common/DateCell';
import ConfirmDelete from './ConfirmDelete';
import { useAuth } from '../../context/AuthContext';
import { label } from './resources';
import '../management/management.css';
import './content.css';

export function Deadline({ value }) {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return <span>Not set</span>;
  const expired = date.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10);
  return <span className="deadline-cell">{date.toLocaleDateString('en-GB', { timeZone: 'UTC' })}
    {expired && <span className="expired-label">Expired</span>}</span>;
}

export default function ContentList({ resource }) {
  const { admin } = useAuth();
  const announcement = resource.path === '/announcements';
  const readOnly = !announcement && admin?.role !== 'super_admin';
  const [view, setView] = useState('published');
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [success, setSuccess] = useState('');
  const owns = record => announcement && record.scope === ({ super_admin: 'general', department_admin: 'department', security_admin: 'security', medical_admin: 'medical', support_admin: 'support' }[admin?.role])
    && (admin?.role !== 'department_admin' || record.departmentId === admin.departmentId);
  const busy = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    const values = new URLSearchParams(query);
    setSearch(values.get('search') || ''); setCategory(values.get(resource.category) || ''); setStatus(values.get('isActive') || '');
    const controller = new AbortController();
    setLoading(true); setError('');
    resource.list({ page: '1', limit: '10', ...Object.fromEntries(values), ...(announcement ? { view } : {}) }, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, attempt, resource, announcement, view]);
  const apply = event => {
    event.preventDefault();
    const next = { page: '1' };
    if (search.trim()) next.search = search.trim();
    if (category) next[resource.category] = category;
    if (status) next.isActive = status;
    setParams(next);
  };
  const changePage = page => { const next = new URLSearchParams(params); next.set('page', page); setParams(next); };
  const remove = async () => {
    if (busy.current) return;
    busy.current = true; setSaving(true); setDeleteError('');
    try {
      await resource.remove(deleting._id);
      if (!active.current) return;
      setDeleting(null); setSuccess(`${resource.singular} deleted successfully.`);
      if (result.data.length === 1 && result.pagination.page > 1) changePage(result.pagination.page - 1);
      else setAttempt(value => value + 1);
    } catch (failure) { if (active.current) setDeleteError(failure.message); }
    finally { busy.current = false; if (active.current) setSaving(false); }
  };
  const page = result?.pagination;
  const publish = async (record, next) => {
    setError(''); setSuccess('');
    try { await resource.publication(record._id, next); setSuccess(next === 'published' ? 'Announcement published.' : 'Announcement unpublished.'); setAttempt(value => value + 1); }
    catch (failure) { setError(failure.message); }
  };
  const from = location.pathname + location.search;
  return <div className="management-page">
    <div className="content-heading"><div className="page-heading"><h1>{resource.title}</h1><p>{announcement ? 'Read published announcements and manage announcements in your scope.' : readOnly ? 'Centrally published campus content.' : 'Manage the content students access through CampusTel.'}</p></div>
      {!readOnly && <Link className="button button--primary" to={resource.path + '/new'} state={{ from }}><Plus size={17} />Create {resource.singular}</Link>}
    </div>
    {announcement && <nav className="timetable-tabs" aria-label="Announcement views"><button type="button" className={view === 'published' ? 'timetable-tab timetable-tab--active' : 'timetable-tab'} onClick={() => setView('published')}>Published Announcements</button>
      <button type="button" className={view === 'mine' ? 'timetable-tab timetable-tab--active' : 'timetable-tab'} onClick={() => setView('mine')}>Manage My Announcements</button></nav>}
    {success && <p role="status" className="save-success">{success}</p>}
    <form className="filter-bar" onSubmit={apply}>
      <div className="filter-search"><label htmlFor="content-search">Search</label><div className="input-wrap"><Search size={17} aria-hidden="true" />
        <input id="content-search" type="search" placeholder="Search title or content" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} /></div></div>
      <div className="filter-field"><label htmlFor="content-category">{label(resource.category)}</label><select id="content-category" value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">All {resource.category === 'type' ? 'Types' : 'Categories'}</option>{resource.categories.map(value => <option key={value} value={value}>{label(value)}</option>)}</select></div>
      {!readOnly && <div className="filter-field"><label htmlFor="content-status">Status</label><select id="content-status" value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">All Statuses</option><option value="true">Active</option><option value="false">Inactive</option></select></div>}
      <Button type="submit">Search</Button>
    </form>
    {loading ? <Loading label="Loading content…" /> : error ? <section className="error-card" role="alert"><h2>Unable to load content.</h2><p>{error}</p>
      <Button onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Retry</Button></section> : result &&
      <section className="table-panel management-table" aria-label={resource.title}>
        {!result.data.length ? <EmptyState title="No content found." description={readOnly ? 'No published announcements match your search.' : 'Try another search or create content for students.'} /> :
          <div className="table-scroll" role="region" tabIndex={0} aria-label={resource.title + ' table'}><table><thead><tr>
            <th scope="col">Title</th><th scope="col">{label(resource.category)}</th>{resource.body === 'description' && <th scope="col">Deadline</th>}
            <th scope="col">Status</th><th scope="col">{resource.body === 'content' ? 'Updated' : 'Created'} Date</th><th scope="col">{readOnly ? 'Announcement' : 'Actions'}</th>
          </tr></thead><tbody>{result.data.map(record => <tr key={record._id}>
            <td className="content-title-cell">{record.title}</td><td>{label(record[resource.category])}</td>
            {resource.body === 'description' && <td><Deadline value={record.deadline} /></td>}
            <td>{announcement ? record.publicationStatus || 'Legacy' : <StatusBadge status={record.isActive ? 'active' : 'inactive'} />}</td><td><DateCell value={record[resource.body === 'content' ? 'updatedAt' : 'createdAt']} /></td>
            <td>{readOnly || announcement && (view === 'published' || !owns(record)) ? record[resource.body] : <div className="content-actions"><Link className="view-link" aria-label={'Edit ' + record.title} to={resource.path + '/' + record._id + '/edit'} state={{ from }}>View/Edit</Link>
              {announcement ? <button type="button" className="view-link" onClick={() => publish(record, record.publicationStatus === 'published' ? 'unpublished' : 'published')}>{record.publicationStatus === 'published' ? 'Unpublish' : 'Publish'}</button> :
              <button type="button" className="delete-link" aria-label={'Delete ' + record.title} onClick={() => { setDeleting(record); setDeleteError(''); setSuccess(''); }}>Delete</button>}</div>}</td>
          </tr>)}</tbody></table></div>}
        <div className="pagination"><p>{page.total} results</p><nav aria-label="Pagination">
          <Button variant="secondary" disabled={page.page <= 1} onClick={() => changePage(page.page - 1)}>Previous</Button>
          <span>Page {page.pages ? page.page : 1} of {page.pages || 1}</span><Button variant="secondary" disabled={page.page >= page.pages} onClick={() => changePage(page.page + 1)}>Next</Button>
        </nav></div>
      </section>}
    {deleting && <ConfirmDelete resource={resource} record={deleting} saving={saving} error={deleteError} onCancel={() => setDeleting(null)} onDelete={remove} />}
  </div>;
}
