import { useState } from 'react';
import { buyerSchema, type Buyer } from '@candles/domain';
import { amount } from '@candles/ui';
import { Summary, type Bag } from './bag';
const fields = [
  ['Name', 'name', 'name'],
  ['Email', 'email', 'email'],
  ['Phone', 'phone', 'tel'],
  ['Address line 1', 'address1', 'address-line1'],
  ['Address line 2 (optional)', 'address2', 'address-line2'],
  ['City', 'city', 'address-level2'],
  ['State or union territory', 'state', 'address-level1'],
  ['PIN code', 'pin', 'postal-code'],
  ['Instructions (optional)', 'instructions', 'off'],
];
export function Checkout({ bag }: { bag: Bag }) {
  const [review, set] = useState<Buyer>();
  const [error, fail] = useState('');
  const total = bag.quote && amount(bag.quote.productPaise);
  return (
    <div className="wrap checkout">
      <h1>Checkout</h1>
      <p>Bag → Details → Review → Payment</p>
      <a href="/bag">Return to bag</a>
      <div className="columns">
        <aside>
          <details>
            <summary>Order summary · {total}</summary>
            <Summary bag={bag} />
          </details>
          <div className="wide">
            <h2>Order summary</h2>
            <Summary bag={bag} />
          </div>
        </aside>
        {review ? (
          <section>
            <h2>Review</h2>
            <p>{Object.values(review).join(' · ')}</p>
            <button onClick={() => set(undefined)}>Edit details</button>
            <button className="action" disabled>
              Pay {total}
            </button>
          </section>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = buyerSchema.safeParse(
                Object.fromEntries(Object.entries(bag.address).filter(([, v]) => v.trim()))
              );
              if (!parsed.success) {
                const name = String(parsed.error.issues[0].path[0]);
                fail('Check ' + fields.find((f) => f[1] === name)?.[0] + '.');
                (e.currentTarget.elements.namedItem(name) as HTMLInputElement)?.focus();
                return;
              }
              set(parsed.data);
            }}
          >
            <h2>Contact</h2>
            {fields.map(([label, name, auto], i) => (
              <div key={name}>
                {i === 3 && <h2>Delivery · India</h2>}
                <label>
                  {label}
                  <input
                    autoComplete={auto}
                    name={name}
                    inputMode={name === 'pin' ? 'numeric' : undefined}
                    required={!label.includes('optional')}
                    value={bag.address[name] ?? ''}
                    onChange={(e) => bag.setAddress({ ...bag.address, [name]: e.target.value })}
                  />
                </label>
              </div>
            ))}
            <a href="/policies/terms">Read the test terms</a>
            <label className="agree">
              <input type="checkbox" required />I accept the test terms and separate shipping
              charge.
            </label>
            {error && <p role="alert">{error}</p>}
            <button disabled={!total} className="action">
              Review {total}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
