import { useEffect, useState } from 'react';
import { ArrowLeft, Bath, BedDouble, Check, Heart, MapPin, Maximize2, Send, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import api, { getApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import Loading from '../components/Loading';
import Notice from '../components/Notice';

const money = (value) => new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(Number(value || 0));
const tomorrowDate = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

export default function ListingDetailPage() {
  const { listingId } = useParams();
  const { user, isAuthenticated } = useAuth();
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({ customerName: '', customerEmail: '', customerPhone: '', message: '', contactPreference: 'phone' });
  const [sending, setSending] = useState(false);
  const [sentInquiry, setSentInquiry] = useState(null);
  const [sentInquiryAuthenticated, setSentInquiryAuthenticated] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [offerMoveInDate, setOfferMoveInDate] = useState('');
  const [offerLeaseDuration, setOfferLeaseDuration] = useState('12');
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerNotice, setOfferNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get(`/listings/${listingId}`)
      .then(({ data }) => { if (active) setListing(data.listing); })
      .catch((err) => { if (active) setError(getApiError(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [listingId]);

  useEffect(() => {
    if (!isAuthenticated) { setFavorite(false); return; }
    api.get(`/favorites/check/${listingId}`).then(({ data }) => setFavorite(Boolean(data.isFavorite))).catch(() => {});
  }, [listingId, isAuthenticated]);

  useEffect(() => {
    if (user) setForm((current) => ({ ...current, customerName: user.fullName || '', customerEmail: user.email || '', customerPhone: user.phone || '' }));
  }, [user]);

  const toggleFavorite = async () => {
    if (!isAuthenticated) { setMessage('Sign in to save properties to your favorites.'); return; }
    try {
      if (favorite) { await api.delete(`/favorites/${listingId}`); setFavorite(false); }
      else { await api.post(`/favorites/${listingId}`); setFavorite(true); }
      setMessage(favorite ? 'Removed from your saved properties.' : 'Added to your saved properties.');
    } catch (err) { setMessage(getApiError(err)); }
  };

  const submitInquiry = async (event) => {
    event.preventDefault();
    setSending(true);
    setMessage('');
    setSentInquiry(null);
    try {
      const inquiryType = listing.listingType === 'rent' ? 'rental' : 'purchase';
      const { data } = await api.post('/inquiries', { ...form, listingId, inquiryType, source: 'marketplace' });
      setSentInquiry(data.inquiry);
      setSentInquiryAuthenticated(Boolean(isAuthenticated && user?.roles?.includes('buyer')));
      let conversationNote = '';
      if (isAuthenticated && data.inquiry?._id) {
        try {
          await api.post(`/conversations/from-inquiry/${data.inquiry._id}`);
          conversationNote = ' A conversation is now available in your Messages workspace.';
        } catch {
          // Inquiry creation remains successful even if a conversation cannot be created yet.
        }
      }
      setMessage(`Your inquiry has been sent. Reference: ${data.inquiry?.inquiryNumber || 'created successfully'}.${conversationNote}`);
      setForm((current) => ({ ...current, message: '' }));
    } catch (err) { setMessage(getApiError(err)); }
    finally { setSending(false); }
  };

  const submitOffer = async (event) => {
    event.preventDefault();
    if (!isAuthenticated || !user?.roles?.includes('buyer')) {
      setOfferNotice('Sign in with an account that has the buyer role to submit an offer.');
      return;
    }
    if (!sentInquiry?._id || !sentInquiry?.requesterUserId) {
      setOfferNotice('Submit a new inquiry while signed in. Offers must reference an inquiry linked to your buyer account.');
      return;
    }
    const payload = {
      listingId,
      inquiryId: sentInquiry._id,
      amount: Number(offerAmount),
      message: offerMessage.trim(),
    };
    if (listing.listingType === 'rent') {
      if (!offerMoveInDate) { setOfferNotice('Choose a proposed move-in date for your rental offer.'); return; }
      payload.proposedMoveInDate = new Date(`${offerMoveInDate}T12:00:00`).toISOString();
      payload.leaseDurationMonths = Number(offerLeaseDuration);
    }
    setOfferBusy(true);
    setOfferNotice('');
    try {
      await api.post('/offers', payload);
      setOfferNotice('Your offer has been submitted. You can follow the response and negotiation from your dashboard.');
      setOfferAmount('');
      setOfferMessage('');
      setOfferMoveInDate('');
    } catch (err) { setOfferNotice(getApiError(err)); }
    finally { setOfferBusy(false); }
  };

  if (loading) return <div className="container page-section"><Loading label="Loading property details…" /></div>;
  if (error || !listing) return <div className="container page-section"><Notice type="error">{error || 'Listing not found.'}</Notice><Link to="/listings" className="text-link"><ArrowLeft size={16} /> Back to listings</Link></div>;

  const property = listing.propertyId || {};
  const address = property.address || {};
  const location = [address.subCity, address.city, address.region].filter(Boolean).join(', ');
  const images = property.media || [];
  const mainImage = images.find((item) => item.isPrimary)?.url || images[0]?.url;
  const canSubmitBuyerOffer = isAuthenticated && user?.roles?.includes('buyer');
  const inquiryBelongsToAccount = Boolean(isAuthenticated && sentInquiryAuthenticated && sentInquiry?._id);

  return <div className="container page-section detail-page">
    <Link to="/listings" className="back-link"><ArrowLeft size={16} /> Back to properties</Link>
    <div className="detail-heading">
      <div><span className="eyebrow eyebrow-dark">{listing.listingType === 'rent' ? 'PROPERTY FOR RENT' : 'PROPERTY FOR SALE'}</span><h1>{listing.title}</h1><p><MapPin size={16} /> {location || 'Location not provided'}</p></div>
      <div className="detail-price">{money(listing.price)} <small>ETB{listing.listingType === 'rent' ? ` / ${listing.rentPeriod || 'month'}` : ''}</small><button className={`button ${favorite ? 'button-soft' : 'button-outline'} favorite-detail`} onClick={toggleFavorite}><Heart size={16} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? 'Saved' : 'Save property'}</button></div>
    </div>
    {message && <Notice type={message.includes('sent') || message.includes('Added') || message.includes('Removed') ? 'success' : 'info'}>{message}</Notice>}
    <div className="detail-grid">
      <div className="detail-main">
        <div className="detail-image">{mainImage ? <img src={mainImage} alt={property.propertyName || listing.title} /> : <div className="image-placeholder image-placeholder-large"><span>ESTATE EASE</span><strong>{property.propertyType || 'Property'}</strong></div>}</div>
        <div className="detail-stat-row"><div><BedDouble /><strong>{property.details?.bedrooms ?? '—'}</strong><span>Bedrooms</span></div><div><Bath /><strong>{property.details?.bathrooms ?? '—'}</strong><span>Bathrooms</span></div><div><Maximize2 /><strong>{property.details?.areaSqm ?? '—'}</strong><span>Square metres</span></div><div><ShieldCheck /><strong>{listing.negotiable ? 'Yes' : 'No'}</strong><span>Negotiable</span></div></div>
        <section className="content-card"><h2>About this property</h2><p className="detail-description">{listing.description}</p><div className="detail-meta"><div><span>Property name</span><strong>{property.propertyName || '—'}</strong></div><div><span>Property type</span><strong>{property.propertyType || '—'}</strong></div><div><span>Listing reference</span><strong>{listing.listingNumber || '—'}</strong></div><div><span>Property reference</span><strong>{property.propertyCode || '—'}</strong></div></div></section>
        {images.length > 1 && <section className="content-card"><h2>More photos</h2><div className="gallery-grid">{images.map((item, index) => <img key={`${item.url}-${index}`} src={item.url} alt={item.caption || `Property image ${index + 1}`} loading="lazy" />)}</div></section>}
      </div>
      <aside className="detail-sidebar">
        <div className="content-card contact-card">
          <span className="eyebrow eyebrow-dark">INTERESTED IN THIS PROPERTY?</span><h2>Start a conversation</h2><p>Send a question to the property contact. You can request a viewing after your inquiry is received.</p>
          <form className="stack-form" onSubmit={submitInquiry}>
            {!isAuthenticated && <><label className="form-label">Your name<input required minLength="2" value={form.customerName} onChange={(event) => setForm({ ...form, customerName: event.target.value })} /></label><label className="form-label">Email<input required type="email" value={form.customerEmail} onChange={(event) => setForm({ ...form, customerEmail: event.target.value })} /></label><label className="form-label">Phone<input required value={form.customerPhone} onChange={(event) => setForm({ ...form, customerPhone: event.target.value })} /></label></>}
            {isAuthenticated && <div className="signed-in-note"><Check size={15} /> Sending as {user.fullName}</div>}
            {isAuthenticated && !user.phone && <label className="form-label">Phone<input required value={form.customerPhone} onChange={(event) => setForm({ ...form, customerPhone: event.target.value })} placeholder="Add a contact phone number" /></label>}
            <label className="form-label">Your message<textarea required minLength="10" maxLength="2500" rows="4" placeholder="Tell the property contact what you would like to know…" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} /></label>
            <label className="form-label">Preferred contact<select value={form.contactPreference} onChange={(event) => setForm({ ...form, contactPreference: event.target.value })}><option value="phone">Phone</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select></label>
            <button className="button button-primary button-full" disabled={sending}>{sending ? 'Sending…' : 'Send inquiry'} <Send size={16} /></button>
          </form>
        </div>
        <div className="content-card offer-card">
          <h2>{listing.listingType === 'rent' ? 'Make a rental offer' : 'Make an offer'}</h2>
          <p>Submit an inquiry first. Your offer must be linked to an inquiry submitted while signed in to your buyer account.</p>
          {!isAuthenticated && <div className="buyer-offer-gate"><p>Sign in with a buyer account, then submit an inquiry to make an offer.</p><Link to="/login" className="button button-outline button-full">Sign in to continue</Link></div>}
          {isAuthenticated && !canSubmitBuyerOffer && <Notice type="warning">Your account needs the buyer role to submit offers.</Notice>}
          {canSubmitBuyerOffer && !sentInquiry && <div className="muted-small">Send an inquiry above. Once it is created under your account, the offer form will become available.</div>}
          {canSubmitBuyerOffer && sentInquiry && !inquiryBelongsToAccount && <div className="buyer-offer-gate"><Notice type="info">This inquiry was submitted as a guest and is not linked to your account. Submit a new inquiry while signed in before making an offer.</Notice></div>}
          {canSubmitBuyerOffer && sentInquiry && inquiryBelongsToAccount && (
            <form className="stack-form" onSubmit={submitOffer}>
              <label className="form-label">{listing.listingType === 'rent' ? 'Your monthly / period offer (ETB)' : 'Your offer (ETB)'}<input type="number" min="1" required value={offerAmount} onChange={(event) => setOfferAmount(event.target.value)} /></label>
              {listing.listingType === 'rent' && <>
                <label className="form-label">Proposed move-in date<input required type="date" min={tomorrowDate()} value={offerMoveInDate} onChange={(event) => setOfferMoveInDate(event.target.value)} /></label>
                <label className="form-label">Lease duration<select value={offerLeaseDuration} onChange={(event) => setOfferLeaseDuration(event.target.value)}><option value="3">3 months</option><option value="6">6 months</option><option value="12">12 months</option><option value="18">18 months</option><option value="24">24 months</option><option value="36">36 months</option></select></label>
              </>}
              <label className="form-label">Message<textarea rows="3" maxLength="1500" value={offerMessage} onChange={(event) => setOfferMessage(event.target.value)} placeholder="Add a note with your offer" /></label>
              <button className="button button-outline button-full" disabled={offerBusy}>{offerBusy ? 'Submitting…' : 'Submit offer'}</button>
            </form>
          )}
          {offerNotice && <Notice type="info">{offerNotice}</Notice>}
        </div>
      </aside>
    </div>
  </div>;
}
