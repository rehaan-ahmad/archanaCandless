import { Settings, Content } from './settings';
import { amount } from '@candles/ui';
import { Queue, Detail, Mail } from './orders';
import { Catalogue } from './catalogue';
import { createRoot } from 'react-dom/client';
import { useState, useEffect, type FormEvent } from 'react';
import { Shell, useData } from '@candles/ui';

async function ownerRequest(path: string, init?: RequestInit) {
  const response = await fetch('/api/v1/owner/' + path, init);
  if (!response.ok)
    throw Error(
      response.status === 429
        ? 'Too many attempts. Try again in one minute.'
        : 'Access denied. Check your local code.'
    );
  return (await response.json()).data;
}
function Login({ signedIn }: { signedIn: (token: string) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const credential = String(new FormData(form).get('credential')).trim();
    form.reset();
    setBusy(true);
    try {
      const { nonce } = await ownerRequest('challenge');
      const { csrfToken } = await ownerRequest('login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nonce, credential }),
      });
      signedIn(csrfToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
      setBusy(false);
    }
  }
  return (
    <Shell title="Owner sign-in" locked>
      <form className="login" onSubmit={submit}>
        <p>
          Use the private code in <code>.local/owner-code</code> on this computer.
        </p>
        <label>
          Local access code
          <input name="credential" type="password" required autoComplete="off" maxLength={256} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="action" disabled={busy}>
          Sign in
        </button>
      </form>
    </Shell>
  );
}
function Dashboard({ csrfToken }: { csrfToken: string }) {
  const { data, status } = useData<{
    storageAlert: string | null;
    paused: boolean;
    product: number;
    shipping: number;
    refunds: number;
    paymentIssues: number;
    mailIssues: number;
    shippingDue: number;
  }>('owner/summary');
  const mail = useData<{ items: { id: string; template: string; state: string }[] }>('owner/mail');
  const [failed, setFailed] = useState(false);
  async function logout() {
    try {
      await ownerRequest('logout', { method: 'POST', headers: { 'X-CSRF-Token': csrfToken } });
      location.replace('/');
    } catch {
      setFailed(true);
    }
  }
  const path = location.pathname;
  const title =
    (
      {
        '/content': 'Content',
        '/settings': 'Settings',
        '/orders': 'Orders',
        '/production': 'Production',
        '/mail': 'Mail',
        '/products': 'Products',
        '/categories': 'Categories',
        '/': 'Owner dashboard',
      } as Record<string, string>
    )[path] ?? 'Order details';
  return (
    <Shell title={title}>
      <nav className="work-nav">
        <a href="/orders">Orders</a>
        <a href="/production">Production</a>
        <a href="/mail">Mail queue</a>
        <a href="/content">Content</a>
        <a href="/settings">Settings</a>
      </nav>
      {path === '/content' ? (
        <Content token={csrfToken} />
      ) : path === '/settings' ? (
        <Settings token={csrfToken} />
      ) : path === '/mail' ? (
        <Mail token={csrfToken} />
      ) : path.startsWith('/orders/') ? (
        <Detail token={csrfToken} />
      ) : path === '/orders' || path === '/production' ? (
        <Queue production={path === '/production'} />
      ) : ['/categories', '/products'].includes(location.pathname) ? (
        <Catalogue token={csrfToken} products={location.pathname === '/products'} />
      ) : (
        <>
          {status}
          {data && (
            <>
              {data.storageAlert && <p role="alert">{data.storageAlert}</p>}
              <div className="row">
                <strong>Live payments</strong>Off
              </div>
              {data.paused && <p role="alert">New orders are paused.</p>}
              {data.mailIssues > 0 && <p role="alert">Check {data.mailIssues} mail jobs.</p>}
              {data.paymentIssues > 0 && (
                <p role="alert">Check {data.paymentIssues} payment events before dispatch.</p>
              )}
              <div className="parcel">
                <div>
                  Product payments
                  <br />
                  <strong>{amount(data.product)}</strong>
                </div>
                <div>
                  Shipping payments
                  <br />
                  <strong>{amount(data.shipping)}</strong>
                </div>
                <div>
                  Processed refunds
                  <br />
                  <strong>{amount(data.refunds)}</strong>
                </div>
              </div>
              <p>Shipping payments due · {data.shippingDue}</p>
              <Queue home />
              <h2 id="mail">Local mail</h2>
              {mail.status}
              {mail.data?.items.map((message, i) => (
                <p key={i}>
                  {message.template} · {message.state}
                </p>
              ))}
              {mail.data?.items.length === 0 && <p>No test messages.</p>}
            </>
          )}
        </>
      )}
      <button className="action" onClick={logout}>
        Sign out
      </button>
      {failed && <p role="alert">Could not confirm sign-out. Reload this page.</p>}
    </Shell>
  );
}
function Owner() {
  const [token, setToken] = useState<string>();
  useEffect(() => {
    ownerRequest('session')
      .then(({ csrfToken }) => setToken(csrfToken))
      .catch(() => setToken(''));
  }, []);
  useEffect(() => {
    if (!token) return;
    const expire = window.setTimeout(() => setToken(''), 30 * 60_000);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('pageshow', restore);
    return () => {
      clearTimeout(expire);
      window.removeEventListener('pageshow', restore);
    };
  }, [token]);
  if (token === undefined) return <p role="status">Checking session…</p>;
  return token ? <Dashboard csrfToken={token} /> : <Login signedIn={setToken} />;
}
createRoot(document.getElementById('root')!).render(<Owner />);
