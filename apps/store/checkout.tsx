import { ledger, product, cases } from '../../contracts/examples.json';
import rose from './images/jar-0.webp';
export const money = (paise: number) =>
  (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
const amount = money(ledger.productPaise);
const shippingNotice = (
  <p>
    Shipping costs extra. We will weigh the packed parcel and email the courier charge before
    dispatch.
  </p>
);
export function Summary({ showNotice = true } = {}) {
  return (
    <>
      <div className="line">
        <div className="thumb">
          <img src={rose} alt="Amber jar with roses" width="76" height="76" />
          <b>{cases[0].quantity}</b>
        </div>
        <div>
          <strong>{product.name}</strong>
          <br />
          <small>Rose · Label “{cases[0].options.label}”</small>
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
export function Checkout() {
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
            <Summary showNotice={false} />
          </details>
          <div className="wide">
            <h2>Order summary</h2>
            <Summary showNotice={false} />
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
          <p>Product amount due today · {amount}</p>
          <button className="action" disabled>
            Pay {amount}
          </button>
        </form>
      </div>
    </div>
  );
}
