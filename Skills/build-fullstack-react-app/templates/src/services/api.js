// The only place the React app talks to the backend (server/api.js).
// Pages call these functions and never fetch() directly, so the API can
// change without touching pages.
import { load, save } from './storage';

// Anonymous per-browser id; bookings are scoped to it until auth exists.
// In-memory fallback keeps one id per page load if storage is blocked.
let memoryId = null;
function customerId() {
  let id = load('customerId', null) ?? memoryId;
  if (!id) {
    id = crypto.randomUUID();
    memoryId = id;
    save('customerId', id);
  }
  return id;
}

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: {
      'X-Customer-Id': customerId(),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Returns null instead of throwing for a 404.
const orNull = (p) => p.catch((err) => (err.status === 404 ? null : Promise.reject(err)));

export const getCategories = () => request('/categories');

export function getResources({ search = '', category = '' } = {}) {
  return request('/resources?' + new URLSearchParams({ search, category }));
}

export const getResource = (id) => orNull(request('/resources/' + encodeURIComponent(id)));

export const getAvailability = (id, date) =>
  request(`/resources/${encodeURIComponent(id)}/availability?date=${encodeURIComponent(date)}`);

// The server re-derives slots, prices and totals; only ids, the start
// time, the slot count, contact details, last4 and the promo code are sent.
export const createBooking = ({ resourceId, start, slots, contact, payment, promoCode, notes }) =>
  request('/bookings', { method: 'POST', body: { resourceId, start, slots, contact, payment, promoCode, notes } });

export const getBookings = () => request('/bookings');

export const getBooking = (id) => orNull(request('/bookings/' + encodeURIComponent(id)));

export const cancelBooking = (id) => request(`/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
