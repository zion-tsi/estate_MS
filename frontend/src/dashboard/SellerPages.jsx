import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Home, Building2, MessageSquare, CalendarDays, Handshake, FileText, CheckCircle2, XCircle, Send } from 'lucide-react';
import api, { getApiError } from '../api/client';
import Loading from '../components/Loading';
import Notice from '../components/Notice';
import EmptyState from '../components/EmptyState';

const money = (v) => `${Number(v || 0).toLocaleString()} ETB`;
const statusText = (v) => String(v || 'unknown').replaceAll('_', ' ');
const dateText = (v) => v ? new Date(v).toLocaleString() : '—';

function SellerPage({ title, description, endpoint, keyName, render, emptyTitle, emptyText, actions }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const { data } = await api.get(endpoint); setItems(data[keyName] || []); }
    catch (e) { setError(getApiError(e)); }
    finally { setLoading(false); }
  }, [endpoint, keyName]);
  useEffect(() => { load(); }, [load]);
  const act = async (fn, success) => {
    setError(''); setNotice('');
    try { await fn(); setNotice(success); await load(); }
    catch (e) { setError(getApiError(e)); }
  };
  return <div className="dashboard-page">
    <div className="dashboard-page-heading"><div><span className="eyebrow eyebrow-dark">SELLER WORKSPACE</span><h1>{title}</h1><p>{description}</p></div><button className="button button-outline button-small" onClick={load}><RefreshCw size={14}/> Refresh</button></div>
    {notice && <Notice type="success">{notice}</Notice>}{error && <Notice type="error">{error}</Notice>}
    {loading ? <Loading/> : items.length ? <div className="record-list">{items.map((item) => render(item, (fn, msg) => act(() => fn(item), msg)))}</div> : <EmptyState title={emptyTitle} text={emptyText}/>}
  </div>;
}
function Row({ icon: Icon=FileText, title, detail, status, children }) {
 return <article className="record-card"><div className="record-icon blue"><Icon/></div><div className="record-main"><strong>{title || 'Record'}</strong><p>{detail || '—'}</p><small className={`status-pill status-${String(status || 'unknown').replaceAll('_','-')}`}>{statusText(status)}</small>{children}</div></article>;
}
export function SellerPropertiesPage() {
 return <SellerPage title="My properties" description="Physical properties registered under your account." endpoint="/properties/mine" keyName="properties" emptyTitle="No properties yet" emptyText="Register your first property to start creating listings." render={(x)=> <Row icon={Home} title={x.propertyName} detail={[x.propertyType,x.address?.subCity,x.address?.city,x.address?.region].filter(Boolean).join(' · ')} status={x.status}/>}/>;
}
export function SellerListingsPage() {
 return <SellerPage title="My listings" description="Manage listing publication and review status." endpoint="/listings/mine" keyName="listings" emptyTitle="No listings yet" emptyText="Create a property and listing to begin." render={(x,act)=> <Row icon={Building2} title={x.title} detail={`${money(x.price)} · ${x.listingType || ''}`} status={x.status}><div className="record-actions">
 {x.status==='draft' && <button className="button button-primary button-small" onClick={()=>act(()=>api.post(`/listings/${x._id}/submit`),'Listing submitted for review.')}>Submit for review</button>}
 {['published','active'].includes(x.status) && <button className="button button-outline button-small" onClick={()=>act(()=>api.post(`/listings/${x._id}/pause`),'Listing paused.')}>Pause</button>}
 {['paused','rejected'].includes(x.status) && <button className="button button-primary button-small" onClick={()=>act(()=>api.post(`/listings/${x._id}/submit`),'Listing resubmitted.')}>Submit again</button>}
 <Link className="button button-outline button-small" to={`/listings/${x._id}`}>Preview</Link>
 </div></Row>}/>;
}
export function SellerInquiriesPage() {
 return <SellerPage title="Buyer inquiries" description="Respond to questions about properties you manage." endpoint="/inquiries/assigned" keyName="inquiries" emptyTitle="No assigned inquiries" emptyText="Buyer inquiries assigned to you will appear here." render={(x,act)=> <Row icon={MessageSquare} title={x.listingId?.title || x.inquiryNumber} detail={`${x.message || ''} · ${x.customerId?.fullName || x.customerName || 'Buyer'}`} status={x.status}><div className="record-actions">
 {['new','open'].includes(x.status) && <button className="button button-primary button-small" onClick={()=>act(()=>api.patch(`/inquiries/${x._id}/status`,{status:'contacted'}),'Inquiry marked as contacted.')}>Mark contacted</button>}
 {['new','contacted'].includes(x.status) && <button className="button button-outline button-small" onClick={()=>act(()=>api.patch(`/inquiries/${x._id}/status`,{status:'closed'}),'Inquiry closed.')}>Close</button>}
 </div></Row>}/>;
}
export function SellerViewingsPage() {
 return <SellerPage title="Viewing requests" description="Confirm, reschedule, or cancel requested property visits." endpoint="/viewings/assigned" keyName="viewings" emptyTitle="No viewing requests" emptyText="Viewing requests for your properties will appear here." render={(x,act)=> <Row icon={CalendarDays} title={x.listingId?.title || x.viewingNumber} detail={`${dateText(x.scheduledAt)} · ${x.customerNote || ''}`} status={x.status}><div className="record-actions">
 {x.status==='requested' && <button className="button button-primary button-small" onClick={()=>act(()=>api.patch(`/viewings/${x._id}/status`,{status:'confirmed'}),'Viewing confirmed.')}>Confirm</button>}
 {['requested','confirmed','rescheduled'].includes(x.status) && <button className="button button-outline button-small" onClick={()=>act(()=>api.patch(`/viewings/${x._id}/status`,{status:'cancelled',cancellationReason:'Cancelled by property contact'}),'Viewing cancelled.')}>Cancel</button>}
 </div></Row>}/>;
}
export function SellerOffersPage() {
 const [counter,setCounter] = useState({});
 return <SellerPage title="Offers received" description="Review buyer offers and negotiate directly." endpoint="/offers/received" keyName="offers" emptyTitle="No offers received" emptyText="Offers from interested buyers will appear here." render={(x,act)=> <Row icon={Handshake} title={x.listingId?.title || x.offerNumber} detail={`${money(x.amount)} · ${x.buyerId?.fullName || 'Buyer'} · Expires ${dateText(x.expiresAt)}`} status={x.status}><div className="record-actions">
 {['submitted','countered'].includes(x.status) && <><button className="button button-primary button-small" onClick={()=>act(()=>api.patch(`/offers/${x._id}/decision`,{decision:'accept',message:'Accepted by seller'}),'Offer accepted.')}>Accept</button><button className="button button-outline button-small" onClick={()=>act(()=>api.patch(`/offers/${x._id}/decision`,{decision:'reject',message:'Rejected by seller'}),'Offer rejected.')}>Reject</button></>}
 </div></Row>}/>;
}
export function SellerTransactionsPage() {
 return <SellerPage title="Seller transactions" description="Track accepted offers, contracts, and deal completion." endpoint="/deals/mine" keyName="deals" emptyTitle="No transactions yet" emptyText="Deals created from accepted offers will appear here." render={(x)=> <Row icon={FileText} title={x.dealNumber} detail={`${money(x.agreedAmount)} · ${x.listingId?.title || x.listingType || ''}`} status={x.status}></Row>}/>;
}
