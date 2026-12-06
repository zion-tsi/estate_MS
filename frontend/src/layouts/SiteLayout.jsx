import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Building2, Heart, Menu, UserCircle2, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';

export default function SiteLayout() {
  const { user, isAuthenticated, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark"><Building2 size={20} /></span>
            <span>estate<span className="brand-accent">ease</span></span>
          </Link>
          <button className="mobile-menu-toggle" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle navigation">
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <nav className={`main-nav ${menuOpen ? 'nav-open' : ''}`}>
            <NavLink to="/listings" onClick={() => setMenuOpen(false)}>Find a property</NavLink>
            {isAuthenticated && <NavLink to="/dashboard" onClick={() => setMenuOpen(false)}>My workspace</NavLink>}
            {!isAuthenticated && <NavLink to="/register" onClick={() => setMenuOpen(false)}>List your property</NavLink>}
            {isAuthenticated ? (
              <div className="nav-user">
                <span className="nav-user-name"><UserCircle2 size={17} /> {user?.fullName?.split(' ')[0] || 'Account'}</span>
                <Link className="button button-small button-outline" to="/dashboard" onClick={() => setMenuOpen(false)}>Dashboard</Link>
                <button className="button button-small button-dark" onClick={handleLogout}>Sign out</button>
              </div>
            ) : (
              <div className="nav-actions">
                <Link className="nav-login" to="/login" onClick={() => setMenuOpen(false)}>Log in</Link>
                <Link className="button button-small button-primary" to="/register" onClick={() => setMenuOpen(false)}>Create account</Link>
              </div>
            )}
          </nav>
        </div>
      </header>
      <main><Outlet /></main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <Link to="/" className="brand brand-footer"><span className="brand-mark"><Building2 size={18} /></span><span>estate<span className="brand-accent">ease</span></span></Link>
          <p>Property discovery and real estate connections, made clearer.</p>
          <div className="footer-links"><Link to="/listings">Browse properties</Link><Link to="/login">Sign in</Link></div>
          <span className="copyright">© {new Date().getFullYear()} Estate Ease</span>
        </div>
      </footer>
    </div>
  );
}
