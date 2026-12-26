import { paise } from '@candles/domain';
export function localAdapters(storageFull: boolean, now = () => new Date()) {
  const payments = new Map<string, number>();
  const messages: string[] = [];
  return {
    now,
    payments,
    messages,
    sendMail(subject: string) {
      messages.push(subject);
    },
    image(publicId: string) {
      return { publicId, source: 'local-placeholder' };
    },
    createPayment(purpose: 'product' | 'shipping', amount: number) {
      if (storageFull) throw new Error('STORAGE_LIMIT');
      const id = 'test_' + purpose + '_' + crypto.randomUUID();
      payments.set(id, paise.positive().parse(amount));
      return id;
    },
  };
}
