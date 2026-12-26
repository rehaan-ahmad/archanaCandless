import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Menu, Search, ShoppingBag, Sun, Moon, Monitor, X } from 'lucide-react';
import seal from '../../assets/brand/seal.png';
import wordmark from '../../assets/brand/wordmark.png';
import '../../contracts/theme.css';
import './shell.css';
export { ArrowRight, Flower2, Gift, Tag, SlidersHorizontal } from 'lucide-react';

export function Popup({
  label,
  trigger,
  children,
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const trigger = triggerRef.current!;
    const observer = new ResizeObserver(() => {
      if (dialog.current?.open && !trigger.getClientRects().length) {
        dialog.current.close();
        document.querySelector<HTMLElement>('header .logo')?.focus();
      }
    });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => dialog.current?.showModal()}
      >
        {trigger}
      </button>
      <dialog ref={dialog} aria-label={label}>
        <button
          type="button"
          className="close"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {children}
      </dialog>
    </>
  );
}
function Theme() {
  const [mode, setMode] = useState(document.documentElement.dataset.theme ?? 'system');
  const Icon = mode === 'light' ? Sun : mode === 'dark' ? Moon : Monitor;
  return (
    <label className="theme">
      <Icon />
      <select
        aria-label="Theme"
        value={mode}
        onChange={(e) => {
          const next = e.target.value;
          setMode(next);
          if (next === 'system') delete document.documentElement.dataset.theme;
          else document.documentElement.dataset.theme = next;
          try {
            localStorage.setItem('theme', next);
          } catch {
            /* Retain the setting for this page. */
          }
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
function SearchForm() {
  return (
    <form action="/shop" role="search">
      <label>
        Search candles
        <input name="q" type="search" />
      </label>
      <button className="action">Search</button>
    </form>
  );
}
export function Shell({
  title,
  children,
  bag,
  count,
  locked = false,
}: {
  title: string;
  children: ReactNode;
  bag?: ReactNode;
  count?: number;
  locked?: boolean;
}) {
  const owner = !bag;
  const links = owner ? (
    <>
      <a href="/">Dashboard</a>
      <a href="/products">Products</a>
      <a href="/categories">Categories</a>
      <a href="/#mail" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>
        Local mail
      </a>
    </>
  ) : (
    <>
      <a href="/shop">Collection</a>
      <a href="/checkout">Checkout</a>
    </>
  );
  useEffect(() => {
    document.title = title + ' · अर्चना Candles';
  }, [title]);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <div className="wrap mast">
          {locked ? (
            <div />
          ) : (
            <nav aria-label="Main">
              <div className="mobile">
                <Popup label="Menu" trigger={<Menu />}>
                  <h2>Menu</h2>
                  {links}
                  {!owner && <SearchForm />}
                </Popup>
              </div>
              <div className="desktop">
                {owner ? (
                  links
                ) : (
                  <>
                    <Popup label="Search" trigger={<Search />}>
                      <SearchForm />
                    </Popup>
                    <a href="/shop">Collection</a>
                  </>
                )}
              </div>
            </nav>
          )}
          <a href="/" className="logo">
            <picture>
              <source media="(max-width:767px)" srcSet={seal} />
              <img src={wordmark} alt="अर्चना Candles" />
            </picture>
          </a>
          <div className="tools">
            <Theme />
            {bag && (
              <Popup
                label="Bag"
                trigger={
                  <>
                    <ShoppingBag />
                    <span className="desktop">Bag ({count})</span>
                  </>
                }
              >
                {bag}
              </Popup>
            )}
          </div>
        </div>
      </header>
      <main id="main" className={owner ? 'owner wrap' : ''}>
        {owner && <h1>{title}</h1>}
        {children}
      </main>
      <footer>
        <div className="wrap">
          <a href="/">
            <img width="68" height="68" src={seal} alt="" />
            <span>
              <span lang="hi">अर्चना</span> Candles
            </span>
          </a>
          {!locked && <nav aria-label="Footer">{links}</nav>}
          {!owner && (
            <nav aria-label="Help">
              <a href="/status">Order status</a>
              <a href="/care">Care</a>
              <a href="/contact">Contact</a>
              <a href="/policies/delivery">Delivery</a>
              <a href="/policies/returns">Returns</a>
              <a href="/policies/privacy">Privacy</a>
              <a href="/policies/terms">Terms</a>
              <a href="/policies/receipts">Receipts</a>
            </nav>
          )}
          <small>Local preview · Test data only</small>
        </div>
      </footer>
    </>
  );
}
export function useData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch('/api/v1/' + path)
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((result) => setData(result.data))
      .catch(() => setFailed(true));
  }, [path]);
  return {
    data,
    status: failed ? (
      <p role="alert">
        Service unavailable. <button onClick={() => location.reload()}>Retry</button>
      </p>
    ) : !data ? (
      <p role="status">Loading…</p>
    ) : null,
  };
}
export { ProductView, photoUrl, amount } from './product';
