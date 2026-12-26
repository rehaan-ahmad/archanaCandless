import { useState } from 'react';
import type { Draft } from '../domain/pricing';
import rose from '../../apps/store/images/jar-0.webp';
import ivory from '../../apps/store/images/jar-1.webp';
import blush from '../../apps/store/images/jar-2.webp';
import olive from '../../apps/store/images/jar-3.webp';
import './product.css';
const fixtures = new Map([
  ['test/rose', rose],
  ['test/ivory', ivory],
  ['test/blush', blush],
  ['test/olive', olive],
]);
export function photoUrl(id: string, privateView = false) {
  if (/^local\/[a-f0-9-]{36}$/.test(id))
    return (privateView ? '/api/v1/owner' : '') + '/local-photo/' + id.slice(6);
  return fixtures.get(id);
}
export const amount = (paise: number) =>
  (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
export function ProductView({
  item,
  preview = false,
  children,
  label,
}: {
  item: Draft;
  preview?: boolean;
  children?: React.ReactNode;
  label?: string;
}) {
  const [index, setIndex] = useState(0);
  const current = item.photos[index] ?? item.photos[0];
  return (
    <div className="product-view">
      <div>
        <div className="jar">
          {current && <img src={photoUrl(current.publicId, preview)} alt={current.alt} />}
          {index === 0 && label && item.attributes.labelArea && (
            <span className={item.attributes.labelArea}>{label}</span>
          )}
        </div>
        {item.photos.length > 1 && (
          <div className="thumbnails">
            {item.photos.map((p, i) => (
              <button
                key={i}
                type="button"
                aria-label={'Photo ' + (i + 1)}
                aria-pressed={index === i}
                onClick={() => setIndex(i)}
              >
                <img src={photoUrl(p.publicId, preview)} alt={p.alt} />
              </button>
            ))}
          </div>
        )}
      </div>
      <section>
        <small>
          {Object.entries(item.attributes)
            .filter(([k]) => k !== 'labelArea')
            .map(([, v]) => v)
            .filter(Boolean)
            .join(' · ')}
        </small>
        {preview ? <h2>{item.name}</h2> : <h1>{item.name}</h1>}
        <strong>Base price {amount(item.basePaise)}</strong>
        <p>{item.description}</p>
        {children ??
          item.groups.map((g) => (
            <div className="option-summary" key={g.id}>
              <strong>{g.label}</strong> {g.required ? '· Required' : ''}
              <div>
                {g.kind === 'text'
                  ? g.maxChars + ' characters · +' + amount(g.textPaise)
                  : g.choices
                      .filter((c) => !c.disabled)
                      .map((c) => c.label + (c.extraPaise ? ' +' + amount(c.extraPaise) : ''))
                      .join(' · ')}
              </div>
            </div>
          ))}
      </section>
    </div>
  );
}
