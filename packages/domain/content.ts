// Synthetic preview text. No live policies or product claims are implied.
export const copy = {
  hero: { title: 'A little light,', text: 'made yours.' },
  announcement: { title: 'Announcement', text: '' },
  care: {
    title: 'Candle care',
    text: 'This local collection contains sample products. Care instructions will appear here after the owner verifies them.',
  },
  contact: {
    title: 'Contact',
    text: 'Local support preview · support@example.invalid\nUse synthetic details only. The test inbox does not deliver external email.',
  },
  delivery: {
    title: 'Delivery',
    text: 'Shipping costs extra. We will weigh the packed parcel and email the courier charge before dispatch. The test delivery deadline is 14 calendar days from verified product payment in India. Confirmation and shipping do not change it.',
  },
  returns: {
    title: 'Cancellations and returns',
    text: 'Use your order reference when asking about a cancellation, return or refund. These are test orders. No real payment or shipment takes place. Live return terms await owner review.',
  },
  privacy: {
    title: 'Privacy',
    text: 'Use synthetic data only. The local order database records your checkout details and selected options. The bag saves item IDs and quantities on this device. Reloading removes private label text from the bag. Status links expire after 30 minutes.',
  },
  terms: {
    title: 'Test terms',
    text: 'This is a local simulation. No money will move. Use synthetic details. Review the product amount and choices before paying. We issue a product receipt only after the owner confirms payment and the order. Shipping is separate.',
  },
  receipts: {
    title: 'Payments and receipts',
    text: 'Razorpay is simulated locally. Product and shipping payments have separate records. Local test receipts are not tax invoices.',
  },
};
export type Section = keyof typeof copy;
export type PageCopy = { title: string; text: string };
