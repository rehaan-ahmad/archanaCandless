import { useState } from 'react';
import type { OrderView } from '../api/orders';
import { amount } from '@candles/ui';
import { useAction } from './orders';
function Document({
  order,
  token,
  name,
  label,
}: {
  order: string;
  token: string;
  name: string;
  label: string;
}) {
  const [id, set] = useState(''),
    [error, fail] = useState('');
  return (
    <label>
      {label}
      <input
        type="file"
        accept="application/pdf,image/png,image/jpeg"
        required
        onChange={async (e) => {
          const file = e.target.files?.[0];
          set('');
          fail('');
          if (!file) return;
          try {
            const r = await fetch('/api/v1/owner/orders/' + order + '/evidence', {
              method: 'POST',
              headers: { 'content-type': file.type, 'X-CSRF-Token': token },
              body: file,
            });
            if (!r.ok) throw Error();
            set((await r.json()).data.id);
          } catch {
            fail('Choose a valid PDF, JPEG or PNG up to 5 MB.');
          }
        }}
      />
      <input type="hidden" name={name} value={id} />
      {id && <small>Private file ready</small>}
      {error && <span role="alert">{error}</span>}
    </label>
  );
}
const quoteFields = [
  ['grams', 'Packed weight (g)'],
  ['lengthMm', 'Length (mm)'],
  ['widthMm', 'Width (mm)'],
  ['heightMm', 'Height (mm)'],
  ['transitDays', 'Transit days'],
  ['postagePaise', 'Quoted postage (₹)'],
];
export function Fulfilment({ order: o, token }: { order: OrderView; token: string }) {
  const { run, status, busy } = useAction(token);
  const sh = o.shipment;
  const order = 'orders/' + o.id + '/',
    shipment = 'shipments/' + sh?.id + '/';
  const version = o.version;
  const file = { order: o.id, token };
  const dimensions = sh && JSON.parse(sh.measurements);
  function submit(path: string) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const values = new FormData(e.currentTarget);
      const body: Record<string, unknown> = { version };
      for (const [name, v] of values) {
        if (name.endsWith('File') && !v) return;
        body[name] = quoteFields.some(([key]) => key === name)
          ? name === 'postagePaise'
            ? Math.round(Number(v) * 100)
            : Number(v)
          : v;
      }
      run(path, body);
    };
  }
  return (
    <fieldset className="shipment" disabled={busy}>
      <legend>Fulfilment</legend>
      {o.state === 'packed' && !sh && (
        <form onSubmit={submit(order + 'quotes')}>
          <p>
            Check India Post first. Compare transit time to PIN {o.buyer.pin}. Use a written quote.
          </p>
          <div className="parcel">
            <label>
              Courier
              <input name="carrier" defaultValue="India Post" list="carriers" required />
              <datalist id="carriers">
                <option>India Post</option>
                <option>DTDC</option>
              </datalist>
            </label>
            <label>
              Service
              <input name="service" required />
            </label>
            {quoteFields.map(([name, label]) => (
              <label key={name}>
                {label}
                <input
                  required
                  type="number"
                  name={name}
                  min={name === 'postagePaise' ? 0.01 : 1}
                  step={name === 'postagePaise' ? 0.01 : 1}
                />
              </label>
            ))}
            <label>
              Collection
              <select name="method">
                <option value="razorpay">Razorpay Payment Link</option>
                <option value="direct">Direct to courier</option>
              </select>
            </label>
          </div>
          <Document {...file} name="quoteFile" label="Written quote" />
          <button className="action">Save private quote</button>
        </form>
      )}
      {sh && (
        <>
          <h3>
            {sh.carrier} · {sh.service}
          </h3>
          <p>
            {sh.grams} g · {dimensions.lengthMm} × {dimensions.widthMm} × {dimensions.heightMm} mm
          </p>
          <p>
            {dimensions.originPin ?? 'Origin not configured'} → {dimensions.destinationPin} ·{' '}
            {dimensions.transitDays} days · Expected {dimensions.eta}
          </p>
          {dimensions.eta > o.due_date && (
            <p role="alert">Delivery at risk. Check an alternative service.</p>
          )}
          <p>
            {amount(sh.postage)} · {sh.method} · {sh.state} {sh.tracking}
          </p>
          <a href={'/api/v1/owner/' + order + 'evidence/' + sh.quote_file}>View private quote</a>
          {sh.state === 'quoted' && (
            <button className="action" onClick={() => run(shipment + 'request', { version })}>
              Request shipping payment
            </button>
          )}
          {['quoted', 'requested'].includes(sh.state) && (
            <button onClick={() => run(shipment + 'withdraw', { version })}>Withdraw quote</button>
          )}
          {sh.state === 'requested' && sh.method === 'direct' && (
            <form onSubmit={submit(shipment + 'verify-direct')}>
              <p>Local courier test reference · direct-{sh.id}</p>
              <label>
                Courier reference
                <input required name="courierReference" />
              </label>
              <Document {...file} name="evidenceFile" label="Courier payment evidence" />
              <button className="action">Verify direct payment</button>
            </form>
          )}
          {sh.state === 'paid' && o.state === 'packed' && (
            <form onSubmit={submit(shipment + 'dispatch')}>
              <Document {...file} name="invoiceFile" label="Courier receipt" />
              <label>
                Tracking reference
                <input required name="tracking" />
              </label>
              <label className="verify">
                <input type="checkbox" required />
                Parcel handed to courier
              </label>
              <button className="action">Dispatch</button>
            </form>
          )}
          {o.state === 'dispatched' && (
            <button className="action" onClick={() => run(order + 'deliver', { version })}>
              Record verified delivery
            </button>
          )}
          {o.delivered_at && (
            <p>
              Delivered{' '}
              {new Date(o.delivered_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
            </p>
          )}
        </>
      )}
      {status}
      {!['cancelled', 'dispatched', 'delivered'].includes(o.state) && (
        <details>
          <summary>Cancel order</summary>
          <form onSubmit={submit(order + 'cancel')}>
            <label>
              Reason
              <input name="reason" required />
            </label>
            <button>Confirm cancellation</button>
          </form>
        </details>
      )}
      {o.payments
        .filter((p) => p.state === 'captured')
        .map((p) => (
          <details key={p.id}>
            <summary>Refund {p.purpose} payment</summary>
            <p>
              Sign in again if more than five minutes have passed. Use only the local simulation.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const values = new FormData(e.currentTarget);
                run('payments/' + p.id + '/refunds', {
                  reason: values.get('reason'),
                  paise: Math.round(Number(values.get('amount')) * 100),
                });
              }}
            >
              <label>
                Refund amount (₹)
                <input type="number" min="0.01" step="0.01" name="amount" required />
              </label>
              <label>
                Reason
                <input name="reason" required />
              </label>
              <button>Simulate refund</button>
            </form>
          </details>
        ))}
      {sh?.method === 'direct' && <p>Contact the courier for any direct payment refund.</p>}
      {o.refunds.map((r) => (
        <p key={r.id}>
          Refund · {amount(r.paise)} · {r.state} · {r.provider_ref}
        </p>
      ))}
    </fieldset>
  );
}
