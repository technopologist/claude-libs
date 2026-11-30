import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DOMAIN, capitalize } from '../config/domain';
import { getBookings } from '../services/api';
import { formatPrice } from '../utils/pricing';
import { formatDateTime, formatTime } from '../utils/time';
import Spinner from '../components/Spinner';

function BookingRow({ b }) {
  return (
    <li>
      <Link to={`/booking/${b.id}`} className="booking-row">
        <span className="booking-emoji" aria-hidden="true">{b.emoji}</span>
        <div className="booking-meta">
          <strong>{b.resourceName}</strong>
          <span className="muted small">{formatDateTime(b.startsAt)} – {formatTime(b.endsAt)} · {b.id}</span>
        </div>
        <span className={`status ${b.status}`}>{b.status}</span>
        <strong>{formatPrice(b.totals.total)}</strong>
      </Link>
    </li>
  );
}

export default function MyBookings() {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getBookings().then(setBookings).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="error banner">{error}</p>;
  if (bookings === null) return <Spinner />;
  if (bookings.length === 0) {
    return (
      <div className="empty">
        <p className="empty-emoji">🗓️</p>
        <h2>No {DOMAIN.booking.plural} yet</h2>
        <p className="muted">When you book, it will show up here.</p>
        <Link to="/" className="btn btn-primary">Browse {DOMAIN.resource.plural}</Link>
      </div>
    );
  }

  const now = Date.now();
  const upcoming = bookings
    .filter((b) => b.status === 'confirmed' && new Date(b.endsAt).getTime() > now)
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <>
      <h1>My {DOMAIN.booking.plural}</h1>
      <h2>Upcoming</h2>
      {upcoming.length ? (
        <ul className="bookings">{upcoming.map((b) => <BookingRow key={b.id} b={b} />)}</ul>
      ) : (
        <p className="muted">Nothing coming up. <Link to="/">Book a {DOMAIN.resource.singular}</Link></p>
      )}
      {past.length > 0 && (
        <>
          <h2>Past & cancelled</h2>
          <ul className="bookings">{past.map((b) => <BookingRow key={b.id} b={b} />)}</ul>
        </>
      )}
      <p className="muted small">{capitalize(DOMAIN.booking.plural)} are saved in this browser.</p>
    </>
  );
}
