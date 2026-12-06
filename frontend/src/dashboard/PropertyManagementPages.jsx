import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { getApiError } from '../api/client';
import Notice from '../components/Notice';

const emptyForm = {
  propertyName: '', propertyType: 'apartment', region: 'Addis Ababa', city: 'Addis Ababa', subCity: '', woreda: '',
  areaSqm: '', bedrooms: '2', bathrooms: '1', title: '', description: '', listingType: 'sale', price: '', rentPeriod: 'month', negotiable: true,
};

export default function NewPropertyPage() {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess('');
    try {
      const propertyPayload = {
        propertyName: form.propertyName.trim(),
        propertyType: form.propertyType,
        address: { country: 'Ethiopia', region: form.region.trim(), city: form.city.trim(), subCity: form.subCity.trim(), woreda: form.woreda.trim() },
        details: { areaSqm: Number(form.areaSqm), bedrooms: Number(form.bedrooms || 0), bathrooms: Number(form.bathrooms || 0) },
      };
      const propertyResponse = await api.post('/properties', propertyPayload);
      const property = propertyResponse.data.property;
      const listingPayload = {
        listingType: form.listingType,
        title: form.title.trim(),
        description: form.description.trim(),
        price: Number(form.price),
        negotiable: Boolean(form.negotiable),
        ...(form.listingType === 'rent' ? { rentPeriod: form.rentPeriod } : {}),
      };
      const listingResponse = await api.post(`/properties/${property._id}/listings`, listingPayload);
      const listing = listingResponse.data.listing;
      let submissionMessage = 'The property and listing draft were created.';
      try {
        await api.post(`/listings/${listing._id}/submit`);
        submissionMessage = 'Your property and listing were created. The listing has been submitted for administrator review.';
      } catch (submitError) {
        submissionMessage = `Your property and listing draft were created, but submission is not yet possible: ${getApiError(submitError)}. You can find the draft under My listings.`;
      }
      setSuccess(submissionMessage);
      setTimeout(() => navigate('/dashboard/listings'), 1800);
    } catch (err) { setError(getApiError(err)); }
    finally { setBusy(false); }
  };

  return <div className="dashboard-page"><div className="dashboard-page-heading"><div><span className="eyebrow eyebrow-dark">SELLER WORKSPACE</span><h1>Add a property</h1><p>Register the physical property, then create a sale or rental listing for it.</p></div></div>
    <Notice type="error">{error}</Notice><Notice type="success">{success}</Notice>
    <form className="form-panel property-form" onSubmit={submit}>
      <div className="form-section-title"><span>01</span><div><h2>Property information</h2><p>These details describe the physical property.</p></div></div>
      <div className="form-grid"><label className="form-label form-span-2">Property name<input required minLength="3" value={form.propertyName} onChange={(e) => update('propertyName', e.target.value)} placeholder="e.g. Bole Two-Bedroom Apartment" /></label>
        <label className="form-label">Property type<select value={form.propertyType} onChange={(e) => update('propertyType', e.target.value)}>{['apartment','house','villa','townhouse','condominium','office','retail','warehouse','industrial','land','building','other'].map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}</select></label>
        <label className="form-label">Region<input required value={form.region} onChange={(e) => update('region', e.target.value)} /></label>
        <label className="form-label">City<input required value={form.city} onChange={(e) => update('city', e.target.value)} /></label>
        <label className="form-label">Sub-city / area<input value={form.subCity} onChange={(e) => update('subCity', e.target.value)} /></label>
        <label className="form-label">Woreda<input value={form.woreda} onChange={(e) => update('woreda', e.target.value)} /></label>
        <label className="form-label">Area (m²)<input required type="number" min="0.1" step="0.1" value={form.areaSqm} onChange={(e) => update('areaSqm', e.target.value)} /></label>
        <label className="form-label">Bedrooms<input type="number" min="0" value={form.bedrooms} onChange={(e) => update('bedrooms', e.target.value)} /></label>
        <label className="form-label">Bathrooms<input type="number" min="0" value={form.bathrooms} onChange={(e) => update('bathrooms', e.target.value)} /></label>
      </div>
      <div className="form-section-title form-section-spaced"><span>02</span><div><h2>Marketplace listing</h2><p>Choose how you want to advertise this property.</p></div></div>
      <div className="form-grid"><label className="form-label">Listing type<select value={form.listingType} onChange={(e) => update('listingType', e.target.value)}><option value="sale">For sale</option><option value="rent">For rent</option></select></label>
        <label className="form-label">Price (ETB){form.listingType === 'rent' ? ' per period' : ''}<input required type="number" min="1" value={form.price} onChange={(e) => update('price', e.target.value)} /></label>
        {form.listingType === 'rent' && <label className="form-label">Rental period<select value={form.rentPeriod} onChange={(e) => update('rentPeriod', e.target.value)}><option value="month">Monthly</option><option value="year">Yearly</option></select></label>}
        <label className="form-label form-span-2">Listing title<input required minLength="8" maxLength="160" value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="Modern two-bedroom apartment in Bole" /></label>
        <label className="form-label form-span-2">Description<textarea required minLength="30" maxLength="6000" rows="5" value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="Describe the property, its condition, features and location…" /></label>
        <label className="checkbox-line form-span-2"><input type="checkbox" checked={form.negotiable} onChange={(e) => update('negotiable', e.target.checked)} /> Price is negotiable</label>
      </div>
      <div className="form-footer-note">New listings are submitted for administrator review before appearing publicly. If your account or agency is not eligible yet, the property and listing draft will remain saved.</div>
      <div className="form-submit-row"><button className="button button-primary" disabled={busy}>{busy ? 'Creating property…' : 'Create property and submit listing'}</button></div>
    </form>
  </div>;
}
