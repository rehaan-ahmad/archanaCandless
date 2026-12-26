import { readEvidence } from './evidence';
import type { Miniflare } from 'miniflare';
import type { DB } from '../apps/api/business';
import type { claim } from '../apps/api/mail';
import { receipt } from './documents';
type Job = Awaited<ReturnType<typeof claim>>['jobs'][number];
export function mailbox(mf: Miniflare, db: DB, token: string, persist: boolean) {
  const inbox: Omit<Job, 'lease'>[] = [];
  async function call(path: string, input: object) {
    const res = await mf.dispatchFetch('http://localhost/api/v1/mail/' + path, {
      method: 'POST',
      headers: {
        'x-binding': token,
        'x-audience': 'worker',
        'content-type': 'application/json',
        authorization: 'Bearer ' + token + '-mail',
      },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw Error('Mail unavailable');
    return res;
  }
  async function send() {
    const response = await call('claim', { limit: 5 });
    const { data } = (await response.json()) as { data: { jobs: Job[] } };
    for (const { lease, ...entry } of data.jobs) {
      try {
        if (entry.template === 'confirmed') await receipt(db, entry.orderId, persist);
        else if (entry.attachment) await readEvidence(db, entry.orderId, entry.attachment, persist);
      } catch {
        await call(entry.id + '/ack', { lease, outcome: 'retry', code: 'file' });
        continue;
      }
      inbox.unshift(entry);
      await call(entry.id + '/ack', {
        lease,
        outcome: 'sent',
        fileId: entry.attachment || undefined,
      });
    }
  }
  return { inbox, send };
}
