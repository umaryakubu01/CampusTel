import { useEffect, useState } from 'react';
import { TriangleAlert, MessageCircle, Megaphone, BriefcaseBusiness, RefreshCw, CircleAlert } from 'lucide-react';
import { getDashboard } from '../../services/dashboardService';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import StatCard from '../../components/dashboard/StatCard';
import RecentIncidents from '../../components/dashboard/RecentIncidents';
import RecentSupportRequests from '../../components/dashboard/RecentSupportRequests';
import './Dashboard.css';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    getDashboard(controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  return <div className="dashboard">
    <div className="page-heading"><h1>Dashboard</h1><p>Overview of campus activities and student support services</p></div>
    {loading ? <Loading label="Loading dashboard…" /> : error ?
      <section className="error-card" role="alert"><CircleAlert size={30} aria-hidden="true" />
        <h2>Unable to load dashboard data.</h2><p>Please try again.</p>
        <Button onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Retry</Button>
      </section> : data && <>
        <div className="stats-grid">
          <StatCard title="Incidents" value={data.stats.incidents.total} status="pending" detail={`${data.stats.incidents.pending} pending`} tone="lavender" icon={TriangleAlert} />
          <StatCard title="Support Requests" value={data.stats.support.total} status="open" detail={`${data.stats.support.open} open`} tone="blue" icon={MessageCircle} />
          <StatCard title="Announcements" value={data.stats.announcements.active} status="active" detail="Active" tone="green" icon={Megaphone} />
          <StatCard title="Opportunities" value={data.stats.opportunities.active} status="active" detail="Active" tone="yellow" icon={BriefcaseBusiness} />
        </div>
        <div className="recent-grid">
          <RecentIncidents incidents={data.recentIncidents} /><RecentSupportRequests requests={data.recentSupportRequests} />
        </div>
      </>}
  </div>;
}
