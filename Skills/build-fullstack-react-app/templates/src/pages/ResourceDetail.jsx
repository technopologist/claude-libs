import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DOMAIN, capitalize } from '../config/domain';
import { getAvailability, getResource } from '../services/api';
import { calcTotals, formatPrice } from '../utils/pricing';
import { addDays, formatDay, formatDuration, formatTime, isValidDate, todayIn } from '../utils/time';
import { ResourceImage } from '../components/ResourceCard';
import SlotPicker, { canStartAt } from '../components/SlotPicker';
import Spinner from '../components/Spinner';
import NotFound from './NotFound';

export default function ResourceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const today = todayIn();
  const dates = useMemo(
    () => Array.from({ length: DOMAIN.horizonDays + 1 }, (_, i) => addDays(today, i)),
    [today]
  );
  const date = dates.includes(params.get('date')) && isValidDate(params.get('date')) ? params.get('date') : today;

  const [resource, setResource] = useState(undefined);
  const [availability, setAvailability] = useState(null);
  const [error, setError] = useState('');
  const [length, setLength] = useState(DOMAIN.minSlots);
  const [start, setStart] = useState(null);

  useEffect(() => {
    getResource(id).then(setResource).catch((err) => setError(err.message));
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    setAvailability(null);
    setStart(null);
    setError('');
    getAvailability(id, date)
      .then((a) => !cancelled && setAvailability(a))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [id, date]);

  // Drop the selection if a longer duration no longer fits from it.
  useEffect(() => {
    if (!start || !availability) return;
    const i = availability.slots.findIndex((s) => s.start === start);
    if (!canStartAt(availability.slots, i, length)) setStart(null);
  }, [length, start, availability]);

  if (resource === null) return <NotFound />;
  if (resource === undefined) return error ? <p className="error banner">{error}</p> : <Spinner />;

  const totals = calcTotals([{ price: resource.pricePerSlot, qty: length }]);
  const lengths = Array.from({ length: DOMAIN.maxSlots - DOMAIN.minSlots + 1 }, (_, i) => DOMAIN.minSlots + i);
  const endOf = (s) => {
    const slots = availability?.slots ?? [];
    const i = slots.findIndex((x) => x.start === s);
    return slots[i + length - 1]?.end;
  };

  const onContinue = () => {
    const qs = new URLSearchParams({ resource: resource.id, start, slots: String(length) });
    navigate(`/book?${qs}`);
  };

  return (
    <>
      <nav className="breadcrumbs small">
        <Link to="/">All {DOMAIN.resource.plural}</Link> › {resource.category}
      </nav>

      <div className="detail">
        <div>
          <ResourceImage resource={resource} size="lg" />
          <h1 className="detail-title">{resource.name}</h1>
          <p className="muted">{resource.description}</p>
          {resource.features.length > 0 && (
            <ul className="features">{resource.features.map((f) => <li key={f}>{f}</li>)}</ul>
          )}
          <p>
            <strong className="price lg">{formatPrice(resource.pricePerSlot)}</strong>
            <span className="muted"> per {formatDuration(DOMAIN.slotMinutes)}</span>
          </p>
        </div>

        <div className="panel">
          <h2>Choose a time</h2>
          <div className="dates" role="group" aria-label="Date">
            {dates.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip ${d === date ? 'active' : ''}`}
                onClick={() => setParams(d === today ? {} : { date: d }, { replace: true })}
              >
                {d === today ? 'Today' : formatDay(d)}
              </button>
            ))}
          </div>

          {lengths.length > 1 && (
            <label className="field inline">
              <span>Duration</span>
              <select value={length} onChange={(e) => setLength(Number(e.target.value))}>
                {lengths.map((n) => (
                  <option key={n} value={n}>{formatDuration(n * DOMAIN.slotMinutes)}</option>
                ))}
              </select>
            </label>
          )}

          {error ? (
            <p className="error banner">{error}</p>
          ) : availability === null ? (
            <Spinner label="Checking availability…" />
          ) : availability.closed ? (
            <p className="muted">Closed on this day.</p>
          ) : availability.slots.every((s, i) => !canStartAt(availability.slots, i, length)) ? (
            <p className="muted">No free times for this duration. Try another day.</p>
          ) : (
            <SlotPicker
              slots={availability.slots}
              length={length}
              selected={start}
              onSelect={setStart}
              capacity={resource.capacity}
            />
          )}

          <div className="detail-cta">
            <div>
              {start ? (
                <strong>{formatDay(date)} · {formatTime(start)} – {formatTime(endOf(start))}</strong>
              ) : (
                <span className="muted">Pick a start time</span>
              )}
              <div className="muted small">{formatPrice(totals.subtotal)} before fees and tax</div>
            </div>
            <button className="btn btn-primary" disabled={!start} onClick={onContinue}>
              Continue
            </button>
          </div>
          <p className="muted small">
            Free cancellation up to {DOMAIN.cancelCutoffHours} hours before your {DOMAIN.booking.singular}.{' '}
            {capitalize(DOMAIN.resource.plural)} are bookable up to {DOMAIN.horizonDays} days ahead.
          </p>
        </div>
      </div>
    </>
  );
}
