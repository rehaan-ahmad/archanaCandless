import { StatusPage, Postage } from './status';
import { createRoot } from 'react-dom/client';
import {
  Shell,
  useData,
  amount as money,
  photoUrl,
  Popup,
  ArrowRight,
  Flower2,
  Gift,
  Tag,
  SlidersHorizontal,
} from '@candles/ui';
import { BagPage, useBag, useNavigation, Configure, type Bag } from './bag';
import { Checkout } from './checkout';
import { useEffect, useState } from 'react';
import { useStore, type Candle } from './data';
import hero from './images/hero.webp';
import portrait from './images/portrait.webp';
import gift from './images/gift.webp';
import rose from './images/jar-0.webp';
import lime from './images/jar-1.webp';
import { copy, type PageCopy, type Section, filterProducts, type Draft } from '@candles/domain';
import olive from './images/jar-3.webp';
import './store.css';

type Collection = { items: Candle[] };
function Products({ items }: Collection) {
  return (
    <div className="products">
      {items.map(({ id, slug, name, scent, photo, alt, price, variable }) => (
        <article key={id}>
          <a href={'/p/' + slug} aria-label={'View ' + name}>
            <img src={photoUrl(photo)} loading="lazy" width="627" height="627" alt={alt} />
            <h3>{name}</h3>
          </a>
          <small>{scent}</small>
          <div>
            {variable ? 'From ' : ''}
            {money(price)}
          </div>
        </article>
      ))}
    </div>
  );
}
function Product({ candle, bag }: { candle?: Candle; bag: Bag }) {
  const [item, setItem] = useState<Draft | null>();
  useEffect(() => {
    if (!candle) return;
    const controller = new AbortController();
    fetch('/api/v1/products/' + candle.slug, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()).data;
      })
      .then((data) => {
        if (!controller.signal.aborted) setItem(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setItem(null);
      });
    return () => controller.abort();
  }, [candle]);
  return (
    <div className="wrap">
      <a className="back-link" href="/shop">
        ← Collection
      </a>
      {!candle ? (
        <p role="alert">This candle is unavailable.</p>
      ) : item === null ? (
        <button onClick={() => location.reload()}>Try again</button>
      ) : item ? (
        <Configure item={item} candle={candle} bag={bag} />
      ) : (
        <p role="status">Loading…</p>
      )}
    </div>
  );
}
function Support({ section }: { section: string }) {
  const { data, status } = useData<{ body: PageCopy }>('content/' + section);
  return (
    <section className="wrap bag-page">
      {status}
      {data && (
        <>
          <h1>{data.body.title}</h1>
          <p className="exact">{data.body.text}</p>
          <small>Local test copy · Pending owner approval</small>
          <a href="/checkout">Return to checkout</a>
        </>
      )}
    </section>
  );
}
function Home({ items }: Collection) {
  const heroText = useData<{ body: PageCopy }>('content/hero').data?.body ?? copy.hero;
  const announcement = useData<{ body: PageCopy }>('content/announcement').data?.body.text;

  return (
    <>
      {announcement && <p className="band">{announcement}</p>}
      <section className="hero">
        <picture>
          <source media="(max-width:767px)" srcSet={portrait} />
          <img
            width="1774"
            height="887"
            fetchPriority="high"
            src={hero}
            alt="A lit amber candle beside deep red roses"
          />
        </picture>
        <div>
          <h1>
            {heroText.title}
            <br />
            <em>{heroText.text}</em>
          </h1>
          <a className="action" href="/shop">
            Explore candles <ArrowRight />
          </a>
        </div>
      </section>
      <div className="wrap tiles">
        {[
          [rose, 'Rose candles', '/shop?scent=Rose'],
          [lime, 'Candle care', '/care'],
          [gift, 'Personalised gifts', '#gifts'],
        ].map(([src, title, href]) => (
          <a href={href} key={title}>
            <img src={src} loading="lazy" alt="" />
            {title}
            <ArrowRight />
          </a>
        ))}
      </div>
      <section className="band">
        <h2>From your choice to our workshop</h2>Choose a scent. Add a label. Review your order.
      </section>
      <section className="wrap featured">
        <h2>Featured candles</h2>
        <Products items={items.slice(0, 8)} />
      </section>
      <section className="wrap split" id="gifts">
        <img
          src={gift}
          width="1152"
          height="768"
          alt="A candle in an open gift box with burgundy ribbon"
          loading="lazy"
        />
        <div>
          <h2>A note on the jar</h2>
          <p>See how a name or a short message looks in a sample order.</p>
          <a href={items.some((c) => c.slug === 'rose-jar') ? '/p/rose-jar' : '/shop'}>
            View a personalised gift <ArrowRight />
          </a>
        </div>
      </section>
    </>
  );
}
function Shop({ items: candles }: Collection) {
  const [search, setSearch] = useState(location.search);
  useEffect(() => {
    const sync = () => setSearch(location.search);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const params = new URLSearchParams(search);
  const sort = params.get('sort') ?? '';
  const items = filterProducts(candles, {
    ...Object.fromEntries(params),
    minPaise: params.has('minPaise') ? Number(params.get('minPaise')) : undefined,
    maxPaise: params.has('maxPaise') ? Number(params.get('maxPaise')) : undefined,
  });
  function change(key: string, value: string) {
    if (value) params.set(key, value);
    else params.delete(key);
    history.pushState(null, '', params.size ? '?' + params.toString() : location.pathname);
    setSearch(location.search);
  }
  const filter = (
    <div className="facets">
      {(['category', 'scent', 'size'] as const).map((key) => {
        const values = new Map(
          candles
            .filter((c) => c[key])
            .sort((a, b) =>
              key === 'category'
                ? a.categoryPosition - b.categoryPosition || a.category.localeCompare(b.category)
                : a[key].localeCompare(b[key])
            )
            .map((c) => [key === 'category' ? c.categorySlug : c[key], c[key]])
        );
        if (!values.size) return null;
        return (
          <label key={key}>
            {key[0].toUpperCase() + key.slice(1)}
            <select
              value={params.get(key) ?? ''}
              onChange={(e) => {
                change(key, e.target.value);
                e.currentTarget.closest('dialog')?.close();
              }}
            >
              <option value="">All {key === 'category' ? 'categories' : key + 's'}</option>
              {[...values].map(([id, label]) => (
                <option value={id} key={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <form
        key={search}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          for (const key of ['minPaise', 'maxPaise']) {
            const value = form.get(key);
            if (value) params.set(key, String(Math.round(Number(value) * 100)));
            else params.delete(key);
          }
          change('sort', sort);
          event.currentTarget.closest('dialog')?.close();
        }}
      >
        {['minPaise', 'maxPaise'].map((key, i) => (
          <label key={key}>
            {i ? 'Max ₹' : 'Min ₹'}
            <input
              type="number"
              min="0"
              step="0.01"
              name={key}
              defaultValue={params.has(key) ? Number(params.get(key)) / 100 : ''}
            />
          </label>
        ))}
        <button>Apply</button>
      </form>
    </div>
  );
  return (
    <div className="wrap">
      <section className="split collection">
        <img width="627" height="627" src={olive} alt="Olive jar with fresh lime" />
        <div>
          <h1>The collection</h1>
          <p>Explore rose and lime candles for a personalised gift.</p>
          <div className="options">
            <span>
              <Flower2 />
              Scent
            </span>
            <span>
              <Tag />
              Label
            </span>
            <span>
              <Gift />
              Gift box
            </span>
          </div>
        </div>
      </section>
      <div className="filters">
        <span role="status">
          {items.length} {items.length === 1 ? 'result' : 'results'}
        </span>
        <div className="filter">{filter}</div>
        <div className="sheet">
          <Popup
            label="Filters"
            trigger={
              <>
                <SlidersHorizontal />
                Filters
              </>
            }
          >
            <h2>Filters</h2>
            {filter}
          </Popup>
        </div>
        <label>
          Sort
          <select value={sort} onChange={(e) => change('sort', e.target.value)}>
            <option value="">Featured</option>
            <option value="newest">Newest</option>
            <option value="low">Price ↑</option>
            <option value="high">Price ↓</option>
          </select>
        </label>
      </div>
      {!items.length && <p role="alert">No candles match these filters.</p>}
      {params.has('q') && <p>Search results for “{params.get('q')}”</p>}
      {params.size > 0 && <a href="/shop">Clear filters</a>}
      <Products items={items} />
      <p className="count">
        Showing {items.length} of {items.length} candles
      </p>
    </div>
  );
}
function Store() {
  const url = useNavigation();
  const path = url.pathname;
  const data = useStore();
  const bag = useBag(data?.items);
  const candle = data?.items.find((c) => c.slug === path.slice(3));
  const section = path.split('/').at(-1)!;
  const support = path.startsWith('/policies/') || ['/care', '/contact'].includes(path);
  useEffect(() => {
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = location.origin + path;
    document.head.append(canonical);
    return () => canonical.remove();
  }, [path]);
  const title = support
    ? (copy[section as Section]?.title ?? 'Support')
    : ((
        {
          '/postage': 'Shipping payment',
          '/status': 'Order status',
          '/shop': 'Collection',
          '/checkout': 'Checkout',
          '/bag': 'Bag',
          '/policies/terms': 'Test terms',
          '/': 'Home',
        } as Record<string, string>
      )[path] ??
      candle?.name ??
      'Candle');
  return (
    <Shell
      title={title}
      bag={<BagPage bag={bag} compact />}
      count={bag.lines.reduce((n, l) => n + l.quantity, 0)}
    >
      {path === '/postage' ? (
        <Postage />
      ) : path === '/status' ? (
        <StatusPage />
      ) : support ? (
        <Support key={section} section={section} />
      ) : path === '/checkout' ? (
        <Checkout bag={bag} />
      ) : path === '/bag' ? (
        <BagPage bag={bag} />
      ) : data === null ? (
        <p role="alert">
          Could not load products. <button onClick={() => location.reload()}>Try again</button>
        </p>
      ) : !data ? (
        <p role="status">Loading…</p>
      ) : path.startsWith('/p/') ? (
        <Product key={path + url.search + candle?.revision} bag={bag} candle={candle} />
      ) : path === '/shop' ? (
        <Shop items={data.items} />
      ) : (
        <Home items={data.items} />
      )}
    </Shell>
  );
}
createRoot(document.getElementById('root')!).render(<Store />);
