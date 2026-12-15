import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import { timetables } from '../../services/phase2Service';
import { departments } from '../../services/phase2Service';
import { useAuth } from '../../context/AuthContext';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import '../../components/management/management.css';
import '../Administration/phase2.css';
export default function Timetables() {
  const { admin } = useAuth();
  const readonly = admin?.role === 'super_admin';
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [departmentId, setDepartmentId] = useState('');
  const [academicSession, setAcademicSession] = useState('');
  const [semester, setSemester] = useState('');
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState(params.get('search') || '');
  const [level, setLevel] = useState(params.get('level') || '');
  const [status, setStatus] = useState(params.get('status') || '');
  const query = params.toString();
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    timetables.list(Object.fromEntries(new URLSearchParams(query)), controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, attempt]);
  useEffect(() => { if (readonly) departments.list().then(setDepartmentOptions).catch(() => {}); }, [readonly]);
  const apply = event => { event.preventDefault(); setParams({ ...(search ? { search } : {}), ...(level ? { level } : {}), ...(status && !readonly ? { status } : {}),
    ...(departmentId && readonly ? { departmentId } : {}), ...(academicSession ? { academicSession } : {}), ...(semester ? { semester } : {}), page: '1' }); };
  const go = page => { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next); };
  const quickStatus = params.get('status') || '';
  const chooseQuick = value => { setSearch(''); setLevel(''); setStatus(value); setParams({ ...(value ? { status: value } : {}), page: '1' }); };
  return <div className="phase2-page"><div className="phase2-heading page-heading"><div><h1>Examination timetables</h1><p>{readonly ? 'Published timetables across departments.' : 'Prepare, review and publish departmental examinations.'}</p></div>
    {!readonly && <Link className="button button--primary" to="/timetables/new"><Plus size={17} />New timetable</Link>}</div>
    {!readonly && <nav className="timetable-tabs" aria-label="Quick timetable filters">{[['', 'All Timetables'], ['draft', 'Draft Timetables'], ['published', 'Published Timetables']].map(([value, label]) =>
      <button key={label} type="button" className={quickStatus === value ? 'timetable-tab timetable-tab--active' : 'timetable-tab'}
        aria-current={quickStatus === value ? 'page' : undefined} onClick={() => chooseQuick(value)}>{label}{quickStatus === value && result && !loading ? ` (${result.pagination.total})` : ''}</button>)}</nav>}
    <form className="phase2-filter" onSubmit={apply}>
      <label>Search courses <input value={search} onChange={event => setSearch(event.target.value)} maxLength={100} placeholder="Code or course title" /></label>
      <label>Level <input value={level} onChange={event => setLevel(event.target.value)} pattern="[1-9][0-9]{1,3}" placeholder="100" /></label>
      {readonly && <label>Academic session <input value={academicSession} onChange={event => setAcademicSession(event.target.value)} pattern="[0-9]{4}/[0-9]{4}" placeholder="2026/2027" /></label>}
      {!readonly && <label>Status <select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="unpublished">Unpublished</option></select></label>}
      {readonly && <label>Department <select value={departmentId} onChange={event => setDepartmentId(event.target.value)}><option value="">All departments</option>{departmentOptions.map(item => <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select></label>}
      <label>Semester <select value={semester} onChange={event => setSemester(event.target.value)}><option value="">All semesters</option><option value="first">First</option><option value="second">Second</option></select></label>
      <Button type="submit">Search</Button><Button type="button" variant="secondary" onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Refresh</Button></form>
    {loading ? <Loading label="Loading timetables…" /> : error ? <section className="error-card" role="alert"><h2>Unable to load timetables.</h2><p>{error}</p>
      <Button onClick={() => setAttempt(value => value + 1)}>Retry</Button></section> : result && <section className="phase2-panel">
      <h2>Timetable records</h2>
      {!result.data.length ? <p className="phase2-muted">No timetables match this filter.</p> :
        <div className="table-scroll" role="region" tabIndex={0} aria-label="Timetables table"><table><thead><tr>{readonly && <th>Department</th>}<th>Level</th><th>Session</th><th>Semester</th><th>Entries</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {result.data.map(item => <tr key={item._id}>{readonly && <td>{departmentOptions.find(dept => dept._id === item.departmentId)?.name || '—'}</td>}<td>{item.level}</td><td>{item.academicSession}</td><td>{item.semester}</td><td>{item.entries.length}</td><td>{item.status}</td>
            <td><Link className="view-link" to={'/timetables/' + item._id}>{item.status === 'draft' ? 'Open Draft' : 'Open'}</Link></td></tr>)}
        </tbody></table></div>}
      <div className="pagination"><p>{result.pagination.total} timetables</p><nav aria-label="Pagination">
        <Button variant="secondary" disabled={result.pagination.page <= 1} onClick={() => go(result.pagination.page - 1)}>Previous</Button>
        <span>Page {result.pagination.page} of {result.pagination.pages || 1}</span>
        <Button variant="secondary" disabled={result.pagination.page >= result.pagination.pages} onClick={() => go(result.pagination.page + 1)}>Next</Button></nav></div>
    </section>}
  </div>;
}
