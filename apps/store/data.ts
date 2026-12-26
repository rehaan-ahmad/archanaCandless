import { useEffect, useState } from 'react';
import type { publicProduct } from '@candles/domain';
import type { priceLine } from '@candles/domain';
export type Candle = typeof publicProduct._output;
type Quote = { lines: ReturnType<typeof priceLine>[]; productPaise: number };
type StoreData = { items: Candle[]; quote: Quote | null };
export const sampleLine = {
  productId: 'p01',
  revision: 3,
  quantity: 2,
  options: { scent: 'rose', label: 'For Mira' },
};
async function readStore(signal: AbortSignal): Promise<StoreData> {
  const items: Candle[] = [];
  let cursor: string | null = null;
  do {
    const url: string =
      '/api/v1/catalogue' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : '');
    const response: Response = await fetch(url, { signal });
    if (!response.ok) throw Error();
    const { data }: { data: { items: Candle[]; nextCursor: string | null } } =
      await response.json();
    items.push(...data.items);
    cursor = data.nextCursor;
  } while (cursor);
  const response = await fetch('/api/v1/price', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ lines: [sampleLine] }),
  });
  if (!response.ok && response.status !== 409) throw Error();
  return { items, quote: response.ok ? (await response.json()).data : null };
}
export function useStore() {
  const [data, setData] = useState<StoreData | null>();
  useEffect(() => {
    let active: AbortController;
    const refresh = () => {
      active?.abort();
      active = new AbortController();
      const { signal } = active;
      readStore(signal)
        .then((result) => {
          if (!signal.aborted) setData(result);
        })
        .catch(() => {
          if (!signal.aborted) setData(null);
        });
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      active.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  return data;
}
export type QuoteProps = { quote: Quote | null };
