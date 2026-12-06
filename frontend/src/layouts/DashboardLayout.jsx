import { NavLink, Outlet, Link } from 'react-router-dom';
import { Bell, Building2, FileText, Heart, Home, LayoutDashboard, LogOut, MessageSquare, Search, Settings, Users, Wallet, Bookmark, Building } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const mainLinks = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/favorites', label: 'Saved properties', icon: Heart },
  { to: '/dashboard/saved-searches', label: 'Saved searches', icon: Bookmark },
  { to: '/dashboard/inquiries', label: 'Inquiries', icon: MessageSquare },
  { to: '/dashboard/offers', label: 'Offers', icon: FileText },
  { to: '/dashboard/deals', label: 'Transactions', icon: Wallet },
  { to: '/dashboard/messages', label: 'Messages', icon: MessageSquare },
  { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const isAdmin = user?.platformRole === 'admin';
  const canSell = user?.roles?.some((role) => ['seller', 'agent'].includes(role));

  return (
    <div className="dashboard-wrap">
      <aside className="dashboard-sidebar">
        <div className="sidebar-heading">WORKSPACE</div>
        <nav className="sidebar-nav">
          {mainLinks.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <Icon size={17} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        {(canSell || isAdmin) && <>
          <div className="sidebar-heading sidebar-heading-spaced">PROPERTY MANAGEMENT</div>
          <nav className="sidebar-nav">
            <NavLink to="/dashboard/properties" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><Home size={17} /><span>My properties</span></NavLink>
            <NavLink to="/dashboard/listings" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><Building2 size={17} /><span>My listings</span></NavLink>
            <NavLink to="/dashboard/offers-received" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><FileText size={17} /><span>Offers received</span></NavLink>
            <NavLink to="/dashboard/new-property" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><span className="sidebar-plus">+</span><span>Add a property</span></NavLink>
          </nav>
        </>}
        <div className="sidebar-heading sidebar-heading-spaced">ACCOUNT</div>
        <nav className="sidebar-nav">
          <NavLink to="/dashboard/agencies" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><Building size={17} /><span>My agencies</span></NavLink>
          {isAdmin && <NavLink to="/dashboard/admin" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><Users size={17} /><span>Administration</span></NavLink>}
          <Link to="/listings" className="sidebar-link"><Search size={17} /><span>Explore marketplace</span></Link>
          <button onClick={logout} className="sidebar-link sidebar-logout"><LogOut size={17} /><span>Sign out</span></button>
        </nav>
        <div className="sidebar-profile">
          <div className="avatar-circle">{user?.fullName?.slice(0, 1)?.toUpperCase() || 'U'}</div>
          <div><strong>{user?.fullName || 'Account'}</strong><small>{isAdmin ? 'Platform administrator' : user?.roles?.join(' · ') || 'Member'}</small></div>
        </div>
      </aside>
      <section className="dashboard-content"><Outlet /></section>
    </div>
  );
}
