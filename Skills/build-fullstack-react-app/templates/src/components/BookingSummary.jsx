import { PROMOS, formatPrice } from '../utils/pricing';

export default function BookingSummary({ totals, promoCode, title = 'Summary', children }) {
  return (
    <aside className="summary">
      <h2>{title}</h2>
      {children}
      <dl>
        <div><dt>Subtotal</dt><dd>{formatPrice(totals.subtotal)}</dd></div>
        {totals.discount > 0 && (
          <div className="discount"><dt>Discount ({promoCode})</dt><dd>−{formatPrice(totals.discount)}</dd></div>
        )}
        <div>
          <dt>Booking fee</dt>
          <dd>{totals.fee === 0 ? (PROMOS[promoCode]?.type === 'fee' ? 'Waived' : 'None') : formatPrice(totals.fee)}</dd>
        </div>
        <div><dt>Tax</dt><dd>{formatPrice(totals.tax)}</dd></div>
        <div className="total"><dt>Total</dt><dd>{formatPrice(totals.total)}</dd></div>
      </dl>
    </aside>
  );
}
