import { useEffect, useState } from 'react';
import { ArrowUpRight, Bookmark, Building2, FileText, Heart, MessageSquare, Bell, CalendarDays, Handshake } from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { getApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import Loading from '../components/Loading';
import Notice from '../components/Notice';

const cards = [
  { key: 'favorites', label: 'Saved properties', icon: Heart, to: '/dashboard/favorites', tone: 'rose' },
  { key: 'savedSearches', label: 'Saved searches', icon: Bookmark, to: '/dashboard/saved-searches', tone: 'violet' },
  { key: 'inquiries', label: 'My inquiries', icon: MessageSquare, to: '/dashboard/inquiries', tone: 'blue' },
  { key: 'viewings', label: 'Viewings', icon: CalendarDays, to: '/dashboard/viewings', tone: 'amber' },
  { key: 'buyerOffers', label: 'Offers sent', icon: FileText, to: '/dashboard/offers', tone: 'green' },
  { key: 'deals', label: 'Transactions', icon: Handshake, to: '/dashboard/deals', tone: 'teal' },
  { key: 'activeConversations', label: 'Conversations', icon: MessageSquare, to: '/dashboard/messages', tone: 'blue' },
  { key: 'unreadNotifications', label: 'Unread alerts', icon: Bell, to: '/dashboard/notifications', tone: 'amber' },
];

export default function DashboardHome() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    api.get('/dashboard/me').then(({ data }) => { if (active) setDashboard(data.dashboard); }).catch((err) => { if (active) setError(getApiError(err)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  if (loading) return <Loading label="Preparing your workspace…" />;
  const counts = dashboard?.counts || {};
  return <div className="dashboard-page">
    <div className="dashboard-page-heading"><div><span className="eyebrow eyebrow-dark">YOUR ESTATE EASE</span><h1>Good to see you, {user?.fullName?.split(' ')[0] || 'there'}.</h1><p>Keep your property journey moving from one place.</p></div><Link className="button button-primary" to="/listings">Explore properties <ArrowUpRight size={16} /></Link></div>
    {error && <Notice type="warning">Dashboard summary could not be loaded: {error}</Notice>}
    <div className="dashboard-stat-grid">{cards.map(({ key, label, icon: Icon, to, tone }) => <Link className="dashboard-stat-card" to={to} key={key}><div className={`stat-icon ${tone}`}><Icon size={19} /></div><div><strong>{Number(counts[key] || 0).toLocaleString()}</strong><span>{label}</span></div><ArrowUpRight className="stat-arrow" size={17} /></Link>)}</div>
    <div className="dashboard-lower-grid"><section className="dashboard-panel"><div className="panel-heading"><div><h2>Continue exploring</h2><p>Discover properties that could be right for you.</p></div></div><div className="action-row"><div className="action-icon"><Building2 /></div><div><strong>Browse the marketplace</strong><span>Search sale and rental properties.</span></div><Link className="text-link" to="/listings">Browse <ArrowUpRight size={15} /></Link></div></section>
      <section className="dashboard-panel"><div className="panel-heading"><div><h2>Your account</h2><p>Current profile and access details.</p></div></div><div className="account-summary"><div className="avatar-circle avatar-large">{user?.fullName?.slice(0,1)?.toUpperCase()}</div><div><strong>{user?.fullName}</strong><span>{user?.email}</span><small>{user?.roles?.join(' · ')}{user?.platformRole === 'admin' ? ' · admin' : ''}</small></div></div><div className="account-status"><span>Account status</span><strong className="status-pill status-active">{user?.accountStatus || 'active'}</strong></div><div className="account-status"><span>Identity verification</span><strong className={`status-pill status-${user?.verificationStatus || 'unverified'}`}>{user?.verificationStatus || 'unverified'}</strong></div></section></div>
  </div>;
}
