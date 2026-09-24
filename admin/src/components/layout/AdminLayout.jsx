import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';

export default function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const sidebarRef = useRef(null);
  const menuButtonRef = useRef(null);
  const contentRef = useRef(null);
  const location = useLocation();
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    contentRef.current.inert = true;
    const focusable = () => [...sidebarRef.current.querySelectorAll('a, button:not(:disabled)')]
      .filter(element => element.getClientRects().length);
    focusable()[0]?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') { setMenuOpen(false); return; }
      if (event.key === 'Tab') {
        const elements = focusable();
        const first = elements[0], last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    const media = window.matchMedia('(min-width: 768px)');
    const onResize = () => { if (media.matches) setMenuOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    media.addEventListener('change', onResize);
    return () => {
      document.body.style.overflow = oldOverflow;
      if (contentRef.current) contentRef.current.inert = false;
      document.removeEventListener('keydown', onKeyDown);
      media.removeEventListener('change', onResize);
      menuButtonRef.current?.focus();
    };
  }, [menuOpen]);
  return <div className="admin-layout">
    <a className="skip-link" href="#main-content">Skip to content</a>
    {menuOpen && <button type="button" className="drawer-backdrop" aria-label="Close navigation overlay" onClick={() => setMenuOpen(false)} />}
    <Sidebar sidebarRef={sidebarRef} open={menuOpen} onClose={() => setMenuOpen(false)} />
    <div ref={contentRef} className="admin-workspace">
      <Header menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} menuButtonRef={menuButtonRef} />
      <main id="main-content" tabIndex={-1}><Outlet /></main>
      <footer className="workspace-footer"><span>CampusTel Admin</span><span>Campus communications, connected.</span></footer>
    </div>
  </div>;
}
