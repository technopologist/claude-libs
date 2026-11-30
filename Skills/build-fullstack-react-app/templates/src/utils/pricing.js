// Imported by both the React app (to preview totals) and the server (which
// recomputes them and stores its own result). Keep it free of browser-only
// APIs. A pricing change here changes both sides.
export const CURRENCY = 'USD';
export const TAX_RATE = 0.08;
export const BOOKING_FEE = 1.5; // flat per booking; 0 to disable

export const PROMOS = {
  WELCOME10: { type: 'percent', value: 10, label: '10% off your booking' },
  NOFEE: { type: 'fee', label: 'Booking fee waived' },
};

const round = (n) => Math.round(n * 100) / 100;

// lines: [{ price, qty }] where qty is the number of slots booked.
export function calcTotals(lines, promoCode) {
  const subtotal = round(lines.reduce((s, l) => s + l.price * l.qty, 0));
  const promo = PROMOS[promoCode];
  const discount = promo?.type === 'percent' ? round((subtotal * promo.value) / 100) : 0;
  const afterDiscount = round(subtotal - discount);
  const fee = lines.length === 0 || promo?.type === 'fee' ? 0 : BOOKING_FEE;
  const tax = round(afterDiscount * TAX_RATE);
  const total = round(afterDiscount + fee + tax);
  return { subtotal, discount, fee, tax, total };
}

const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: CURRENCY });
export const formatPrice = (n) => fmt.format(n);
