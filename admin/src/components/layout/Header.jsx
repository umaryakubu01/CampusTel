import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, LogOut, Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Header({ menuOpen, onOpenMenu, menuButtonRef }) {
  const { admin, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const triggerRef = useRef(null);
  const logoutRef = useRef(null);
  const initials = admin.name.trim().split(/\s+/).slice(0, 2).map(name => name[0]).join('').toUpperCase();
  useEffect(() => {
    if (!profileOpen) return;
    logoutRef.current?.focus();
    const close = event => { if (!profileRef.current?.contains(event.target)) setProfileOpen(false); };
    const escape = event => {
      if (event.key === 'Escape') { setProfileOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [profileOpen]);
  return <header className="header">
    <button ref={menuButtonRef} type="button" className="icon-button menu-toggle" aria-label="Open navigation"
      aria-expanded={menuOpen} aria-controls="admin-navigation" onClick={onOpenMenu}><Menu size={23} /></button>
    <span className="header-context">Administration</span>
    <div className="header-actions">
      <div className="profile" ref={profileRef}>
        <button ref={triggerRef} type="button" className="profile-trigger" aria-label="Open administrator menu"
          aria-expanded={profileOpen} aria-controls="profile-menu" onClick={() => setProfileOpen(value => !value)}>
          <span className="avatar" aria-hidden="true">{initials}</span>
          <span className="profile-identity"><strong>{admin.name}</strong><span>Administrator</span></span>
          <ChevronDown size={16} className={profileOpen ? 'chevron-open' : ''} />
        </button>
        {profileOpen && <div className="profile-dropdown" id="profile-menu">
          <div><strong>{admin.name}</strong><span>Administrator</span></div>
          <button ref={logoutRef} type="button" onClick={logout}><LogOut size={17} />Logout</button>
        </div>}
      </div>
    </div>
  </header>;
}
