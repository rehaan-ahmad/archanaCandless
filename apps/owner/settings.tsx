import { useState } from 'react';
import { useData } from '@candles/ui';
import type { PageCopy } from '@candles/domain';
import { useAction } from './orders';
type Page = { section: string; version: number; published: boolean; body: PageCopy };
export function Content({ token }: { token: string }) {
  const { data, status } = useData<{ items: Page[] }>('owner/content');
  const [name, choose] = useState('hero');
  const page = data?.items.find((p) => p.section === name);
  return (
    <section className="work">
      {status}
      <label>
        Section
        <select value={name} onChange={(e) => choose(e.target.value)}>
          {data?.items.map((p) => (
            <option value={p.section} key={p.section}>
              {p.section} · {p.version === 0 ? 'Test copy' : p.published ? 'Published' : 'Draft'}
            </option>
          ))}
        </select>
      </label>
      {page && <PageForm key={name} token={token} page={page} />}
      <p>Use the featured rank in Products to change the home page order.</p>
    </section>
  );
}
function PageForm({ page, token }: { page: Page; token: string }) {
  const { status, busy, run } = useAction(token);
  const [title, setTitle] = useState(page.body.title),
    [text, setText] = useState(page.body.text);
  const save = (publish: boolean) =>
    run(
      'content/' + page.section,
      { expectedVersion: page.version, body: { title, text }, publish },
      'PUT'
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
    >
      <label>
        Heading
        <input maxLength={100} required value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Text
        <textarea
          rows={6}
          maxLength={['hero', 'announcement'].includes(page.section) ? 100 : 8000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <details>
        <summary>Preview</summary>
        <h2>{title}</h2>
        <p className="exact">{text}</p>
      </details>
      <div className="work-nav">
        <button disabled={busy}>Save draft</button>
        <button disabled={busy} type="button" className="action" onClick={() => save(true)}>
          Publish locally
        </button>
      </div>
      {status}
    </form>
  );
}
export function Settings({ token }: { token: string }) {
  const { data, status } = useData<{
    paused: boolean;
    version: number;
    originPin: string;
    storageFull: boolean;
  }>('owner/settings');
  const action = useAction(token);
  if (!data) return status;
  return (
    <section className="work">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          action.run(
            'settings',
            { version: data.version, paused: form.has('paused'), originPin: form.get('originPin') },
            'PUT'
          );
        }}
      >
        <label>
          Dispatch PIN
          <input
            name="originPin"
            inputMode="numeric"
            defaultValue={data.originPin}
            required
            pattern="[1-9][0-9]{5}"
          />
        </label>
        <label className="verify">
          <input type="checkbox" name="paused" defaultChecked={data.paused} />
          Pause new orders
        </label>
        <p>Existing payments and order status stay available.</p>
        <button className="action" disabled={action.busy}>
          Save settings
        </button>
        {action.status}
      </form>
      <h2>Local services</h2>
      <p>Database · {data.storageFull ? 'Limit reached' : 'Local D1'}</p>
      <p>Razorpay · Test simulation</p>
      <p>Mail · Local inbox</p>
      <p>Files · Private local storage</p>
      <p>Live collection and paid upgrades are off.</p>
    </section>
  );
}
