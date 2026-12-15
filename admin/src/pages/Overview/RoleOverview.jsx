import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Building2, CalendarDays, ClipboardList, ContactRound, ShieldAlert, MessagesSquare, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { overview } from '../../services/phase2Service';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import StatCard from '../../components/dashboard/StatCard';
import '../Administration/phase2.css';

const sections = {
  department_admin: { title: 'Department overview', intro: 'Examinations and official contacts for your department.',
    cards: [['Timetables', 'timetables', ClipboardList], ['Published', 'publishedTimetables', CalendarDays],
      ['Drafts', 'draftTimetables', ClipboardList], ['Active contacts', 'activeContacts', ContactRound]],
    links: [['Manage timetables', '/timetables'], ['Manage contacts', '/contacts'], ['Read announcements', '/announcements']] },
  security_admin: { title: 'Campus security overview', intro: 'Incident reports and their current handling status.',
    cards: [['Total Security Incidents', 'total', ShieldAlert], ['Pending Security Incidents', 'pending', ShieldAlert], ['Resolved Security Incidents', 'resolved', ClipboardList], ['Security Admins', 'administrators', ContactRound]],
    links: [['Manage Security Incidents', '/incidents'], ['Manage Security Contacts', '/security-contacts'], ['View Security Admins', '/administrators?role=security_admin'], ['View Recent Security Incidents', '#recent-incidents']] },
  medical_admin: { title: 'School clinic overview', intro: 'Medical incident handling and official clinic contacts.',
    cards: [['Total Medical Incidents', 'total', ShieldAlert], ['Pending Medical Incidents', 'pending', ShieldAlert], ['Resolved Medical Incidents', 'resolved', ClipboardList], ['Medical Contacts', 'medicalContacts', ContactRound]],
    links: [['Manage Medical Incidents', '/incidents'], ['Manage Medical Contacts', '/medical-contacts'], ['Clinic Announcements', '/announcements']] },
  support_admin: { title: 'Student support overview', intro: 'Student requests and their current handling status.',
    cards: [['Total Support Requests', 'total', MessagesSquare], ['Open Support Requests', 'open', MessagesSquare], ['Resolved / Closed Support Requests', 'closed', ClipboardList], ['Support Admins', 'administrators', ContactRound]],
    links: [['Manage Support Requests', '/support'], ['Manage Support Contacts', '/support-contacts'], ['View Support Admins', '/administrators?role=support_admin'], ['View Recent Support Requests', '#recent-support']] },
};
export default function RoleOverview() {
  const { admin } = useAuth();
  const location = useLocation();
  const view = admin?.role === 'super_admin' ? location.pathname.startsWith('/security') ? 'security'
    : location.pathname.startsWith('/medical') ? 'medical' : 'support' : null;
  const base = sections[view ? `${view}_admin` : admin?.role];
  const config = base && view === 'medical' ? { ...base, cards: [...base.cards.slice(0, 3), ['Medical Admins', 'administrators', ContactRound]],
    links: [['View Medical Incidents', '/incidents'], ['Manage Medical Contacts', '/medical-contacts'], ['View Medical Admins', '/administrators?role=medical_admin'], ['View Recent Medical Incidents', '#recent-incidents']] }
    : base && !view && ['security_admin', 'support_admin'].includes(admin?.role)
      ? { ...base, cards: base.cards.slice(0, 3), links: base.links.filter(([, href]) => !href.startsWith('/administrators')) }
      : base;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    overview(controller.signal, view).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, admin?.role, view]);
  if (!config) return null;
  return <div className="phase2-page">
    <div className="page-heading"><h1>{config.title}</h1><p>{config.intro}</p></div>
    {loading ? <Loading label="Loading overview…" /> : error ?
      <section className="error-card" role="alert"><h2>Unable to load overview.</h2><p>{error}</p>
        <Button onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Retry</Button></section> : data && <>
        {data.department && <section className="department-banner"><Building2 size={24} aria-hidden="true" />
          <div><span>Assigned department</span><h2>{data.department.name} <small>{data.department.code}</small></h2></div></section>}
        {data.role === 'department_admin' && <div className="phase2-context">
          <p><strong>Academic session:</strong> {data.academicSettings?.currentAcademicSession || 'Not configured'}</p>
          <p><strong>Semester:</strong> {data.academicSettings?.currentSemester || 'Not configured'}</p>
        </div>}
        <div className="stats-grid">{config.cards.map(([title, key, Icon], index) =>
          <StatCard key={key} title={title} value={data.stats[key] ?? 0} status="active" detail="Current" tone={['lavender', 'green', 'blue', 'yellow'][index]} icon={Icon} />)}</div>
        <section className="phase2-panel"><h2>Quick access</h2><div className="phase2-actions">{config.links.map(([label, href]) =>
          <Link className="button button--secondary" key={href} to={href}>{label}</Link>)}</div></section>
        {['security_admin', 'medical_admin'].includes(data.role) && <section className="phase2-panel" id="recent-incidents"><div className="phase2-heading"><h2>Recent {data.role === 'medical_admin' ? 'Medical' : 'Security'} Incidents</h2><Link className="view-link" to="/incidents">View All Incidents</Link></div>
          {!data.recentIncidents?.length ? <p className="phase2-muted">No incidents have been reported.</p> :
            <div className="table-scroll" role="region" tabIndex={0} aria-label="Recent incidents table"><table><thead><tr><th>Reference</th><th>Type</th><th>Location</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead><tbody>
              {data.recentIncidents.map(item => <tr key={item._id}><td>{item.reference}</td><td>{item.incidentType}</td><td>{item.location}</td><td>{new Date(item.createdAt).toLocaleDateString()}</td><td>{item.status}</td><td><Link className="view-link" to={'/incidents/' + item._id}>View Incident</Link></td></tr>)}
            </tbody></table></div>}</section>}
        {data.role === 'support_admin' && <section className="phase2-panel" id="recent-support"><div className="phase2-heading"><h2>Recent Support Requests</h2><Link className="view-link" to="/support">View All Requests</Link></div>
          {!data.recentSupportRequests?.length ? <p className="phase2-muted">No support requests have been submitted.</p> :
            <div className="table-scroll" role="region" tabIndex={0} aria-label="Recent support requests table"><table><thead><tr><th>Reference</th><th>Category</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead><tbody>
              {data.recentSupportRequests.map(item => <tr key={item._id}><td>{item.ticket}</td><td>{item.topic}</td><td>{new Date(item.createdAt).toLocaleDateString()}</td><td>{item.status}</td><td><Link className="view-link" to={'/support/' + item._id}>View Request</Link></td></tr>)}
            </tbody></table></div>}</section>}
      </>}
  </div>;
}
