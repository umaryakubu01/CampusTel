import RecordList from '../../components/management/RecordList';
import { incidentResource } from '../../components/management/resources';

export default function Incidents() {
  return <RecordList resource={incidentResource} />;
}
