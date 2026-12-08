import { NavLink, Outlet, Link } from 'react-router-dom';
import { Bell, Bookmark, Building, Building2, CalendarDays, FileText, FileCheck, Heart, Home, LayoutDashboard, LogOut, MessageSquare, Search, Users, Wallet } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const buyerLinks = [
  { to: '/dashboard/favorites', label: 'Saved properties', icon: Heart },
  { to: '/dashboard/saved-searches', label: 'Saved searches', icon: Bookmark },
  { to: '/dashboard/inquiries', label: 'Inquiries', icon: MessageSquare },
  { to: '/dashboard/viewings', label: 'Viewings', icon: CalendarDays },
  { to: '/dashboard/offers', label: 'Offers', icon: FileText },
  { to: '/dashboard/deals', label: 'Transactions', icon: Wallet },
];

const communicationLinks = [
  { to: '/dashboard/messages', label: 'Messages', icon: MessageSquare },
  { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const isAdmin = user?.platformRole === 'admin';
  const canBuy = user?.roles?.includes('buyer') || isAdmin;
  const canSell = user?.roles?.some((role) => ['seller', 'agent'].includes(role)) || isAdmin;

  const navLink = ({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
      <Icon size={17} /><span>{label}</span>
    </NavLink>
  );

  return (
    <div className="dashboard-wrap">
      <aside className="dashboard-sidebar">
        <div className="sidebar-heading">WORKSPACE</div>
        <nav className="sidebar-nav">
          {navLink({ to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true })}
        </nav>

        {canBuy && <>
          <div className="sidebar-heading sidebar-heading-spaced">BUYER WORKSPACE</div>
          <nav className="sidebar-nav">{buyerLinks.map(navLink)}</nav>
        </>}

        <div className="sidebar-heading sidebar-heading-spaced">COMMUNICATION</div>
        <nav className="sidebar-nav">{communicationLinks.map(navLink)}</nav>

        {canSell && <>
          <div className="sidebar-heading sidebar-heading-spaced">PROPERTY MANAGEMENT</div>
          <nav className="sidebar-nav">
            {navLink({ to: '/dashboard/properties', label: 'My properties', icon: Home })}
            {navLink({ to: '/dashboard/listings', label: 'My listings', icon: Building2 })}
            {navLink({ to: '/dashboard/offers-received', label: 'Offers received', icon: FileText })}
            <NavLink to="/dashboard/new-property" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><span className="sidebar-plus">+</span><span>Add a property</span></NavLink>
          </nav>
        </>}

        <div className="sidebar-heading sidebar-heading-spaced">ACCOUNT</div>
        <nav className="sidebar-nav">
          {navLink({ to: '/dashboard/agencies', label: 'My agencies', icon: Building })}
          {isAdmin && <><div className="sidebar-heading sidebar-heading-spaced">PLATFORM ADMIN</div><nav className="sidebar-nav">{navLink({ to: '/dashboard/admin', label: 'Admin overview', icon: Users, end: true })}{navLink({ to: '/dashboard/admin/agencies', label: 'Agency verification', icon: Building2 })}{navLink({ to: '/dashboard/admin/listings', label: 'Listing review', icon: FileText })}{navLink({ to: '/dashboard/admin/verifications', label: 'Verification requests', icon: FileCheck })}{navLink({ to: '/dashboard/admin/users', label: 'User management', icon: Users })}{navLink({ to: '/dashboard/admin/audit-logs', label: 'Audit logs', icon: FileText })}</nav></>}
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
