import { NavLink } from 'react-router-dom';
import { House, TriangleAlert, MessageCircle, Megaphone, BriefcaseBusiness, Building2, UsersRound, CalendarDays, ContactRound, LogOut, X, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { canAccessPage, homeForRole } from '../../routes/permissions';
import Brand from '../common/Brand';

const managementNavigation = [
  ['Departments', Building2, '/departments'], ['Administrators', UsersRound, '/administrators'],
  ['Academic Settings', CalendarDays, '/academic-settings'],
  ['Exam Timetables', CalendarDays, '/timetables'], ['Department Contacts', ContactRound, '/contacts'],
];
const contentNavigation = [
  ['Announcements', Megaphone, '/announcements'],
  ['Opportunities', BriefcaseBusiness, '/opportunities'], ['Campus Information', Building2, '/information'],
];
const navClass = ({ isActive }) => `nav-item${isActive ? ' active' : ''}`;

export default function Sidebar({ open, onClose, sidebarRef }) {
  const { admin, logout } = useAuth();
  return <aside ref={sidebarRef} id="admin-navigation" className={`sidebar ${open ? 'sidebar--open' : ''}`}
    aria-label="Main navigation">
    <div className="sidebar-brand"><Brand />
      <button className="icon-button drawer-close" type="button" aria-label="Close navigation" onClick={onClose}><X size={21} /></button>
    </div>
    <nav aria-label="Admin pages">
      {admin?.role !== 'super_admin' && canAccessPage(admin?.role, homeForRole(admin?.role)) &&
        <NavLink to={homeForRole(admin?.role)} className={navClass} onClick={onClose}><House size={19} /><span>Overview</span></NavLink>}
      {canAccessPage(admin?.role, '/dashboard') && <NavLink to="/dashboard" className={navClass} onClick={onClose}><House size={19} /><span>Dashboard</span></NavLink>}
      {admin?.role === 'super_admin' && <><NavLink to="/security/overview" className={navClass} onClick={onClose}><ShieldCheck size={19} /><span>Security Overview</span></NavLink>
        <NavLink to="/support/overview" className={navClass} onClick={onClose}><MessageCircle size={19} /><span>Support Overview</span></NavLink>
        <NavLink to="/medical/overview" className={navClass} onClick={onClose}><TriangleAlert size={19} /><span>Medical Emergency Overview</span></NavLink></>}
      {canAccessPage(admin?.role, '/incidents') && <NavLink to="/incidents" className={navClass} onClick={onClose}><TriangleAlert size={19} /><span>Incidents</span></NavLink>}
      {canAccessPage(admin?.role, '/security-contacts') && <NavLink to="/security-contacts" className={navClass} onClick={onClose}><ContactRound size={19} /><span>Security Contacts</span></NavLink>}
      {canAccessPage(admin?.role, '/medical-contacts') && <NavLink to="/medical-contacts" className={navClass} onClick={onClose}><ContactRound size={19} /><span>Medical Contacts</span></NavLink>}
      {canAccessPage(admin?.role, '/support') && <NavLink to="/support" className={navClass} onClick={onClose}><MessageCircle size={19} /><span>Support Requests</span></NavLink>}
      {canAccessPage(admin?.role, '/support-contacts') && <NavLink to="/support-contacts" className={navClass} onClick={onClose}><ContactRound size={19} /><span>Support Contacts</span></NavLink>}
      {managementNavigation.filter(([, , path]) => canAccessPage(admin?.role, path)).map(([label, Icon, path]) =>
        <NavLink key={path} to={path} className={navClass} onClick={onClose}><Icon size={19} /><span>{label}</span></NavLink>)}
      {contentNavigation.filter(([, , path]) => canAccessPage(admin?.role, path)).map(([label, Icon, path]) => <NavLink key={path} to={path} className={navClass} onClick={onClose}>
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
