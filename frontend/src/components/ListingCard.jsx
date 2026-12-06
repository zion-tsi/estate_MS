import { Link } from 'react-router-dom';
import { BedDouble, Bath, Maximize2, MapPin, Heart } from 'lucide-react';

const formatMoney = (value) => new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(Number(value || 0));

export default function ListingCard({ listing, onFavorite, isFavorite = false }) {
  const property = listing.propertyId || {};
  const image = property.media?.find((item) => item.isPrimary)?.url || property.media?.[0]?.url;
  const location = [property.address?.subCity, property.address?.city, property.address?.region].filter(Boolean).join(', ');

  return (
    <article className="listing-card">
      <Link to={`/listings/${listing._id}`} className="listing-card-image">
        {image ? <img src={image} alt={listing.title} loading="lazy" /> : <div className="image-placeholder"><span>ESTATE EASE</span><strong>{property.propertyType || 'Property'}</strong></div>}
        <span className="listing-badge">For {listing.listingType === 'rent' ? 'rent' : 'sale'}</span>
      </Link>
      {onFavorite && <button className={`favorite-float ${isFavorite ? 'is-favorite' : ''}`} onClick={() => onFavorite(listing._id)} aria-label="Save property"><Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} /></button>}
      <div className="listing-card-body">
        <div className="listing-price">{formatMoney(listing.price)} <small>ETB{listing.listingType === 'rent' ? ` / ${listing.rentPeriod || 'month'}` : ''}</small></div>
        <Link to={`/listings/${listing._id}`} className="listing-title">{listing.title}</Link>
        <div className="listing-location"><MapPin size={14} />{location || 'Location not provided'}</div>
        <div className="listing-features">
          <span><BedDouble size={15} />{property.details?.bedrooms ?? '—'} beds</span>
          <span><Bath size={15} />{property.details?.bathrooms ?? '—'} baths</span>
          <span><Maximize2 size={14} />{property.details?.areaSqm ?? '—'} m²</span>
        </div>
      </div>
    </article>
  );
}
