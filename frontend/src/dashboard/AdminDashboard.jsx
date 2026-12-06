import { useEffect, useState } from 'react';
import { Building2, ClipboardCheck, FileCheck2, Users, ArrowUpRight, FileText } from 'lucide-react';
import api, { getApiError } from '../api/client';
import Loading from '../components/Loading';
import Notice from '../components/Notice';

export default function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { api.get('/dashboard/admin/overview').then(({ data }) => setDashboard(data.dashboard)).catch((e) => setError(getApiError(e))).finally(() => setLoading(false)); }, []);
  if (loading) return <Loading label="Loading platform overview…" />;
  const d = dashboard || {};
  const cards = [
    { label: 'Registered users', value: d.users?.total ?? 0, icon: Users },
    { label: 'Agencies', value: d.agencies?.total ?? 0, icon: Building2 },
    { label: 'Active properties', value: d.properties?.active ?? 0, icon: Building2 },
    { label: 'Published listings', value: d.listings?.published ?? 0, icon: FileCheck2 },
    { label: 'Pending listings', value: d.listings?.pendingReview ?? 0, icon: ClipboardCheck },
    { label: 'Pending verifications', value: d.operations?.pendingVerificationRequests ?? '—', icon: FileText },
  ];
  return <div className="dashboard-page"><div className="dashboard-page-heading"><div><span className="eyebrow eyebrow-dark">PLATFORM CONTROL</span><h1>Administration overview</h1><p>Monitor marketplace activity and review the health of the platform.</p></div></div>{error && <Notice type="error">{error}</Notice>}<div className="dashboard-stat-grid admin-stat-grid">{cards.map(({ label, value, icon: Icon }) => <div className="dashboard-stat-card static-stat" key={label}><div className="stat-icon blue"><Icon size={19} /></div><div><strong>{typeof value === 'number' ? value.toLocaleString() : value}</strong><span>{label}</span></div></div>)}</div><div className="dashboard-lower-grid"><section className="dashboard-panel"><div className="panel-heading"><div><h2>Review queues</h2><p>Review records before they become trusted marketplace content.</p></div></div><div className="admin-quick-links"><div>Listing review queue <span>Backend API ready</span></div><div>Agency verification <span>Backend API ready</span></div><div>User verification queue <span>Backend API ready</span></div><div>Audit log search <span>Backend API ready</span></div></div><p className="muted-small">Dedicated administrator review screens are the next frontend increment. These operations remain protected by backend administrator permissions.</p></section><section className="dashboard-panel"><div className="panel-heading"><div><h2>Transaction activity</h2><p>Marketplace transactions reported by the backend.</p></div></div><div className="admin-summary-line"><span>Total deals</span><strong>{d.transactions?.total ?? '—'}</strong></div><div className="admin-summary-line"><span>Completed deals</span><strong>{d.transactions?.completed ?? '—'}</strong></div><div className="admin-summary-line"><span>Disputed deals</span><strong>{d.transactions?.disputed ?? '—'}</strong></div><div className="admin-summary-line"><span>Completed agreed value</span><strong>{Number(d.transactions?.completedValueETB || 0).toLocaleString()} ETB</strong></div></section></div></div>;
}
