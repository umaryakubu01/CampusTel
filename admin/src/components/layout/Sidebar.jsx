import { NavLink } from 'react-router-dom';
import { House, TriangleAlert, MessageCircle, Megaphone, BriefcaseBusiness, Building2, LogOut, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Brand from '../common/Brand';

const contentNavigation = [
  ['Announcements', Megaphone, '/announcements'],
  ['Opportunities', BriefcaseBusiness, '/opportunities'], ['Campus Information', Building2, '/information'],
];

export default function Sidebar({ open, onClose, sidebarRef }) {
  const { logout } = useAuth();
  return <aside ref={sidebarRef} id="admin-navigation" className={`sidebar ${open ? 'sidebar--open' : ''}`}
    aria-label="Main navigation">
    <div className="sidebar-brand"><Brand />
      <button className="icon-button drawer-close" type="button" aria-label="Close navigation" onClick={onClose}><X size={21} /></button>
    </div>
    <nav aria-label="Admin pages">
      <NavLink to="/dashboard" className="nav-item" onClick={onClose}><House size={19} /><span>Dashboard</span></NavLink>
      <NavLink to="/incidents" className="nav-item" onClick={onClose}><TriangleAlert size={19} /><span>Incidents</span></NavLink>
      <NavLink to="/support" className="nav-item" onClick={onClose}><MessageCircle size={19} /><span>Support Requests</span></NavLink>
      {contentNavigation.map(([label, Icon, path]) => <NavLink key={path} to={path} className="nav-item" onClick={onClose}>
        <Icon size={19} /><span>{label}</span>
      </NavLink>)}
    </nav>
    <div className="sidebar-footer">

      <button type="button" className="logout-button" onClick={() => { onClose(); logout(); }}>
        <LogOut size={19} />Logout
      </button>
    </div>
  </aside>;
}
