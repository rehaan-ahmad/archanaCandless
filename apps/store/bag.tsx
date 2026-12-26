import { useEffect, useState } from 'react';
import { amount, ProductView, photoUrl } from '@candles/ui';
import { priceLine, countText, type Draft } from '@candles/domain';
import type { Candle, Quote } from './data';
import { z } from 'zod';
const saved = z
  .array(
    z.object({
      productId: z.string(),
      revision: z.int().positive(),
      quantity: z.int().min(1).max(99),
      options: z.record(z.string(), z.union([z.string(), z.boolean()])),
      text: z.array(z.string()),
    })
  )
  .max(30);
type Line = z.infer<typeof saved>[number] & { key: string; missing?: boolean };
function restore(): Line[] {
  try {
    return saved
      .parse(JSON.parse(localStorage.getItem('bag') ?? '[]'))
      .map((l) => ({ ...l, key: crypto.randomUUID(), missing: !!l.text.length }));
  } catch {
    return [];
  }
}
export const payload = (lines: Line[]) =>
  lines.map(({ productId, revision, quantity, options }) => ({
    productId,
    revision,
    quantity,
    options,
  }));
export function go(path: string) {
  document.querySelector('dialog[open]')?.closest('dialog')?.close();
  history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
}
export function useNavigation() {
  const [url, set] = useState(location.href);
  useEffect(() => {
    const changed = () => set(location.href);
    function click(e: MouseEvent) {
      const a = (e.target as Element).closest('a');
      if (
        !a ||
        a.origin !== location.origin ||
        a.hash ||
        a.target ||
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.button
      )
        return;
      e.preventDefault();
      go(a.href);
    }
    function search(e: SubmitEvent) {
      if (!(e.target instanceof HTMLFormElement) || e.target.role !== 'search') return;
      e.preventDefault();
      go('/shop?q=' + encodeURIComponent(String(new FormData(e.target).get('q'))));
    }
    document.addEventListener('click', click);
    document.addEventListener('submit', search);
    window.addEventListener('popstate', changed);
    return () => {
      document.removeEventListener('click', click);
      document.removeEventListener('submit', search);
      window.removeEventListener('popstate', changed);
    };
  }, []);
  return new URL(url);
}
export function useBag(items?: Candle[]) {
  const [lines, set] = useState(restore);
  const [checked, setChecked] = useState<{
    lines: Line[];
    items: Candle[];
    quote?: Quote;
    error?: string;
  }>();
  const [retry, refresh] = useState(0);
  const [previous, remember] = useState<Quote>();
  const [address, setAddress] = useState<Record<string, string>>({});
  function save(next: Line[]) {
    set(next);
    try {
      localStorage.setItem(
        'bag',
        JSON.stringify(
          next.map(({ productId, quantity, revision, text, options }) => ({
            productId,
            quantity,
            revision,
            text,
            options: Object.fromEntries(
              Object.entries(options).filter(([id]) => !text.includes(id))
            ),
          }))
        )
      );
    } catch {
      /* Memory only */
    }
  }
  useEffect(() => {
    if (!items || !lines.length) return;
    const controller = new AbortController();
    const current = { items, lines };
    if (lines.some((l) => l.missing)) {
      setChecked({ ...current, error: 'Enter the private label text again.' });
      return;
    }
    fetch('/api/v1/price', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ lines: payload(lines) }),
      signal: controller.signal,
    })
      .then(async (r) => {
        const result = await r.json();
        if (controller.signal.aborted) return;
        if (!r.ok) {
          let difference = '';
          if (
            r.status === 409 &&
            lines.some((l) => items.some((c) => c.id === l.productId && c.revision !== l.revision))
          ) {
            const revised = payload(lines).map((l) => ({
              ...l,
              revision: items.find((c) => c.id === l.productId)?.revision ?? l.revision,
            }));
            const next = await fetch('/api/v1/price', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({ lines: revised }),
            });
            if (next.ok)
              difference = ' New total ' + amount((await next.json()).data.productPaise) + '.';
          }
          setChecked({
            ...current,
            error:
              r.status === 409
                ? 'The order changed. Edit the affected items to review the new amount.' +
                  difference
                : 'Check your selections.',
          });
          return;
        }
        setChecked({ ...current, quote: result.data });
        remember(result.data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setChecked({ ...current, error: 'Could not verify prices. Check your connection.' });
      });
    return () => controller.abort();
  }, [lines, items, retry]);
  const verified = checked?.items === items && checked?.lines === lines ? checked : undefined;
  return {
    lines,
    items: items ?? [],
    save,
    address,
    setAddress,
    quote: verified?.quote,
    error: verified?.error,
    previous,
    retry: () => refresh((n) => n + 1),
  };
}
export type Bag = ReturnType<typeof useBag>;
export const notice = (
  <p>
    Shipping costs extra. We will weigh the packed parcel and email the courier charge before
    dispatch.
  </p>
);
export function Summary({ bag, edit = false }: { bag: Bag; edit?: boolean }) {
  const { lines, items, quote } = bag;
  if (!lines.length)
    return (
      <>
        <p>Your bag is empty.</p>
        <a href="/shop">Explore candles</a>
      </>
    );
  return (
    <>
      {lines.map((l, i) => {
        const product = items.find((c) => c.id === l.productId);
        const line = quote?.lines[i];
        return (
          <div className="line" key={l.key}>
            {product && (
              <div className="thumb">
                <img width="76" height="76" alt={product.alt} src={photoUrl(product.photo)} />
                <b>{l.quantity}</b>
              </div>
            )}
            <div>
              <strong>{product?.name ?? 'Unavailable candle'}</strong>
              <div className="exact">
                {line?.selections.map((s) => s.display).join(' · ') ??
                  Object.values(l.options)
                    .filter(Boolean)
                    .map((v) => (v === true ? 'Extra' : v))
                    .join(' · ')}
              </div>
              {l.missing && <small>Label needed</small>}
              {product && l.revision !== product.revision && (
                <small>Revision changed · From {amount(product.price)}</small>
              )}
              {edit && (
                <div className="tools-line">
                  {product && <a href={'/p/' + product.slug + '?edit=' + l.key}>Edit</a>}
                  <button onClick={() => bag.save(lines.filter((x) => x !== l))}>Remove</button>
                </div>
              )}
            </div>
            {line && <span>{amount(line.linePaise)}</span>}
          </div>
        );
      })}
      {bag.error ? (
        <div role="alert">
          {bag.error} {bag.previous && <>Previous total {amount(bag.previous.productPaise)}</>}
          <button onClick={bag.retry}>Try again</button>
        </div>
      ) : quote ? (
        <div className="row" role="status">
          <strong>Product amount due today</strong>
          <strong>{amount(quote.productPaise)}</strong>
        </div>
      ) : (
        <p>Checking prices…</p>
      )}
      {notice}
    </>
  );
}
export function BagPage({ bag, compact = false }: { bag: Bag; compact?: boolean }) {
  return (
    <div className={compact ? '' : 'wrap bag-page'}>
      {compact ? <h2>Your bag</h2> : <h1>Your bag</h1>}
      <Summary bag={bag} edit />
      {bag.quote && bag.lines.length > 0 && (
        <a className="action" href="/checkout">
          Continue to checkout
        </a>
      )}
      {bag.lines.length > 0 && <a href="/shop">Continue shopping</a>}
    </div>
  );
}
export function Configure({ item, candle, bag }: { item: Draft; candle: Candle; bag: Bag }) {
  const old = bag.lines.find(
    (l) => l.key === new URLSearchParams(location.search).get('edit') && l.productId === candle.id
  );
  const [options, set] = useState<Record<string, string | boolean>>(old?.options ?? {});
  const [quantity, qty] = useState(old?.quantity ?? 1);
  const [error, fail] = useState('');
  const change = (id: string, v: string | boolean) => {
    set((o) => ({ ...o, [id]: v }));
    fail('');
  };
  const line = {
    productId: candle.id,
    revision: candle.revision,
    quantity,
    options: Object.fromEntries(
      Object.entries(options).filter(
        ([k, v]) => item.groups.some((g) => g.id === k) && v !== '' && v !== false
      )
    ),
  };
  const text = item.groups.filter((g) => g.kind === 'text' && line.options[g.id]).map((g) => g.id);
  const label = text.map((id) => line.options[id]).join(' ');
  let priced: ReturnType<typeof priceLine> | undefined;
  try {
    priced = priceLine(item, line);
  } catch {
    /* Incomplete selection */
  }
  return (
    <ProductView item={item} label={label}>
      <form
        className="configure"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            !priced ||
            (old?.missing &&
              old.text.some((k) => item.groups.some((g) => g.id === k) && !line.options[k]))
          ) {
            fail('Check the choices and enter the missing label.');
            e.currentTarget.querySelector<HTMLInputElement>('input[type=text]')?.focus();
            return;
          }
          if (!old && bag.lines.length >= 30) {
            fail('The bag holds up to 30 lines.');
            return;
          }
          const next = { ...line, text, key: old?.key ?? crypto.randomUUID() };
          bag.save(old ? bag.lines.map((l) => (l === old ? next : l)) : [...bag.lines, next]);
          go('/bag');
        }}
      >
        {item.groups.map((g) => (
          <fieldset key={g.id}>
            <legend>
              {g.label}
              {g.required ? ' · Required' : ''}
            </legend>
            {g.kind === 'text' ? (
              <label>
                {g.label} · +{amount(g.textPaise)}
                <input
                  type="text"
                  required={g.required}
                  value={String(options[g.id] ?? '')}
                  onChange={(e) => change(g.id, e.target.value)}
                />
                <small>
                  {g.maxChars - countText(String(options[g.id] ?? ''))} of {g.maxChars} characters
                  left
                </small>
              </label>
            ) : (
              <>
                {g.kind === 'single' && !g.required && (
                  <label>
                    <input
                      type="radio"
                      name={g.id}
                      checked={!options[g.id]}
                      onChange={() => change(g.id, '')}
                    />
                    None
                  </label>
                )}
                {g.choices
                  .filter((c) => !c.disabled)
                  .map((c) => (
                    <label key={c.id}>
                      <input
                        type={g.kind === 'single' ? 'radio' : 'checkbox'}
                        name={g.id}
                        required={g.required}
                        checked={options[g.id] === (g.kind === 'toggle' ? true : c.id)}
                        onChange={(e) =>
                          change(g.id, g.kind === 'toggle' ? e.target.checked : c.id)
                        }
                      />
                      {c.label} · +{amount(c.extraPaise)}
                    </label>
                  ))}
              </>
            )}
          </fieldset>
        ))}
        {label && (
          <p className="exact">
            {item.attributes.labelArea ? 'Approximate preview · ' : ''}
            {label}
          </p>
        )}
        <label>
          Quantity
          <input
            type="number"
            min={1}
            max={99}
            required
            value={quantity || ''}
            onChange={(e) => qty(Number(e.target.value))}
          />
        </label>
        <p aria-live="polite">
          {priced
            ? amount(priced.unitPaise) + ' each · ' + amount(priced.linePaise) + ' total'
            : 'Choose your options'}
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="action">{old ? 'Save changes' : 'Add to bag'}</button>
      </form>
    </ProductView>
  );
}
