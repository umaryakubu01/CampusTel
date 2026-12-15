import { useEffect, useState } from 'react';
import { TriangleAlert, MessageCircle, Megaphone, BriefcaseBusiness, RefreshCw, CircleAlert } from 'lucide-react';
import { getDashboard } from '../../services/dashboardService';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import StatCard from '../../components/dashboard/StatCard';
import RecentIncidents from '../../components/dashboard/RecentIncidents';
import RecentSupportRequests from '../../components/dashboard/RecentSupportRequests';
import { Building2, UsersRound, CalendarDays } from 'lucide-react';
import '../Administration/phase2.css';
import './Dashboard.css';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getDashboard(controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  return <div className="dashboard">
    <div className="page-heading"><h1>Dashboard</h1><p>Overview of campus activities and student support services</p></div>
    {loading ? <Loading label="Loading dashboard…" /> : error ?
      <section className="error-card" role="alert"><CircleAlert size={30} aria-hidden="true" />
        <h2>{error.status === 403 ? 'Access denied' : 'Unable to load dashboard data.'}</h2><p>{error.message}</p>
        <Button onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Retry</Button>
      </section> : data && <>
        <div className="stats-grid">
          <StatCard title="Incidents" value={data.stats.incidents.total} status="pending" detail={`${data.stats.incidents.pending} pending`} tone="lavender" icon={TriangleAlert} />
          <StatCard title="Support Requests" value={data.stats.support.total} status="open" detail={`${data.stats.support.open} open`} tone="blue" icon={MessageCircle} />
          <StatCard title="Announcements" value={data.stats.announcements.active} status="active" detail="Active" tone="green" icon={Megaphone} />
          <StatCard title="Opportunities" value={data.stats.opportunities.active} status="active" detail="Active" tone="yellow" icon={BriefcaseBusiness} />
        </div>
        {data.administration && <section className="phase2-panel" aria-label="Administration summary">
          <h2>Administration summary</h2>
          <div className="stats-grid">
            <StatCard title="Departments" value={data.administration.departments} status="active" detail="Total" tone="blue" icon={Building2} />
            <StatCard title="Administrators" value={data.administration.administrators} status="active" detail="Active" tone="green" icon={UsersRound} />
            <StatCard title="Published timetables" value={data.administration.publishedTimetables} status="published" detail="Published" tone="lavender" icon={CalendarDays} />
          </div>
          <div className="phase2-context"><p><strong>{data.administration.pendingIncidents}</strong> pending incidents</p>
            <p><strong>{data.administration.openSupport}</strong> open support requests</p></div>
          <h3>Recent administrator sign-ins</h3>
          {data.administration.recentAdministrators.length ? <ul className="activity-list">{data.administration.recentAdministrators.map(item =>
            <li key={item._id}><span>{item.name} · {item.role.replaceAll('_', ' ')}</span>
              <time dateTime={item.lastLogin}>{new Date(item.lastLogin).toLocaleString('en-NG')}</time></li>)}</ul>
            : <p className="phase2-muted">No administrator sign-ins recorded yet.</p>}
        </section>}
        <div className="recent-grid">
          <RecentIncidents incidents={data.recentIncidents} /><RecentSupportRequests requests={data.recentSupportRequests} />
        </div>
      </>}
  </div>;
}
