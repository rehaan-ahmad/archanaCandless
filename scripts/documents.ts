import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { DB } from '../apps/api/business';
import type { priceLine } from '@candles/domain';
const esc = (v: unknown) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const money = (v: number) => '₹' + (v / 100).toFixed(2);
const date = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
const cache = new Map<string, Promise<Buffer>>();
export async function receipt(db: DB, order: string, persist: boolean) {
  const record = await db
    .prepare('SELECT id,issued_at,number,snapshot FROM receipts WHERE order_id=?')
    .bind(order)
    .first<{ id: string; issued_at: string; number: string; snapshot: string }>();
  if (!record || !/^[a-f0-9-]{36}$/.test(record.id)) throw Error('Receipt unavailable');
  const { id, issued_at, number, snapshot } = record;
  async function render() {
    const file = '.local/documents/' + id + '.pdf';
    if (persist) {
      const previous = await readFile(file).catch(() => null);
      if (previous) return previous;
    }
    const data = JSON.parse(snapshot) as {
      lines: ReturnType<typeof priceLine>[];
      paid: number;
      paidAt: string;
      due: string;
      reference: string;
      payment: string;
    };
    const brand = (await readFile('assets/brand/wordmark.png')).toString('base64');
    const font = (
      await readFile(
        'node_modules/@fontsource-variable/noto-serif-devanagari/files/noto-serif-devanagari-devanagari-wght-normal.woff2'
      )
    ).toString('base64');
    const rows = data.lines
      .map(
        (l) =>
          '<tr><td>' +
          esc(l.name) +
          '<br>' +
          l.selections
            .map((v) => esc(v.groupLabel ?? v.groupId) + ' · ' + esc(v.display ?? v.value))
            .join('<br>') +
          '</td><td>' +
          l.quantity +
          '</td><td>' +
          money(l.unitPaise) +
          '</td><td>' +
          money(l.linePaise) +
          '</td></tr>'
      )
      .join('');
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    try {
      const page = await browser.newPage({ javaScriptEnabled: false });
      await page.route('**/*', (r) => r.abort());
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>
 @font-face{font-family:Hindi;src:url(data:font/woff2;base64,${font})}
 @page{size:A4;margin:16mm}body{font:14px/1.65 Arial,Hindi,sans-serif;color:#351d1c}
 img{width:190px}h1,h2{color:#651523}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px;border-bottom:1px solid #b29980}th{background:#f6ede1}td:first-child{white-space:pre-wrap;overflow-wrap:anywhere;width:50%}tr,section{break-inside:avoid}
 </style><img alt="" src="data:image/png;base64,${brand}"><p>अर्चना Candles · Local test copy · India</p>
 <h1>Product receipt ${esc(number)}</h1><p>Order ${esc(data.reference)} · Issued ${date(issued_at)} · Paid ${date(data.paidAt)} IST</p>
 <table><thead><tr><th>Candle and options</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
 <section><h2>Product amount paid · ${money(data.paid)}</h2><p>Payment ${esc(data.payment)}</p><p>Shipping is separate. Delivery is due by ${esc(data.due)}.</p><p>support@example.invalid</p></section>`);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      if (persist) {
        await mkdir('.local/documents', { recursive: true, mode: 0o700 });
        await writeFile(file, bytes, { mode: 0o600, flag: 'wx' });
      }
      return bytes;
    } finally {
      await browser.close();
    }
  }
  if (!cache.has(id))
    cache.set(
      id,
      render().catch((e) => {
        cache.delete(id);
        throw e;
      })
    );
  const pdf = await cache.get(id)!;
  await db
    .prepare('UPDATE receipts SET file_id=? WHERE id=? AND file_id IS NULL')
    .bind(id, id)
    .run();
  return pdf;
}
