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
  const { data, status } = useData<{ storageFull: boolean }>('owner/summary');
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
      </nav>
      {path === '/mail' ? (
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
              {data.storageFull && <p role="alert">Storage limit reached. Payments paused.</p>}
              <div className="row">
                <strong>Live payments</strong>Off
              </div>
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
