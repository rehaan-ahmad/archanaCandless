import { useEffect, useState } from 'react';
import { amount } from '@candles/ui';
type Status = {
  reference: string;
  state: string;
  dueDate: string;
  contact: string;
  address: string;
  paymentSummary: { purpose: string; amountPaise: number }[];
  nextAction: string;
  shipment?: { tracking: string; carrier: string; state: string; method: string; postage: number };
  refunds: { state: string; paise: number }[];
};
export function StatusPage() {
  const [token, setToken] = useState(() =>
    new URLSearchParams(location.hash.slice(1)).get('token')
  );
  const [order, set] = useState<Status>();
  const [message, show] = useState('');
  async function load() {
    const r = await fetch('/api/v1/status');
    if (r.ok) set((await r.json()).data);
  }
  useEffect(() => {
    history.replaceState(null, '', '/status');
    if (!token) load().catch(() => show('Try again.'));
  }, []);
  async function send(path: string, data: object) {
    try {
      const res = await fetch('/api/v1/access/' + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw Error();
      if (path === 'exchange') await load();
      else show('If the details match, we will send a private link.');
    } catch {
      show('Request a new link.');
    } finally {
      setToken(null);
    }
  }
  return (
    <section className="wrap bag-page">
      <h1>Order status</h1>
      {message && <p role="status">{message}</p>}
      {token ? (
        <button className="action" onClick={() => send('exchange', { token })}>
          Open private order
        </button>
      ) : order ? (
        <>
          <h2>{order.reference}</h2>
          <p>
            {order.state.replaceAll('_', ' ')} · Delivery due by {order.dueDate}
          </p>
          <p>
            Phone {order.contact} · PIN {order.address}
          </p>
          {order.paymentSummary.map((p) => (
            <p key={p.purpose}>
              {p.purpose} paid · {amount(p.amountPaise)}
            </p>
          ))}
          {order.refunds.map((r, i) => (
            <p key={i}>
              Refund · {amount(r.paise)} · {r.state}
            </p>
          ))}
          {order.shipment && (
            <p>
              {order.shipment.carrier} · {order.shipment.method} · {amount(order.shipment.postage)}{' '}
              · {order.shipment.state} {order.shipment.tracking}
            </p>
          )}
          <p>{order.nextAction}</p>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send('request', Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          <label>
            Order reference
            <input name="reference" required />
          </label>
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          <button className="action">Request a new link</button>
        </form>
      )}
    </section>
  );
}
