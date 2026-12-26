import { sampleLine, type QuoteProps } from './data';
import rose from './images/jar-0.webp';
export const money = (paise: number) =>
  (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

const shippingNotice = (
  <p>
    Shipping costs extra. We will weigh the packed parcel and email the courier charge before
    dispatch.
  </p>
);
export function Summary({ quote, showNotice = true }: QuoteProps & { showNotice?: boolean }) {
  if (!quote)
    return <p role="alert">The sample order changed. Review the collection before continuing.</p>;
  const amount = money(quote.productPaise);
  const line = quote.lines[0];
  return (
    <>
      <div className="line">
        <div className="thumb">
          <img src={rose} alt="Amber jar with roses" width="76" height="76" />
          <b>{line.quantity}</b>
        </div>
        <div>
          <strong>{line.name}</strong>
          <br />
          <small>Rose · Label “{sampleLine.options.label}”</small>
        </div>
        <span>{amount}</span>
      </div>
      <div className="row">
        <strong>Product amount due today</strong>
        <strong>{amount}</strong>
      </div>

      {showNotice && shippingNotice}
    </>
  );
}
const fields = [
  ['Name', 'name', 'Test Buyer'],
  ['Email', 'email', 'buyer@example.invalid'],
  ['Phone', 'tel', '+919000000000'],
  ['Address line 1', 'address-line1', 'Test address'],
  ['Address line 2 (optional)', 'address-line2', ''],
  ['City', 'address-level2', 'Test city'],
  ['State or union territory', 'address-level1', 'Delhi'],
  ['PIN code', 'postal-code', '110001'],
  ['Country', 'country-name', 'India'],
  ['Instructions (optional)', 'off', ''],
];
export function Checkout({ quote }: QuoteProps) {
  if (!quote)
    return (
      <div className="wrap checkout">
        <h1>Checkout</h1>
        <Summary quote={quote} />
        <a href="/shop">Review collection</a>
      </div>
    );
  const amount = money(quote.productPaise);
  return (
    <div className="wrap checkout">
      <h1>Checkout</h1>
      <p>
        Bag → <strong>Details</strong> → Review → Payment
      </p>
      <p>Sample order · Payments are off.</p>
      <div className="columns">
        <aside>
          <details>
            <summary>Order summary · {amount}</summary>
            <Summary quote={quote} showNotice={false} />
          </details>
          <div className="wide">
            <h2>Order summary</h2>
            <Summary quote={quote} showNotice={false} />
          </div>
          {shippingNotice}
        </aside>
        <form onSubmit={(e) => e.preventDefault()}>
          <h2>Contact</h2>
          {fields.map(([label, auto, value], i) => (
            <div key={label}>
              {i === 3 && <h2>Delivery</h2>}
              <label>
                {label}
                <input readOnly autoComplete={auto} value={value} />
              </label>
            </div>
          ))}
          <p aria-live="polite">Product amount due today · {amount}</p>
          <button className="action" disabled>
            Pay {amount}
          </button>
        </form>
      </div>
    </div>
  );
}
