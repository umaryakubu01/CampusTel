import { RadioTower } from 'lucide-react';

export default function Brand({ large = false }) {
  return <div className={`brand ${large ? 'brand--large' : ''}`}>
    <RadioTower aria-hidden="true" /><span>CampusTel</span>
  </div>;
}
