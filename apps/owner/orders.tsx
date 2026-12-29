import { Fulfilment } from './shipping';
import { useRef, useState } from 'react';
import { amount, useData } from '@candles/ui';
import type { OrderView } from '../api/orders';
import './orders.css';
async function change(path: string, token: string, body: object, method: string, key: string) {
  const res = await fetch('/api/v1/owner/' + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'X-CSRF-Token': token,
      'Idempotency-Key': key,
    },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.message ?? 'Check the request.');
  return result.data;
}
export function useAction(token: string) {
  const [busy, set] = useState(false),
    [error, fail] = useState('');
  // Reuse the operation key if a response is lost. A successful action reloads this view.
  const attempts = useRef(new Map<string, string>());
  const active = useRef(false);
  async function run(path: string, input: object, method = 'POST') {
    if (active.current) return;
    active.current = true;
    const action = JSON.stringify([method, path, input]);
    const key = attempts.current.get(action) ?? crypto.randomUUID();
    attempts.current.set(action, key);
    set(true);
    fail('');
    try {
      await change(path, token, input, method, key);
      location.reload();
    } catch (e) {
      active.current = false;
      set(false);
      fail(
        e instanceof TypeError
          ? 'Response lost. Retry the same request or reload to check the order.'
          : e instanceof Error
            ? e.message
            : 'Reload before trying again.'
      );
    }
  }
  const status = busy ? <p role="status">Updating…</p> : error ? <p role="alert">{error}</p> : null;
  return { run, status, busy };
}
function deadline(due: string, eta?: string) {
  if (!due) return 'Awaiting payment';
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const left = (Date.parse(due) - Date.parse(today)) / 86400000;
  return (
    (left < 0 ? 'Late' : left < 3 ? 'Urgent' : left <= 5 ? 'Check now' : 'On time') +
    ' · ' +
    left +
    ' days left · ' +
    due +
    (eta && eta > due ? ' · Delay predicted' : '')
  );
}
type Row = Pick<OrderView, 'reference' | 'state' | 'due_date' | 'product_paise' | 'id'> & {
  eta?: string;
};
export function Queue({
  production = false,
  home = false,
}: {
  production?: boolean;
  home?: boolean;
}) {
  const query = new URLSearchParams(home ? 'state=awaiting_confirmation' : location.search);
  const { data, status } = useData<{ items: Row[]; nextCursor: string | null }>(
    'owner/orders?' + query
  );
  const rows = data?.items.filter(
    (o) => !production || ['confirmed', 'making', 'packed'].includes(o.state)
  );
  const next = new URLSearchParams(query);
  if (data?.nextCursor) next.set('cursor', data.nextCursor);
  return (
    <section className="work">
      {home ? (
        <h2>Awaiting confirmation</h2>
      ) : (
        <form className="work-nav">
          <label>
            Order reference
            <input type="search" name="q" defaultValue={query.get('q') ?? ''} />
          </label>
          <label>
            State
            <select name="state" defaultValue={query.get('state') ?? ''}>
              <option value="">All states</option>
              {[
                'awaiting_payment',
                'awaiting_confirmation',
                'confirmed',
                'making',
                'packed',
                'dispatched',
                'delivered',
                'cancelled',
              ].map((s) => (
                <option value={s} key={s}>
                  {s.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <button>Search</button>
        </form>
      )}
      {status}
      {rows?.length === 0 && <p>No matching orders.</p>}
      {rows?.map((o) => (
        <a className="order-row" href={'/orders/' + o.id} key={o.id}>
          <strong>{o.reference}</strong>
          <span>
            {o.state.replaceAll('_', ' ')} · {amount(o.product_paise)}
          </span>
          <small>
            {['delivered', 'cancelled'].includes(o.state)
              ? o.due_date
              : deadline(o.due_date, o.eta)}
          </small>
        </a>
      ))}
      {data?.nextCursor && <a href={'/orders?' + next}>Next orders</a>}
    </section>
  );
}
const actions: Record<string, [string, string]> = {
  awaiting_confirmation: ['confirm', 'Confirm order and send receipt'],
  confirmed: ['start', 'Start production'],
  making: ['pack', 'Mark packed'],
};
export function Detail({ token }: { token: string }) {
  const id = location.pathname.split('/').at(-1)!;
  const { data: o, status } = useData<OrderView>('owner/orders/' + id);
  const action = useAction(token);
  if (!o) return status;
  const step = actions[o.state];
  return (
    <article className="work">
      <div className="production">
        <h2>{o.reference}</h2>
        <p>Delivery due · {o.due_date ?? 'Pending payment'}</p>
        {o.lines.map((line, i) => (
          <div className="work-item" key={i}>
            <strong>
              {line.quantity} × {line.name}
            </strong>
            {line.selections.map((s) => (
              <div className="exact" key={s.groupId}>
                {s.groupLabel ?? s.groupId} · {s.display ?? String(s.value)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <button onClick={() => window.print()}>Print production sheet</button>
      <h3>{o.state.replaceAll('_', ' ')}</h3>
      <p>{Object.values(o.buyer).join(' · ')}</p>
      {o.payments.map((p) => (
        <p key={p.id}>
          {p.purpose} · {amount(p.amount_paise)} · {p.state} {p.provider_payment}
        </p>
      ))}
      {step && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.run('orders/' + id + '/' + step[0], { version: o.version });
          }}
        >
          {step[0] === 'confirm' && (
            <label className="verify">
              <input type="checkbox" required />I checked payment, options, PIN and delivery time.
            </label>
          )}
          <button className="action" disabled={action.busy}>
            {step[1]}
          </button>
        </form>
      )}
      {action.status}
      {o.receipt && (
        <a href={'/api/v1/owner/orders/' + id + '/receipt'}>Download receipt {o.receipt.number}</a>
      )}
      <Fulfilment order={o} token={token} />
      <h3>Messages</h3>
      {o.mail.map((m) => (
        <p key={m.id}>
          {m.template} · {m.state}
        </p>
      ))}
      <h3>History</h3>
      {o.history.map((a, i) => (
        <p key={i}>
          {a.action} · {new Date(a.event_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}{' '}
          IST
        </p>
      ))}
    </article>
  );
}
type Message = {
  id: string;
  subject: string;
  plain: string;
  attachment: string;
  orderId: string;
  role: string;
  template: string;
};
export function Mail({ token }: { token: string }) {
  const query = new URLSearchParams(location.search);
  const { data, status } = useData<{
    items: (OrderView['mail'][number] & {
      recipient_role: string;
      attempts: number;
      last_code: string | null;
      order_id: string;
    })[];
    nextCursor: string | null;
  }>('owner/mail?' + query);
  if (data?.nextCursor) query.set('cursor', data.nextCursor);
  const inbox = useData<Message[]>('owner/local-inbox');
  const { run, busy, status: result } = useAction(token);
  return (
    <section className="work">
      {status}
      {result}
      <button className="action" disabled={busy} onClick={() => run('local-inbox', {})}>
        Send to local inbox
      </button>
      {data?.items.map((m) => (
        <div className="work-item" key={m.id}>
          <a href={'/orders/' + m.order_id}>{m.template}</a> · {m.state} · {m.recipient_role} ·
          Attempts {m.attempts}
          {m.last_code && <span> · {m.last_code}</span>}
          {!['shipping.request', 'shipping.reminder', 'refund'].includes(m.template) &&
            ['review', 'sent'].includes(m.state) && (
              <form
                className="work-nav"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    'mail/' + m.id + '/resend',
                    Object.fromEntries(new FormData(e.currentTarget))
                  );
                }}
              >
                <label>
                  Reason after checking sent mail
                  <input name="reason" required />
                </label>
                <button>Resend</button>
              </form>
            )}
        </div>
      ))}
      {data?.nextCursor && <a href={'/mail?' + query}>Older messages</a>}
      <h2>Local inbox</h2>
      {inbox.status}
      {inbox.data?.map((m) => (
        <div className="work-item" key={m.id}>
          <small>{m.role}</small>
          <h3>{m.subject}</h3>
          <p className="exact">
            {m.plain
              .split(
                /(http:\/\/localhost:(?:(?:1?5173)\/(?:status#token=[a-f0-9]{64}|postage#token=link_test_[a-f0-9-]{36})|(?:1?5174)\/orders\/[a-f0-9-]{36}))(?=[\s.]|$)/
              )
              .map((part, i) =>
                i % 2 ? (
                  <a key={i} href={part}>
                    {part.includes('/postage')
                      ? 'Open test payment link'
                      : part.includes('/status')
                        ? 'View order status'
                        : 'Open order'}
                  </a>
                ) : (
                  part
                )
              )}
          </p>
          {m.attachment && m.template !== 'confirmed' && (
            <a href={'/api/v1/owner/orders/' + m.orderId + '/evidence/' + m.attachment}>
              Private attachment
            </a>
          )}
          {m.template === 'confirmed' && (
            <a href={'/api/v1/owner/orders/' + m.orderId + '/receipt'}>Receipt PDF</a>
          )}
        </div>
      ))}
    </section>
  );
}
