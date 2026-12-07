import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, ArrowUpRight, CalendarClock, CheckCircle2, Clock3, FileText,
  Handshake, MapPin, MessageSquare, RefreshCw, Send, ShieldCheck, XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { getApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import Loading from '../components/Loading';
import Notice from '../components/Notice';
import EmptyState from '../components/EmptyState';

const money = (value, currency = 'ETB') => `${new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(Number(value || 0))} ${currency}`;
const dateTime = (value) => value ? new Date(value).toLocaleString() : 'Not scheduled';
const dateOnly = (value) => value ? new Date(value).toLocaleDateString() : '—';
const statusClass = (value) => String(value || 'unknown').toLowerCase().replaceAll('_', '-').replaceAll(' ', '-');
const listingTitle = (item) => item?.listingId?.title || item?.listingId?.listingNumber || item?.inquiryNumber || item?.offerNumber || 'Property request';
const getId = (value) => (value && typeof value === 'object' ? value._id : value);

function PageHeading({ eyebrow = 'BUYER WORKSPACE', title, description, action }) {
  return (
    <div className="dashboard-page-heading buyer-page-heading">
      <div>
        <span className="eyebrow eyebrow-dark">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function StatusPill({ value }) {
  return <span className={`status-pill status-${statusClass(value)}`}>{String(value || 'unknown').replaceAll('_', ' ')}</span>;
}

function PropertyLine({ listing, property }) {
  const address = property?.address || {};
  const location = [address.subCity, address.city, address.region].filter(Boolean).join(', ');
  return (
    <div className="buyer-property-line">
      <div className="buyer-property-icon"><MapPin size={17} /></div>
      <div>
        <strong>{listing?.title || property?.propertyName || 'Property listing'}</strong>
        <small>{location || 'Location not provided'}</small>
      </div>
      {listing?._id && <Link className="text-link" to={`/listings/${listing._id}`}>View <ArrowUpRight size={14} /></Link>}
    </div>
  );
}

function localDateTimeMinimum() {
  const date = new Date(Date.now() + 10 * 60 * 1000);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60 * 1000).toISOString().slice(0, 16);
}

export function BuyerInquiriesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('all');
  const [scheduleFor, setScheduleFor] = useState(null);
  const [schedule, setSchedule] = useState({ scheduledAt: '', durationMinutes: 45, customerNote: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = filter === 'all' ? {} : { status: filter };
      const { data } = await api.get('/inquiries/mine', { params });
      setItems(data.inquiries || []);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const openSchedule = (inquiry) => {
    setScheduleFor(inquiry);
    setSchedule({ scheduledAt: localDateTimeMinimum(), durationMinutes: 45, customerNote: '' });
    setNotice('');
  };

  const requestViewing = async (event) => {
    event.preventDefault();
    if (!scheduleFor?._id) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.post('/viewings', {
        inquiryId: scheduleFor._id,
        scheduledAt: new Date(schedule.scheduledAt).toISOString(),
        durationMinutes: Number(schedule.durationMinutes),
        customerNote: schedule.customerNote.trim(),
      });
      setNotice('Viewing request sent. The property contact must confirm the appointment.');
      setScheduleFor(null);
      await load();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dashboard-page">
      <PageHeading
        title="My inquiries"
        description="Track the questions you have sent to property owners and agents."
        action={<button className="button button-outline button-small" onClick={load}><RefreshCw size={14} /> Refresh</button>}
      />
      {notice && <Notice type="success">{notice}</Notice>}
      {error && <Notice type="error">{error}</Notice>}
      <div className="buyer-toolbar">
        <label className="buyer-filter-label">Status
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All inquiries</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="viewing_scheduled">Viewing scheduled</option>
            <option value="offer_submitted">Offer submitted</option>
            <option value="converted">Converted</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <span className="buyer-result-count">{items.length} record{items.length === 1 ? '' : 's'}</span>
      </div>
      {loading ? <Loading label="Loading your inquiries…" /> : items.length ? (
        <div className="buyer-card-list">
          {items.map((item) => {
            const canSchedule = !['closed', 'spam', 'converted'].includes(item.status);
            return (
              <article className="buyer-record-card" key={item._id}>
                <div className="buyer-record-top">
                  <div className="buyer-record-icon"><MessageSquare size={18} /></div>
                  <div className="buyer-record-main">
                    <div className="buyer-record-title-row"><h3>{listingTitle(item)}</h3><StatusPill value={item.status} /></div>
                    <p>{item.message}</p>
                    <small>Reference {item.inquiryNumber || item._id} · Sent {dateOnly(item.createdAt)}</small>
                  </div>
                </div>
                <PropertyLine listing={item.listingId} property={item.propertyId} />
                <div className="buyer-record-actions">
                  {canSchedule && <button className="button button-primary button-small" onClick={() => openSchedule(item)}><CalendarClock size={14} /> Request a viewing</button>}
                  {item.listingId?._id && <Link className="button button-outline button-small" to={`/listings/${item.listingId._id}`}>Open property</Link>}
                </div>
              </article>
            );
          })}
        </div>
      ) : <EmptyState title="No inquiries yet" text="When you contact a property owner or agent, your inquiry and its progress will appear here." />}

      {scheduleFor && (
        <div className="buyer-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setScheduleFor(null); }}>
          <section className="buyer-modal" role="dialog" aria-modal="true" aria-labelledby="viewing-modal-title">
            <div className="buyer-modal-heading"><div><span className="eyebrow eyebrow-dark">PROPERTY APPOINTMENT</span><h2 id="viewing-modal-title">Request a viewing</h2><p>{listingTitle(scheduleFor)}</p></div><button className="icon-button" onClick={() => setScheduleFor(null)} aria-label="Close">×</button></div>
            <form className="stack-form" onSubmit={requestViewing}>
              <label className="form-label">Preferred date and time<input required type="datetime-local" min={localDateTimeMinimum()} value={schedule.scheduledAt} onChange={(event) => setSchedule({ ...schedule, scheduledAt: event.target.value })} /></label>
              <label className="form-label">Duration<select value={schedule.durationMinutes} onChange={(event) => setSchedule({ ...schedule, durationMinutes: event.target.value })}><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option><option value="120">2 hours</option></select></label>
              <label className="form-label">Note for the property contact<textarea rows="3" maxLength="1200" value={schedule.customerNote} onChange={(event) => setSchedule({ ...schedule, customerNote: event.target.value })} placeholder="Share any scheduling preference or question." /></label>
              <p className="buyer-form-note">Your request is not confirmed until the property contact accepts it.</p>
              <div className="buyer-modal-actions"><button type="button" className="button button-outline" onClick={() => setScheduleFor(null)}>Cancel</button><button className="button button-primary" disabled={saving}>{saving ? 'Sending request…' : 'Send viewing request'}</button></div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export function BuyerViewingsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/viewings/mine');
      setItems(data.viewings || []);
    } catch (err) { setError(getApiError(err)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const cancel = async (viewing) => {
    if (!window.confirm(`Cancel viewing ${viewing.viewingNumber || ''}?`)) return;
    setBusyId(viewing._id);
    setError('');
    setNotice('');
    try {
      await api.patch(`/viewings/${viewing._id}/status`, {
        status: 'cancelled',
        cancellationReason: 'Cancelled by customer from the Estate Ease dashboard',
      });
      setNotice('Viewing request cancelled.');
      await load();
    } catch (err) { setError(getApiError(err)); }
    finally { setBusyId(''); }
  };

  return (
    <div className="dashboard-page">
      <PageHeading title="Property viewings" description="See requested appointments and manage your upcoming property visits." action={<button className="button button-outline button-small" onClick={load}><RefreshCw size={14} /> Refresh</button>} />
      {notice && <Notice type="success">{notice}</Notice>}
      {error && <Notice type="error">{error}</Notice>}
      {loading ? <Loading label="Loading your viewings…" /> : items.length ? (
        <div className="buyer-card-list">
          {items.map((item) => {
            const canCancel = ['requested', 'confirmed', 'rescheduled'].includes(item.status);
            return (
              <article className="buyer-record-card" key={item._id}>
                <div className="buyer-record-top">
                  <div className="buyer-record-icon buyer-record-icon-amber"><CalendarClock size={18} /></div>
                  <div className="buyer-record-main">
                    <div className="buyer-record-title-row"><h3>{listingTitle(item)}</h3><StatusPill value={item.status} /></div>
                    <p className="buyer-appointment-time"><Clock3 size={15} /> {dateTime(item.scheduledAt)} · {item.durationMinutes || 30} minutes</p>
                    <small>Viewing reference {item.viewingNumber || item._id}</small>
                  </div>
                </div>
                <PropertyLine listing={item.listingId} property={item.propertyId} />
                {item.staffNote && <div className="buyer-inline-note"><strong>Property contact note</strong><p>{item.staffNote}</p></div>}
                {item.customerNote && <div className="buyer-inline-note"><strong>Your note</strong><p>{item.customerNote}</p></div>}
                <div className="buyer-record-actions">
                  {canCancel && <button className="button button-outline button-small buyer-danger-button" disabled={busyId === item._id} onClick={() => cancel(item)}><XCircle size={14} /> {busyId === item._id ? 'Cancelling…' : 'Cancel viewing'}</button>}
                  {item.listingId?._id && <Link className="button button-outline button-small" to={`/listings/${item.listingId._id}`}>Open property</Link>}
                </div>
              </article>
            );
          })}
        </div>
      ) : <EmptyState title="No viewings scheduled" text="Submit an inquiry on a property, then request a viewing from your inquiries page." />}
    </div>
  );
}

export function BuyerOffersPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [counterForms, setCounterForms] = useState({});
  const [busyId, setBusyId] = useState('');
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = filter === 'all' ? {} : { status: filter };
      const { data } = await api.get('/offers/mine', { params });
      setItems(data.offers || []);
    } catch (err) { setError(getApiError(err)); }
    finally { setLoading(false); }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const updateOffer = async (offer, action, payload = {}) => {
    setBusyId(offer._id);
    setError('');
    setNotice('');
    try {
      if (action === 'withdraw') {
        await api.post(`/offers/${offer._id}/withdraw`, { message: payload.message || 'Withdrawn by buyer from dashboard' });
        setNotice('Your offer has been withdrawn.');
      } else if (action === 'decision') {
        await api.patch(`/offers/${offer._id}/decision`, payload);
        setNotice(payload.decision === 'accept' ? 'Counter-offer accepted.' : 'Offer rejected.');
      } else if (action === 'counter') {
        await api.post(`/offers/${offer._id}/counter`, payload);
        setNotice('Your counter-offer has been sent.');
      }
      setCounterForms((current) => ({ ...current, [offer._id]: { amount: '', message: '' } }));
      setExpandedId('');
      await load();
    } catch (err) { setError(getApiError(err)); }
    finally { setBusyId(''); }
  };

  const canRespond = (offer) => ['submitted', 'countered'].includes(offer.status) && offer.lastActionSide === 'seller';
  const canWithdraw = (offer) => ['submitted', 'countered'].includes(offer.status);

  return (
    <div className="dashboard-page">
      <PageHeading title="My offers" description="Review offer responses, negotiate, and follow each offer's status." action={<button className="button button-outline button-small" onClick={load}><RefreshCw size={14} /> Refresh</button>} />
      {notice && <Notice type="success">{notice}</Notice>}
      {error && <Notice type="error">{error}</Notice>}
      <div className="buyer-toolbar">
        <label className="buyer-filter-label">Status<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All offers</option><option value="submitted">Submitted</option><option value="countered">Countered</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option><option value="withdrawn">Withdrawn</option><option value="expired">Expired</option></select></label>
        <span className="buyer-result-count">{items.length} offer{items.length === 1 ? '' : 's'}</span>
      </div>
      {loading ? <Loading label="Loading your offers…" /> : items.length ? (
        <div className="buyer-card-list">
          {items.map((offer) => {
            const form = counterForms[offer._id] || { amount: '', message: '' };
            const history = offer.negotiationHistory || [];
            const expanded = expandedId === offer._id;
            return (
              <article className="buyer-record-card" key={offer._id}>
                <div className="buyer-record-top">
                  <div className="buyer-record-icon buyer-record-icon-violet"><Handshake size={18} /></div>
                  <div className="buyer-record-main">
                    <div className="buyer-record-title-row"><h3>{listingTitle(offer)}</h3><StatusPill value={offer.status} /></div>
                    <p className="buyer-amount-line">{money(offer.amount, offer.currency)}{offer.listingType === 'rent' ? ` / ${offer.rentPeriod || 'month'}` : ''}</p>
                    <small>Offer {offer.offerNumber || offer._id} · Expires {dateTime(offer.expiresAt)}</small>
                  </div>
                </div>
                <PropertyLine listing={offer.listingId} property={offer.propertyId} />
                {offer.status === 'submitted' && offer.lastActionSide === 'buyer' && <div className="buyer-waiting-note"><Clock3 size={15} /> Waiting for the seller or agent to respond.</div>}
                {canRespond(offer) && <div className="buyer-action-callout"><AlertCircle size={16} /><span>The seller has responded. You can accept, reject, or make another counter-offer.</span></div>}
                <div className="buyer-record-actions">
                  <button className="button button-outline button-small" onClick={() => setExpandedId(expanded ? '' : offer._id)}>{expanded ? 'Hide negotiation' : 'View negotiation'}</button>
                  {canRespond(offer) && <button className="button button-primary button-small" onClick={() => setExpandedId(expanded ? '' : offer._id)}>Respond</button>}
                  {canWithdraw(offer) && <button className="button button-outline button-small buyer-danger-button" disabled={busyId === offer._id} onClick={() => { if (window.confirm('Withdraw this offer?')) updateOffer(offer, 'withdraw'); }}>Withdraw</button>}
                </div>
                {expanded && (
                  <div className="buyer-negotiation-panel">
                    <h4>Negotiation history</h4>
                    {history.length ? <div className="buyer-timeline">{history.map((entry, index) => <div className="buyer-timeline-item" key={`${entry.action}-${entry.createdAt || index}`}><span className="buyer-timeline-dot" /><div><strong>{String(entry.action || 'update').replaceAll('_', ' ')}</strong><small>{entry.actorUserId?.fullName || (entry.actorSide === 'system' ? 'System' : entry.actorSide === 'buyer' ? 'You' : 'Property contact')} · {dateTime(entry.createdAt)}</small>{entry.amount != null && <p>{money(entry.amount, offer.currency)}</p>}{entry.message && <p>{entry.message}</p>}</div></div>)}</div> : <p className="muted-small">No negotiation activity has been recorded.</p>}
                    {canRespond(offer) && (
                      <div className="buyer-counter-box">
                        <h4>Respond to the seller</h4>
                        <div className="buyer-inline-actions">
                          <button className="button button-primary button-small" disabled={busyId === offer._id} onClick={() => updateOffer(offer, 'decision', { decision: 'accept', message: 'Accepted by buyer from dashboard' })}><CheckCircle2 size={14} /> Accept</button>
                          <button className="button button-outline button-small buyer-danger-button" disabled={busyId === offer._id} onClick={() => { if (window.confirm('Reject this offer? This cannot be undone.')) updateOffer(offer, 'decision', { decision: 'reject', message: 'Rejected by buyer from dashboard' }); }}><XCircle size={14} /> Reject</button>
                        </div>
                        <form className="buyer-counter-form" onSubmit={(event) => { event.preventDefault(); updateOffer(offer, 'counter', { amount: Number(form.amount), message: form.message }); }}>
                          <label className="form-label">Your counter-offer (ETB)<input type="number" min="1" required value={form.amount} onChange={(event) => setCounterForms((current) => ({ ...current, [offer._id]: { ...form, amount: event.target.value } }))} /></label>
                          <label className="form-label">Message<textarea rows="2" maxLength="1500" value={form.message} onChange={(event) => setCounterForms((current) => ({ ...current, [offer._id]: { ...form, message: event.target.value } }))} placeholder="Explain your proposed amount." /></label>
                          <button className="button button-outline button-small" disabled={busyId === offer._id || Number(form.amount) <= 0}>{busyId === offer._id ? 'Sending…' : 'Send counter-offer'}</button>
                        </form>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : <EmptyState title="No offers yet" text="When you submit an offer for a property, you can track and negotiate it here." />}
    </div>
  );
}

export function BuyerDealsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [contract, setContract] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [contractLoading, setContractLoading] = useState(false);
  const [signNote, setSignNote] = useState('I have reviewed and acknowledge the agreement terms.');
  const [signConfirmed, setSignConfirmed] = useState(false);
  const [signing, setSigning] = useState(false);
  const [notice, setNotice] = useState('');

  const loadDeals = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/deals/mine');
      setItems(data.deals || []);
    } catch (err) { setError(getApiError(err)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadDeals(); }, [loadDeals]);

  const loadDealDetail = async (id) => {
    setSelectedId(id);
    setDetail(null);
    setContract(null);
    setDetailLoading(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.get(`/deals/${id}`);
      setDetail(data.deal);
      const latestContract = data.contracts?.[0];
      if (latestContract?._id) await loadContract(latestContract._id);
    } catch (err) { setError(getApiError(err)); }
    finally { setDetailLoading(false); }
  };

  const loadContract = async (contractId) => {
    setContractLoading(true);
    try {
      const { data } = await api.get(`/contracts/${contractId}`);
      setContract(data.contract);
      setSignConfirmed(false);
    } catch (err) { setError(getApiError(err)); }
    finally { setContractLoading(false); }
  };

  const buyerParty = useMemo(() => {
    if (!contract || !user?._id) return null;
    return (contract.parties || []).find((party) => party.role === 'buyer' && String(getId(party.userId)) === String(user._id));
  }, [contract, user?._id]);

  const canAcknowledge = Boolean(
    buyerParty && !buyerParty.signedAt && ['awaiting_signatures', 'partially_signed'].includes(contract?.status)
  );

  const signContract = async () => {
    if (!contract?._id || !signConfirmed) return;
    setSigning(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.post(`/contracts/${contract._id}/sign`, {
        confirmation: true,
        note: signNote.trim(),
      });
      setNotice(data.message || 'Your acknowledgement has been recorded.');
      await loadContract(contract._id);
      if (selectedId) {
        const refreshed = await api.get(`/deals/${selectedId}`);
        setDetail(refreshed.data.deal);
        setItems((current) => current.map((item) => item._id === selectedId ? refreshed.data.deal : item));
      }
      setSignConfirmed(false);
    } catch (err) { setError(getApiError(err)); }
    finally { setSigning(false); }
  };

  return (
    <div className="dashboard-page">
      <PageHeading title="My transactions" description="Follow accepted offers, contract progress, and transaction milestones." action={<button className="button button-outline button-small" onClick={loadDeals}><RefreshCw size={14} /> Refresh</button>} />
      {notice && <Notice type="success">{notice}</Notice>}
      {error && <Notice type="error">{error}</Notice>}
      {loading ? <Loading label="Loading your transactions…" /> : (
        <div className="buyer-deals-layout">
          <div className="buyer-deal-list">
            {items.length ? items.map((deal) => (
              <button type="button" className={`buyer-deal-option ${selectedId === deal._id ? 'selected' : ''}`} key={deal._id} onClick={() => loadDealDetail(deal._id)}>
                <div className="buyer-deal-option-top"><strong>{deal.dealNumber || 'Transaction'}</strong><StatusPill value={deal.status} /></div>
                <span>{deal.listingId?.title || deal.propertyId?.propertyName || deal.listingType || 'Property transaction'}</span>
                <b>{money(deal.agreedAmount, deal.currency)}</b>
                <small>Created {dateOnly(deal.createdAt)}</small>
              </button>
            )) : <EmptyState title="No transactions yet" text="When an offer is accepted and converted into a deal, it will appear here." />}
          </div>
          <section className="buyer-deal-detail">
            {!selectedId ? <EmptyState title="Select a transaction" text="Choose a transaction to review its status, history, and contract." />
              : detailLoading ? <Loading label="Loading transaction details…" />
                : detail ? (
                  <>
                    <div className="buyer-detail-heading"><div><span className="eyebrow eyebrow-dark">TRANSACTION DETAILS</span><h2>{detail.dealNumber}</h2><p>{detail.listingId?.title || detail.propertyId?.propertyName || 'Property transaction'}</p></div><StatusPill value={detail.status} /></div>
                    <div className="buyer-deal-facts">
                      <div><span>Agreed amount</span><strong>{money(detail.agreedAmount, detail.currency)}</strong></div>
                      <div><span>Transaction type</span><strong>{detail.listingType === 'rent' ? 'Rental' : 'Sale'}</strong></div>
                      <div><span>Other party</span><strong>{detail.sellerUserId?.fullName || 'Property contact'}</strong></div>
                      <div><span>Created</span><strong>{dateOnly(detail.createdAt)}</strong></div>
                    </div>
                    <div className="buyer-timeline-section"><h3>Transaction progress</h3>
                      {(detail.statusHistory || []).map((entry, index) => <div className="buyer-timeline-item" key={`${entry.status}-${index}`}><span className="buyer-timeline-dot" /><div><strong>{String(entry.status).replaceAll('_', ' ')}</strong><small>{dateTime(entry.changedAt)} · {entry.changedBy?.fullName || 'System'}</small>{entry.note && <p>{entry.note}</p>}</div></div>)}
                    </div>
                    <div className="buyer-contract-section"><div className="buyer-section-heading"><h3>Contract</h3><span>{detail.contracts?.length || 0} record(s)</span></div>
                      {contractLoading ? <Loading label="Loading contract…" /> : contract ? (
                        <div className="buyer-contract-card">
                          <div className="buyer-contract-top"><div className="buyer-record-icon buyer-record-icon-violet"><FileText size={18} /></div><div><strong>{contract.title || contract.contractNumber}</strong><small>{contract.contractNumber} · {contract.contractType?.replaceAll('_', ' ')}</small></div><StatusPill value={contract.status} /></div>
                          <div className="buyer-contract-terms"><strong>Agreement summary</strong><p>{contract.termsSummary || 'No terms summary was provided.'}</p></div>
                          <div className="buyer-contract-parties">
                            {(contract.parties || []).map((party) => <div key={party.role}><span>{party.role}</span><strong>{party.name || party.userId?.fullName || 'Party'}</strong><StatusPill value={party.signedAt ? 'signed' : 'pending'} /></div>)}
                          </div>
                          {contract.documentUrl && <a className="text-link" href={contract.documentUrl} target="_blank" rel="noreferrer">View contract document <ArrowUpRight size={14} /></a>}
                          {canAcknowledge && (
                            <div className="buyer-sign-box">
                              <div className="buyer-sign-warning"><ShieldCheck size={17} /><p>Review the agreement terms and the accepted offer amount carefully before acknowledging. This endpoint records an in-platform acknowledgement; it is not a certified electronic signature.</p></div>
                              <label className="form-label">Acknowledgement note<textarea rows="2" maxLength="1000" value={signNote} onChange={(event) => setSignNote(event.target.value)} /></label>
                              <label className="buyer-confirm-line"><input type="checkbox" checked={signConfirmed} onChange={(event) => setSignConfirmed(event.target.checked)} /> I have reviewed the terms shown above and wish to record my acknowledgement.</label>
                              <button className="button button-primary button-small" disabled={!signConfirmed || signing} onClick={signContract}>{signing ? 'Recording…' : 'Acknowledge contract'}</button>
                            </div>
                          )}
                          {buyerParty?.signedAt && <div className="buyer-signed-note"><CheckCircle2 size={16} /> Your acknowledgement was recorded on {dateTime(buyerParty.signedAt)}.</div>}
                        </div>
                      ) : <EmptyState title="No contract available" text="The seller or authorized property contact will prepare the contract after the accepted offer." />}
                    </div>
                    {detail.status === 'completed' && <div className="buyer-complete-note"><CheckCircle2 size={17} /><div><strong>Transaction marked completed</strong><p>{detail.completionNote || 'The seller recorded the transaction as completed.'}</p></div></div>}
                    {detail.status === 'disputed' && <Notice type="warning">This transaction is under dispute review. Contact the platform administrator for assistance.</Notice>}
                  </>
                ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
