import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import EmptyState from '../common/EmptyState';
import DateCell from '../common/DateCell';

export default function RecentSupportRequests({ requests }) {
  return <section className="table-panel" aria-labelledby="recent-support-title">
    <div className="table-panel-heading"><h2 id="recent-support-title">Recent Support Requests</h2><Link className="view-all" to="/support">View all<ArrowRight size={13} aria-hidden="true" /></Link></div>
    {requests.length === 0 ? <EmptyState title="No recent support requests." /> :
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Recent support requests table">
        <table><thead><tr><th scope="col">Ticket</th><th scope="col">Topic</th><th scope="col">Status</th><th scope="col">Date</th></tr></thead>
          <tbody>{requests.map(request => <tr key={request._id}>
            <td className="record-reference">{request.ticket}</td><td>{request.topic}</td><td><StatusBadge status={request.status} /></td>
            <td><DateCell value={request.createdAt} /></td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
