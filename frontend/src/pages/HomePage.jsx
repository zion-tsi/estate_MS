import { useEffect, useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, MapPin, Search, ShieldCheck, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api, { getApiError } from '../api/client';
import ListingCard from '../components/ListingCard';
import Loading from '../components/Loading';
import Notice from '../components/Notice';

export default function HomePage() {
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ keyword: '', city: '', listingType: 'sale' });

  useEffect(() => {
    let active = true;
    api.get('/listings?limit=6&sort=newest')
      .then(({ data }) => { if (active) setListings(data.listings || []); })
      .catch((err) => { if (active) setError(getApiError(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const submitSearch = (event) => {
    event.preventDefault();
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
    navigate(`/listings?${query.toString()}`);
  };

  return (
    <>
      <section className="hero-section">
        <div className="hero-orb hero-orb-one" /><div className="hero-orb hero-orb-two" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="eyebrow"><span /> A clearer way to find your place</div>
            <h1>Find a place<br /><em>to call yours.</em></h1>
            <p>Explore verified property listings, connect with owners and agencies, and move from first inquiry to a confident decision.</p>
            <div className="hero-points"><span><CheckCircle2 size={16} /> Curated listings</span><span><CheckCircle2 size={16} /> Direct connections</span></div>
          </div>
          <div className="hero-art-wrap">
            <div className="hero-art-card"><img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1100&q=85" alt="Modern residential home" /><div className="hero-art-caption"><span>Discover your next move</span><strong>Spaces that fit your life.</strong></div></div>
            <div className="hero-floating-note"><span className="floating-icon"><Building2 size={19} /></span><div><strong>One connected marketplace</strong><small>Buy · Rent · Connect</small></div></div>
          </div>
        </div>
        <div className="container search-panel-wrap">
          <form className="search-panel" onSubmit={submitSearch}>
            <div className="search-field search-type-field"><label>I'm looking to</label><select value={filters.listingType} onChange={(e) => setFilters({ ...filters, listingType: e.target.value })}><option value="sale">Buy a property</option><option value="rent">Rent a property</option></select></div>
            <div className="search-field"><label>Location</label><div className="input-with-icon"><MapPin size={17} /><input placeholder="City or neighbourhood" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} /></div></div>
            <div className="search-field"><label>What are you looking for?</label><div className="input-with-icon"><Search size={17} /><input placeholder="Apartment, villa, office…" value={filters.keyword} onChange={(e) => setFilters({ ...filters, keyword: e.target.value })} /></div></div>
            <button className="button button-primary search-submit" type="submit"><Search size={17} /> Search properties</button>
          </form>
        </div>
      </section>

      <section className="section container">
        <div className="section-heading"><div><span className="eyebrow eyebrow-dark">EXPLORE THE MARKETPLACE</span><h2>Properties worth a closer look</h2><p>Browse the latest published listings from owners and agencies.</p></div><Link className="text-link" to="/listings">View all properties <ArrowRight size={16} /></Link></div>
        {error && <Notice type="warning">Could not load featured listings: {error}</Notice>}
        {loading ? <Loading label="Finding properties…" /> : listings.length ? <div className="listing-grid">{listings.map((listing) => <ListingCard key={listing._id} listing={listing} />)}</div> : <div className="empty-featured"><Building2 size={24} /><h3>New listings are on the way</h3><p>Try browsing the marketplace again soon, or adjust your search.</p><Link className="button button-outline" to="/listings">Browse marketplace</Link></div>}
      </section>

      <section className="value-section"><div className="container"><div className="section-heading section-heading-light"><div><span className="eyebrow">BUILT AROUND THE WAY PEOPLE MOVE</span><h2>A marketplace with more clarity at every step.</h2></div></div><div className="value-grid"><div className="value-card"><span><ShieldCheck /></span><h3>More transparent</h3><p>Review property details and listing information before starting a conversation.</p></div><div className="value-card"><span><Users /></span><h3>Real connections</h3><p>Reach property owners, agents and agencies through a connected inquiry workflow.</p></div><div className="value-card"><span><Building2 /></span><h3>One connected journey</h3><p>Keep track of viewings, offers and transaction updates in your account.</p></div></div></div></section>
    </>
  );
}
