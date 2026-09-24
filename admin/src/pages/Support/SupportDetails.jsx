import { useParams } from 'react-router-dom';
import RecordDetails from '../../components/management/RecordDetails';
import { supportResource } from '../../components/management/resources';

export default function SupportDetails() {
  const { id } = useParams();
  return <RecordDetails key={id} resource={supportResource} />;
}
