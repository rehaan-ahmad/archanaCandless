import { useState } from 'react';
import { type Buyer } from '@candles/domain';
import { amount } from '@candles/ui';
import { type Bag, notice, payload } from './bag';
type Session = {
  reference: string;
  csrfToken: string;
  amountPaise: number;
  paymentState: string;
  dueDate: string;
};
export function Payment({
  bag,
  buyer,
  edit,
  policyVersion,
}: {
  bag: Bag;
  buyer: Buyer;
  policyVersion: string;
  edit: () => void;
}) {
  const [session, set] = useState<Session>();
  const [closed, close] = useState(false);
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  async function call(path: string, data?: object) {
    const res = await fetch('/api/v1/checkout' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        'content-type': 'application/json',
        'Idempotency-Key': key,
        'X-CSRF-Token': session?.csrfToken ?? '',
      },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) throw Error(result.message);
    return result.data;
  }
  async function run(action: string) {
    wait(true);
    fail('');
    try {
      if (action === 'fail') {
        await call('/local', { failure: true });
        fail('Payment failed. Your bag is saved.');
        close(true);
        return;
      }
      const next: Session =
        action === 'open'
          ? await call('', { lines: payload(bag.lines), buyer, policyVersion, accepted: true })
          : action === 'check'
            ? await call('/state')
            : await call('/verify', await call('/local', {}));
      if (session && next.reference !== session.reference)
        throw Error('Another checkout is open. Check your order before paying.');
      if (next.paymentState === 'captured') {
        bag.save([]);
        bag.setAddress({});
      }
      set(next);
      close(false);
    } catch (e) {
      fail(
        e instanceof TypeError
          ? 'Connection lost. Reconnect to check the payment.'
          : e instanceof Error
            ? e.message
            : 'Check the payment.'
      );
      if (session) close(true);
    } finally {
      wait(false);
    }
  }
  if (session?.paymentState === 'captured')
    return (
      <section>
        <h2>Payment received</h2>
        <p>Order {session.reference}</p>
        <p>Product amount paid · {amount(session.amountPaise)}</p>
        <p>Delivery due by {session.dueDate} in India.</p>
        <p>We will email your receipt after confirmation.</p>
        <a href="/status">Check order status</a>
      </section>
    );
  return (
    <section>
      <h2>{session ? 'Razorpay test checkout' : 'Review'}</h2>
      <p>{Object.values(buyer).join(' · ')}</p>
      {session && <p>Order {session.reference}</p>}
      {notice}
      <p>Local simulation only. No money will move.</p>
      {error && <p role="alert">{error}</p>}
      {busy ? (
        <p role="status">We are checking your payment. Please do not pay again.</p>
      ) : !session ? (
        <>
          <button onClick={edit}>Edit details</button>
          <button className="action" disabled={!bag.quote} onClick={() => run('open')}>
            Pay {bag.quote && amount(bag.quote.productPaise)}
          </button>
        </>
      ) : closed ? (
        <>
          <p>Your bag is saved. Check the payment before trying again.</p>
          <button className="action" onClick={() => run('check')}>
            Check payment
          </button>
        </>
      ) : (
        <>
          <button className="action" onClick={() => run('pay')}>
            Simulate payment of {amount(session.amountPaise)}
          </button>
          <button onClick={() => run('fail')}>Simulate failure</button>
          <button onClick={() => close(true)}>Close checkout</button>
        </>
      )}
    </section>
  );
}
