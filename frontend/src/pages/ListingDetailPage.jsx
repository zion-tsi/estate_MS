import { useEffect, useState } from 'react';
import { ArrowLeft, Bath, BedDouble, Check, Heart, MapPin, Maximize2, Send, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import api, { getApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import Loading from '../components/Loading';
import Notice from '../components/Notice';

const money = (value) => new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(Number(value || 0));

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
  const [offerAmount, setOfferAmount] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerNotice, setOfferNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api.get(`/listings/${listingId}`)
      .then(({ data }) => { if (active) setListing(data.listing); })
      .catch((err) => { if (active) setError(getApiError(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [listingId]);

  useEffect(() => {
    if (!isAuthenticated) return;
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
    event.preventDefault(); setSending(true); setMessage('');
    try {
      const inquiryType = listing.listingType === 'rent' ? 'rental' : 'purchase';
      const { data } = await api.post('/inquiries', { ...form, listingId, inquiryType, source: 'marketplace' });
      setSentInquiry(data.inquiry);
      let conversationNote = '';
      if (isAuthenticated && data.inquiry?._id) {
        try {
          await api.post(`/conversations/from-inquiry/${data.inquiry._id}`);
          conversationNote = ' A conversation is now available in your Messages workspace.';
        } catch {
          // Inquiry creation remains successful if conversation setup is unavailable.
        }
      }
      setMessage(`Your inquiry has been sent. Reference: ${data.inquiry?.inquiryNumber || 'created successfully'}.${conversationNote}`);
      setForm((current) => ({ ...current, message: '' }));
    } catch (err) { setMessage(getApiError(err)); }
    finally { setSending(false); }
  };

  const submitOffer = async (event) => {
    event.preventDefault();
    if (!isAuthenticated) { setOfferNotice('Sign in with a buyer account to submit an offer.'); return; }
    if (!sentInquiry?._id) { setOfferNotice('Send an inquiry first. Offers must be linked to an inquiry from your account.'); return; }
    setOfferBusy(true); setOfferNotice('');
    try {
      await api.post('/offers', { listingId, inquiryId: sentInquiry._id, amount: Number(offerAmount), message: offerMessage });
      setOfferNotice('Your offer has been submitted. You can follow it from your dashboard.');
      setOfferAmount(''); setOfferMessage('');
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

  return <div className="container page-section detail-page">
    <Link to="/listings" className="back-link"><ArrowLeft size={16} /> Back to properties</Link>
    <div className="detail-heading"><div><span className="eyebrow eyebrow-dark">{listing.listingType === 'rent' ? 'PROPERTY FOR RENT' : 'PROPERTY FOR SALE'}</span><h1>{listing.title}</h1><p><MapPin size={16} /> {location || 'Location not provided'}</p></div><div className="detail-price">{money(listing.price)} <small>ETB{listing.listingType === 'rent' ? ` / ${listing.rentPeriod || 'month'}` : ''}</small><button className={`button ${favorite ? 'button-soft' : 'button-outline'} favorite-detail`} onClick={toggleFavorite}><Heart size={16} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? 'Saved' : 'Save property'}</button></div></div>
    {message && <Notice type={message.includes('sent') || message.includes('Added') || message.includes('Removed') ? 'success' : 'info'}>{message}</Notice>}
    <div className="detail-grid"><div className="detail-main">
      <div className="detail-image">{mainImage ? <img src={mainImage} alt={property.propertyName || listing.title} /> : <div className="image-placeholder image-placeholder-large"><span>ESTATE EASE</span><strong>{property.propertyType || 'Property'}</strong></div>}</div>
      <div className="detail-stat-row"><div><BedDouble /><strong>{property.details?.bedrooms ?? '—'}</strong><span>Bedrooms</span></div><div><Bath /><strong>{property.details?.bathrooms ?? '—'}</strong><span>Bathrooms</span></div><div><Maximize2 /><strong>{property.details?.areaSqm ?? '—'}</strong><span>Square metres</span></div><div><ShieldCheck /><strong>{listing.negotiable ? 'Yes' : 'No'}</strong><span>Negotiable</span></div></div>
      <section className="content-card"><h2>About this property</h2><p className="detail-description">{listing.description}</p><div className="detail-meta"><div><span>Property name</span><strong>{property.propertyName || '—'}</strong></div><div><span>Property type</span><strong>{property.propertyType || '—'}</strong></div><div><span>Listing reference</span><strong>{listing.listingNumber || '—'}</strong></div><div><span>Property reference</span><strong>{property.propertyCode || '—'}</strong></div></div></section>
      {images.length > 1 && <section className="content-card"><h2>More photos</h2><div className="gallery-grid">{images.map((item, index) => <img key={`${item.url}-${index}`} src={item.url} alt={item.caption || `Property image ${index + 1}`} loading="lazy" />)}</div></section>}
    </div>
    <aside className="detail-sidebar"><div className="content-card contact-card"><span className="eyebrow eyebrow-dark">INTERESTED IN THIS PROPERTY?</span><h2>Start a conversation</h2><p>Send a question to the property contact. You can arrange a viewing after your inquiry is received.</p><form className="stack-form" onSubmit={submitInquiry}>
      {!isAuthenticated && <><label className="form-label">Your name<input required minLength="2" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} /></label><label className="form-label">Email<input required type="email" value={form.customerEmail} onChange={(e) => setForm({ ...form, customerEmail: e.target.value })} /></label><label className="form-label">Phone<input required value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} /></label></>}
      {isAuthenticated && <div className="signed-in-note"><Check size={15} /> Sending as {user.fullName}</div>}
      {isAuthenticated && !user.phone && <label className="form-label">Phone<input required value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} placeholder="Add a contact phone number" /></label>}
      <label className="form-label">Your message<textarea required minLength="10" rows="4" placeholder="Tell the property contact what you would like to know…" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
      <label className="form-label">Preferred contact<select value={form.contactPreference} onChange={(e) => setForm({ ...form, contactPreference: e.target.value })}><option value="phone">Phone</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select></label>
      <button className="button button-primary button-full" disabled={sending}>{sending ? 'Sending…' : 'Send inquiry'} <Send size={16} /></button>
    </form></div>
    {listing.listingType === 'sale' && <div className="content-card offer-card"><h2>Make an offer</h2><p>First send an inquiry. Then you can submit an offer linked to that conversation.</p>{sentInquiry ? <form className="stack-form" onSubmit={submitOffer}><label className="form-label">Your offer (ETB)<input type="number" min="1" required value={offerAmount} onChange={(e) => setOfferAmount(e.target.value)} /></label><label className="form-label">Message<textarea rows="3" value={offerMessage} onChange={(e) => setOfferMessage(e.target.value)} placeholder="Add a note with your offer" /></label><button className="button button-outline button-full" disabled={offerBusy}>{offerBusy ? 'Submitting…' : 'Submit offer'}</button></form> : <div className="muted-small">An inquiry is required before submitting an offer.</div>}{offerNotice && <Notice type="info">{offerNotice}</Notice>}</div>}
    </aside></div>
  </div>;
}
