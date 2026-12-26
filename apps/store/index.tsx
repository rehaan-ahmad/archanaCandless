import { createRoot } from 'react-dom/client';
import { Shell, Popup, ArrowRight, Flower2, Gift, Tag, SlidersHorizontal } from '@candles/ui';
import { Checkout, Summary, money } from './checkout';
import { useEffect, useState } from 'react';
import { useStore, type Candle, sampleLine } from './data';
import hero from './images/hero.webp';
import portrait from './images/portrait.webp';
import gift from './images/gift.webp';
import rose from './images/jar-0.webp';
import lime from './images/jar-1.webp';
import blush from './images/jar-2.webp';
import olive from './images/jar-3.webp';
import './store.css';

const images = new Map([
  ['test/rose', rose],
  ['test/lime', lime],
  ['test/ivory', lime],
  ['test/blush', blush],
  ['test/olive', olive],
]);
type Collection = { items: Candle[] };
function Products({ items }: Collection) {
  return (
    <div className="products">
      {items.map(({ id, name, scent, photo, alt, price }) => {
        const image = images.get(photo);
        return (
          <article key={id}>
            <Popup
              label={'View ' + name}
              trigger={
                image ? (
                  <img src={image} loading="lazy" width="627" height="627" alt={alt} />
                ) : (
                  <span>View {name}</span>
                )
              }
            >
              <h2>{name}</h2>
              {image && <img src={image} loading="lazy" alt={alt} />}
              <p>
                {scent} · From {money(price)}
              </p>
              <small>Sample candle · Ordering is off.</small>
            </Popup>
            <h3>{name}</h3>
            <small>{scent}</small>
            <div>From {money(price)}</div>
          </article>
        );
      })}
    </div>
  );
}
function Home({ items }: Collection) {
  return (
    <>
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
            A little light,
            <br />
            <em>made yours.</em>
          </h1>
          <a className="action" href="/shop">
            Explore candles <ArrowRight />
          </a>
        </div>
      </section>
      <div className="wrap tiles">
        {[
          [rose, 'Rose candles', '/shop?scent=Rose'],
          [lime, 'Lime candles', '/shop?scent=Lime'],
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
          <a href="/checkout">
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
  const q = params.get('q')?.trim().toLowerCase() ?? '';
  const scent = params.get('scent') ?? '';
  const sort = params.get('sort') ?? '';
  const items = candles.filter(
    (c) => (!scent || c.scent === scent) && (c.name + ' ' + c.scent).toLowerCase().includes(q)
  );
  if (sort) items.sort((a, b) => (a.price - b.price) * (sort === 'low' ? 1 : -1));
  function change(key: string, value: string) {
    if (value) params.set(key, value);
    else params.delete(key);
    history.pushState(null, '', params.size ? '?' + params.toString() : location.pathname);
    setSearch(location.search);
  }
  const filter = (
    <label>
      Scent
      <select
        value={scent}
        onChange={(e) => {
          change('scent', e.target.value);
          e.currentTarget.closest('dialog')?.close();
        }}
      >
        <option value="">All scents</option>
        {[...new Set(candles.map((c) => c.scent).filter(Boolean))].map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </label>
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
            <option value="low">Price ↑</option>
            <option value="high">Price ↓</option>
          </select>
        </label>
      </div>
      {!items.length && <p role="alert">No candles match these filters.</p>}
      {(q || scent) && <a href="/shop">Clear filters</a>}
      <Products items={items} />
      <p className="count">
        Showing {items.length} of {items.length} candles
      </p>
    </div>
  );
}
function Store() {
  const data = useStore();
  const path = location.pathname;
  const title = path === '/shop' ? 'Collection' : path === '/checkout' ? 'Checkout' : 'Home';
  const unavailable =
    data === null ? (
      <p role="alert">
        Could not verify prices. <button onClick={() => location.reload()}>Retry</button>
      </p>
    ) : (
      <p role="status">Loading…</p>
    );
  const bag = data ? (
    <>
      <h2>Sample bag</h2>
      <Summary quote={data.quote} />
      {data.quote ? (
        <a className="action" href="/checkout">
          Continue to checkout
        </a>
      ) : (
        <a href="/shop">Review collection</a>
      )}
    </>
  ) : (
    unavailable
  );
  return (
    <Shell title={title} bag={bag} count={data?.quote ? sampleLine.quantity : 0}>
      {!data ? (
        unavailable
      ) : path === '/checkout' ? (
        <Checkout quote={data.quote} />
      ) : path === '/shop' ? (
        <Shop items={data.items} />
      ) : (
        <Home items={data.items} />
      )}
    </Shell>
  );
}
createRoot(document.getElementById('root')!).render(<Store />);
