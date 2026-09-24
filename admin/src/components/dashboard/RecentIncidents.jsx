import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import EmptyState from '../common/EmptyState';
import DateCell from '../common/DateCell';

export default function RecentIncidents({ incidents }) {
  return <section className="table-panel" aria-labelledby="recent-incidents-title">
    <div className="table-panel-heading"><h2 id="recent-incidents-title">Recent Incident Reports</h2><Link className="view-all" to="/incidents">View all<ArrowRight size={13} aria-hidden="true" /></Link></div>
    {incidents.length === 0 ? <EmptyState title="No recent incidents." /> :
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Recent incident reports table">
        <table><thead><tr><th scope="col">Reference</th><th scope="col">Type</th><th scope="col">Location</th><th scope="col">Status</th><th scope="col">Date</th></tr></thead>
          <tbody>{incidents.map(incident => <tr key={incident._id}>
            <td className="record-reference">{incident.reference}</td><td>{incident.incidentType}</td><td className="location-cell">{incident.location}</td>
            <td><StatusBadge status={incident.status} /></td><td><DateCell value={incident.createdAt} /></td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
