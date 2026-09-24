import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Search, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import Loading from '../common/Loading';
import EmptyState from '../common/EmptyState';
import StatusBadge from '../common/StatusBadge';
import DateCell from '../common/DateCell';
import Button from '../common/Button';
import './management.css';

export default function RecordList({ resource }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const query = params.toString();
  const [search, setSearch] = useState(params.get('search') || '');
  const [status, setStatus] = useState(params.get('status') || '');
  const [category, setCategory] = useState(params.get(resource.filterKey) || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const values = new URLSearchParams(query);
    setSearch(values.get('search') || '');
    setStatus(values.get('status') || '');
    setCategory(values.get(resource.filterKey) || '');
    const controller = new AbortController();
    setLoading(true);
    setError('');
    resource.list({ page: '1', limit: '10', ...Object.fromEntries(values) }, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, resource, attempt]);
  const apply = event => {
    event.preventDefault();
    const next = { page: '1' };
    if (search.trim()) next.search = search.trim();
    if (status) next.status = status;
    if (category) next[resource.filterKey] = category;
    setParams(next);
  };
  const changePage = page => {
    const next = new URLSearchParams(params);
    next.set('page', String(page));
    setParams(next);
  };
  const pagination = result?.pagination;
  return <div className="management-page">
    <div className="page-heading"><h1>{resource.title}</h1><p>{resource.subtitle}</p></div>
    <form className="filter-bar" onSubmit={apply}>
      <div className="filter-search"><label htmlFor="record-search">Search</label>
        <div className="input-wrap"><Search size={17} aria-hidden="true" />
          <input id="record-search" type="search" placeholder={resource.searchPlaceholder} value={search} maxLength={100}
            onChange={event => setSearch(event.target.value)} />
        </div>
      </div>
      <div className="filter-field"><label htmlFor="record-category">{resource.filterLabel}</label>
        <select id="record-category" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All {resource.filterKey === 'type' ? 'Types' : 'Topics'}</option>
          {resource.categories.map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
      <div className="filter-field"><label htmlFor="record-status">Status</label>
        <select id="record-status" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">All Statuses</option>
          {resource.statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <Button type="submit">Search</Button>
    </form>
    {loading ? <Loading label={`Loading ${resource.title.toLowerCase()}…`} /> : error ?
      <section className="error-card" role="alert"><h2>Unable to load {resource.title.toLowerCase()}.</h2><p>{error}</p>
        <Button onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Retry</Button></section> :
      result && <section className="table-panel management-table" aria-label={resource.title}>
        {result.data.length === 0 ? <EmptyState title={resource.emptyTitle} description="Try a different search or filter, or check back when new requests arrive." /> :
          <div className="table-scroll" role="region" tabIndex={0} aria-label={`${resource.title} table`}>
            <table><thead><tr>
              <th scope="col">{resource.referenceLabel}</th><th scope="col">{resource.categoryLabel}</th>
              {resource.path === '/incidents' && <th scope="col">Location</th>}
              <th scope="col">Phone Number</th><th scope="col">Status</th><th scope="col">Date</th><th scope="col">Action</th>
            </tr></thead><tbody>
              {result.data.map(record => <tr key={record._id}>
                <td className="record-reference">{record[resource.referenceField]}</td><td>{record[resource.categoryField]}</td>
                {resource.path === '/incidents' && <td className="location-cell">{record.location}</td>}
                <td className="phone-cell">{record.phoneNumber}</td><td><StatusBadge status={record.status} /></td>
                <td><DateCell value={record.createdAt} /></td><td>
                  <Link className="view-link" to={resource.path + '/' + record._id} state={{ from: location.pathname + location.search }}
                    aria-label={`View ${record[resource.referenceField]}`}>View</Link>
                </td>
              </tr>)}
            </tbody></table>
          </div>}
        <div className="pagination">
          <p>{pagination.total === 0 ? '0 results' : result.data.length === 0 ? `${pagination.total} results · no records on this page` :
            `Showing ${(pagination.page - 1) * pagination.limit + (result.data.length ? 1 : 0)}–${(pagination.page - 1) * pagination.limit + result.data.length} of ${pagination.total} results`}</p>
          <nav aria-label="Pagination">
            <Button variant="secondary" disabled={pagination.page <= 1} onClick={() => changePage(pagination.page - 1)}><ChevronLeft size={15} />Previous</Button>
            <span>Page {pagination.pages ? pagination.page : 1} of {pagination.pages || 1}</span>
            <Button variant="secondary" disabled={pagination.page >= pagination.pages} onClick={() => changePage(pagination.page + 1)}>Next<ChevronRight size={15} /></Button>
          </nav>
        </div>
      </section>}
  </div>;
}
