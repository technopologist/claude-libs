import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { DOMAIN, capitalize } from '../config/domain';
import { createBooking, getResource } from '../services/api';
import { load, save } from '../services/storage';
import { PROMOS, calcTotals, formatPrice } from '../utils/pricing';
import { formatLongDate, formatTime } from '../utils/time';
import BookingSummary from '../components/BookingSummary';
import Spinner from '../components/Spinner';

const EMPTY = { name: '', email: '', phone: '', notes: '', card: '', expiry: '', cvc: '' };

function validate(f) {
  const e = {};
  if (!f.name.trim()) e.name = 'Enter your full name.';
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email address.';
  if (DOMAIN.requirePhone && !/^[+\d][\d\s().-]{6,}$/.test(f.phone.trim())) e.phone = 'Enter a valid phone number.';
  if (DOMAIN.requirePayment) {
    if (!/^\d{16}$/.test(f.card.replace(/\s/g, ''))) e.card = 'Card number must be 16 digits.';
    const m = f.expiry.match(/^(\d{2})\/(\d{2})$/);
    if (!m || +m[1] < 1 || +m[1] > 12) e.expiry = 'Use MM/YY.';
    else if (new Date(2000 + +m[2], +m[1]) <= new Date()) e.expiry = 'Card has expired.';
    if (!/^\d{3,4}$/.test(f.cvc)) e.cvc = '3–4 digits.';
  }
  return e;
}

const formatCard = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
const formatExpiry = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

export default function Book() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const resourceId = params.get('resource') ?? '';
  const start = params.get('start') ?? '';
  const slots = Number(params.get('slots')) || DOMAIN.minSlots;

  const [resource, setResource] = useState(undefined);
  // Prefill contact details from the last booking for convenience.
  const [form, setForm] = useState(() => ({ ...EMPTY, ...load('lastContact', {}) }));
  const [errors, setErrors] = useState({});
  const [promoInput, setPromoInput] = useState('');
  const [promoCode, setPromoCode] = useState(null);
  const [promoError, setPromoError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    getResource(resourceId).then(setResource).catch(() => setResource(null));
  }, [resourceId]);

  if (resource === undefined) return <Spinner />;
  if (!resource || Number.isNaN(new Date(start).getTime())) {
    return (
      <div className="empty">
        <p className="empty-emoji">🗓️</p>
        <h2>Nothing selected</h2>
        <Link to="/" className="btn btn-primary">Browse {DOMAIN.resource.plural}</Link>
      </div>
    );
  }

  const end = new Date(new Date(start).getTime() + slots * DOMAIN.slotMinutes * 60_000).toISOString();
  // A preview only: the server recomputes the price from the database.
  const totals = calcTotals([{ price: resource.pricePerSlot, qty: slots }], promoCode);

  const set = (key, transform) => (e) => {
    const value = transform ? transform(e.target.value) : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const applyPromo = (e) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (PROMOS[code]) {
      setPromoCode(code);
      setPromoError('');
    } else {
      setPromoError('That code isn’t valid.');
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSubmitting(true);
    setServerError('');
    try {
      const contact = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() };
      const booking = await createBooking({
        resourceId: resource.id,
        start,
        slots,
        contact,
        payment: DOMAIN.requirePayment ? { last4: form.card.replace(/\s/g, '').slice(-4) } : undefined,
        promoCode,
        notes: form.notes.trim(),
      });
      save('lastContact', contact);
      navigate(`/booking/${booking.id}?new=1`, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Something went wrong. Please try again.');
      setSubmitting(false);
    }
  };

  const field = (key, label, props = {}) => (
    <label className={`field ${errors[key] ? 'has-error' : ''}`}>
      <span>{label}</span>
      <input value={form[key]} onChange={set(key, props.transform)} {...props.input} aria-invalid={!!errors[key]} />
      {errors[key] && <small className="error">{errors[key]}</small>}
    </label>
  );

  return (
    <>
      <h1>Confirm your {DOMAIN.booking.singular}</h1>
      <div className="two-col">
        <form className="booking-form" onSubmit={onSubmit} noValidate>
          <fieldset disabled={submitting}>
            <legend>Your details</legend>
            {field('name', 'Full name', { input: { autoComplete: 'name' } })}
            <div className="row">
              {field('email', 'Email', { input: { type: 'email', autoComplete: 'email' } })}
              {field('phone', DOMAIN.requirePhone ? 'Phone' : 'Phone (optional)', { input: { type: 'tel', autoComplete: 'tel' } })}
            </div>
            <label className="field">
              <span>Notes (optional)</span>
              <textarea rows={2} value={form.notes} onChange={set('notes')} maxLength={500} />
            </label>
          </fieldset>

          {DOMAIN.requirePayment && (
            <fieldset disabled={submitting}>
              <legend>Payment</legend>
              <p className="notice small">🧪 Demo only — no real payment is processed. Use any 16 digits, e.g. 4242 4242 4242 4242.</p>
              {field('card', 'Card number', { transform: formatCard, input: { inputMode: 'numeric', placeholder: '1234 5678 9012 3456' } })}
              <div className="row">
                {field('expiry', 'Expiry', { transform: formatExpiry, input: { inputMode: 'numeric', placeholder: 'MM/YY' } })}
                {field('cvc', 'CVC', { transform: (v) => v.replace(/\D/g, '').slice(0, 4), input: { inputMode: 'numeric', placeholder: '123' } })}
              </div>
            </fieldset>
          )}

          {serverError && (
            <p className="error banner">
              {serverError} <Link to={`/r/${resource.id}`}>Pick another time</Link>
            </p>
          )}

          <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
            {submitting ? 'Booking…' : `${capitalize(DOMAIN.booking.singular)} now · ${formatPrice(totals.total)}`}
          </button>
        </form>

        <BookingSummary totals={totals} promoCode={promoCode}>
          <div className="summary-item">
            <strong>{resource.emoji} {resource.name}</strong>
            <span>{formatLongDate(start)}</span>
            <span>{formatTime(start)} – {formatTime(end)}</span>
            <Link to={`/r/${resource.id}`} className="small">Change</Link>
          </div>
          {promoCode ? (
            <p className="promo-applied">✓ {PROMOS[promoCode].label}{' '}
              <button className="link-btn" onClick={() => setPromoCode(null)}>remove</button>
            </p>
          ) : (
            <form className="promo" onSubmit={applyPromo}>
              <input value={promoInput} onChange={(e) => setPromoInput(e.target.value)} placeholder="Promo code" aria-label="Promo code" />
              <button className="btn btn-sm" type="submit">Apply</button>
            </form>
          )}
          {promoError && <small className="error">{promoError}</small>}
        </BookingSummary>
      </div>
    </>
  );
}
