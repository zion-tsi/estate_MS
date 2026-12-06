import { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import api, { getApiError } from '../api/client';
import ListingCard from '../components/ListingCard';
import Loading from '../components/Loading';
import Notice from '../components/Notice';
import EmptyState from '../components/EmptyState';

const initialFilters = { keyword: '', listingType: '', propertyType: '', city: '', subCity: '', minPrice: '', maxPrice: '', minBedrooms: '', sort: 'newest' };

export default function ListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => Object.fromEntries(Object.keys(initialFilters).map((key) => [key, searchParams.get(key) || initialFilters[key]])));
  const [listings, setListings] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value !== '') params.set(key, value); });
    params.set('page', String(page)); params.set('limit', '12');
    return params.toString();
  }, [filters, page]);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api.get(`/listings?${queryString}`)
      .then(({ data }) => { if (active) { setListings(data.listings || []); setPagination(data.pagination || { page: 1, pages: 1, total: 0 }); } })
      .catch((err) => { if (active) setError(getApiError(err)); })
      .finally(() => { if (active) setLoading(false); });
    setSearchParams(new URLSearchParams(queryString), { replace: true });
    return () => { active = false; };
  }, [queryString, setSearchParams]);

  const update = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const clearFilters = () => { setFilters(initialFilters); setPage(1); };

  return (
    <div className="container page-section">
      <div className="page-heading"><div><span className="eyebrow eyebrow-dark">THE MARKETPLACE</span><h1>Find your next property</h1><p>Search published sale and rental listings across Ethiopia.</p></div><div className="results-count">{pagination.total || 0} listings</div></div>
      <div className="marketplace-layout">
        <aside className="filter-panel"><div className="filter-title"><SlidersHorizontal size={18} /><strong>Refine search</strong><button onClick={clearFilters} className="clear-button">Clear</button></div>
          <label className="form-label">Search keywords<input value={filters.keyword} onChange={(e) => update('keyword', e.target.value)} placeholder="Title or description" /></label>
          <label className="form-label">Listing type<select value={filters.listingType} onChange={(e) => { update('listingType', e.target.value); setPage(1); }}><option value="">All listings</option><option value="sale">For sale</option><option value="rent">For rent</option></select></label>
          <label className="form-label">Property type<select value={filters.propertyType} onChange={(e) => update('propertyType', e.target.value)}><option value="">Any type</option>{['apartment','house','villa','townhouse','condominium','office','retail','warehouse','industrial','land','building','other'].map((v) => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)}</option>)}</select></label>
          <label className="form-label">City<input value={filters.city} onChange={(e) => update('city', e.target.value)} placeholder="Addis Ababa" /></label>
          <label className="form-label">Sub-city / area<input value={filters.subCity} onChange={(e) => update('subCity', e.target.value)} placeholder="Bole" /></label>
          <div className="filter-two"><label className="form-label">Min price<input type="number" min="0" value={filters.minPrice} onChange={(e) => update('minPrice', e.target.value)} placeholder="Min ETB" /></label><label className="form-label">Max price<input type="number" min="0" value={filters.maxPrice} onChange={(e) => update('maxPrice', e.target.value)} placeholder="Max ETB" /></label></div>
          <label className="form-label">Bedrooms (minimum)<select value={filters.minBedrooms} onChange={(e) => update('minBedrooms', e.target.value)}><option value="">Any</option>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}+</option>)}</select></label>
          <label className="form-label">Sort by<select value={filters.sort} onChange={(e) => update('sort', e.target.value)}><option value="newest">Newest first</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label>
          <button className="button button-primary filter-apply" onClick={() => setPage(1)}><Search size={16} /> Apply filters</button>
        </aside>
        <div className="results-area"><div className="results-toolbar"><span>{loading ? 'Searching…' : `Showing ${listings.length} of ${pagination.total || 0} results`}</span><button className="mobile-filter-clear" onClick={clearFilters}><X size={15} /> Clear filters</button></div>
          {error && <Notice type="error">{error}</Notice>}
          {loading ? <Loading label="Loading listings…" /> : listings.length ? <div className="listing-grid">{listings.map((listing) => <ListingCard key={listing._id} listing={listing} />)}</div> : <EmptyState title="No matching properties" text="Try a different location, price range or property type." />}
          <div className="pagination-row"><button className="button button-outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button><span>Page {pagination.page || page} of {Math.max(pagination.pages || 1, 1)}</span><button className="button button-outline" disabled={page >= (pagination.pages || 1)} onClick={() => setPage((p) => p + 1)}>Next</button></div>
        </div>
      </div>
    </div>
  );
}
