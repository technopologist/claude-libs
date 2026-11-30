import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DOMAIN, capitalize } from '../config/domain';
import { cancelBooking, getBooking } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatPrice } from '../utils/pricing';
import { formatLongDate, formatTime } from '../utils/time';
import BookingSummary from '../components/BookingSummary';
import Spinner from '../components/Spinner';
import NotFound from './NotFound';

export default function BookingConfirmation() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const toast = useToast();
  const [booking, setBooking] = useState(undefined);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getBooking(id).then(setBooking).catch((err) => setError(err.message));
  }, [id]);

  if (booking === null) return <NotFound />;
  if (booking === undefined) return error ? <p className="error banner">{error}</p> : <Spinner />;

  const cancellable =
    booking.status === 'confirmed' &&
    new Date(booking.startsAt).getTime() - Date.now() > DOMAIN.cancelCutoffHours * 3_600_000;

  // Two-step button instead of window.confirm(): no blocking browser dialog.
  const onCancel = async () => {
    if (!confirming) return setConfirming(true);
    setBusy(true);
    setError('');
    try {
      setBooking(await cancelBooking(booking.id));
      toast(`${capitalize(DOMAIN.booking.singular)} cancelled`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <>
      {params.get('new') && booking.status === 'confirmed' && (
        <div className="confirm-banner">
          <span className="empty-emoji" aria-hidden="true">✅</span>
          <div>
            <h1>You’re booked!</h1>
            <p>Confirmation <strong>{booking.id}</strong>. We’ve saved it under My {capitalize(DOMAIN.booking.plural)}.</p>
          </div>
        </div>
      )}
      {!params.get('new') && <h1>{capitalize(DOMAIN.booking.singular)} {booking.id}</h1>}

      <div className="two-col">
        <section className="panel">
          <h2>
            {booking.emoji} {booking.resourceName}{' '}
            <span className={`status ${booking.status}`}>{booking.status}</span>
          </h2>
          <p>
            <strong>{formatLongDate(booking.startsAt)}</strong><br />
            {formatTime(booking.startsAt)} – {formatTime(booking.endsAt)}
          </p>
          <p className="muted small">
            Booked for {booking.contact.name} · {booking.contact.email}
            {booking.contact.phone && ` · ${booking.contact.phone}`}
            {booking.payment?.last4 && <><br />Paid with card ending {booking.payment.last4}</>}
          </p>
          {booking.notes && <p className="small">“{booking.notes}”</p>}

          {error && <p className="error banner">{error}</p>}
          {cancellable && (
            <button className={`btn ${confirming ? 'btn-danger' : ''}`} onClick={onCancel} disabled={busy}>
              {busy ? 'Cancelling…' : confirming ? 'Yes, cancel it' : `Cancel ${DOMAIN.booking.singular}`}
            </button>
          )}
          {confirming && !busy && (
            <button className="link-btn small cancel-keep" onClick={() => setConfirming(false)}>Keep it</button>
          )}
          {booking.status === 'confirmed' && !cancellable && (
            <p className="muted small">Online cancellation closes {DOMAIN.cancelCutoffHours} hours before the start.</p>
          )}
          <p><Link to={`/r/${booking.resourceId}`}>Book again</Link></p>
        </section>

        <BookingSummary totals={booking.totals} promoCode={booking.promoCode} title="Receipt">
          <p className="muted small">
            {booking.slots} × {formatPrice(booking.unitPrice)}
          </p>
        </BookingSummary>
      </div>
    </>
  );
}
