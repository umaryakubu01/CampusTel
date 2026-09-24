import { useParams } from 'react-router-dom';
import RecordDetails from '../../components/management/RecordDetails';
import { incidentResource } from '../../components/management/resources';

export default function IncidentsDetails() {
  const { id } = useParams();
  return <RecordDetails key={id} resource={incidentResource} />;
}
