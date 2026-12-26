import { useEffect, useState } from 'react';
import type { publicProduct } from '@candles/domain';
import type { priceLine } from '@candles/domain';
export type Candle = typeof publicProduct._output;
export type Quote = { lines: ReturnType<typeof priceLine>[]; productPaise: number };
type StoreData = { items: Candle[] };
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
  return { items };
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
    window.addEventListener('popstate', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      active.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('popstate', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  return data;
}
