import { useEffect, useState } from 'react';
import type { Category, Draft, ProductRecord } from '../../packages/domain/pricing';
import { amount, photoUrl, ProductView } from '@candles/ui';
import { Price, Options } from './options';
import './catalogue.css';

const api = '/api/v1/owner/';
async function request<T>(
  path: string,
  token?: string,
  body?: object,
  method = 'POST'
): Promise<T> {
  const response = await fetch(
    api + path,
    token
      ? {
          method,
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          body: JSON.stringify(body),
        }
      : undefined
  );
  if (response.status === 401) throw Error('Session expired. Reload to sign in.');
  if (response.status === 413) throw Error('The draft is too large. Remove some options.');
  const result = await response.json();
  if (!response.ok) throw Error(result.message ?? 'Cannot save changes.');
  return result.data;
}
async function list<T>(path: string) {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: T[]; nextCursor: string | null } = await request(
      path + (cursor ? '?cursor=' + encodeURIComponent(cursor) : '')
    );
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}
function Slug({ value, locked = false }: { value?: string; locked?: boolean }) {
  return (
    <label>
      Slug
      <input
        name="slug"
        readOnly={locked}
        defaultValue={value}
        maxLength={90}
        required
        pattern="[a-z0-9]+(-[a-z0-9]+)*"
        placeholder="rose-jar"
        title="Use lowercase letters, numbers and single hyphens."
      />
    </label>
  );
}
type Run = (action: () => Promise<void>) => void;
type Controls = { token: string; run: Run };
function CategoryForm({ token, run, category }: { category?: Category } & Controls) {
  return (
    <form
      className="category-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        run(async () => {
          if (category)
            await request(
              'categories/' + category.id,
              token,
              { ...data, position: Number(data.position), version: category.version },
              'PUT'
            );
          else {
            await request('categories', token, data);
            form.reset();
          }
        });
      }}
    >
      <label>
        Category name
        <input name="name" defaultValue={category?.name} maxLength={100} required />
      </label>
      <Slug value={category?.slug} />
      {category && (
        <label>
          Position
          <input name="position" type="number" defaultValue={category.position} min="0" required />
        </label>
      )}
      <button className={category ? '' : 'action'}>
        {category ? 'Save category' : 'Add category'}
      </button>
    </form>
  );
}
type Photo = Draft['photos'][number];
function Photos({
  photos,
  change,
  token,
  busy,
}: {
  photos: Photo[];
  change: (photos: Photo[]) => void;
  token: string;
  busy: (state: boolean) => void;
}) {
  const [error, setError] = useState('');
  const arrange = (next: Photo[]) =>
    change(next.map((photo, position) => ({ ...photo, position })));
  async function upload(file: File) {
    setError('');
    busy(true);
    try {
      const { uploadUrl } = await request<{ uploadUrl: string }>('upload', token, {
        mime: file.type,
        bytes: file.size,
      });
      const result = await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type, 'X-CSRF-Token': token },
      });
      if (!result.ok) throw Error();
      arrange([...photos, { ...(await result.json()).data, alt: '' }]);
    } catch {
      setError('Upload failed. Choose a JPEG, PNG or WebP photo up to 5 MB.');
    } finally {
      busy(false);
    }
  }
  return (
    <section>
      <h3>Photos</h3>
      {photos.map((p, i) => (
        <div className="photo-row" key={p.publicId}>
          <img src={photoUrl(p.publicId, true)} alt={p.alt} />
          <div>
            <label>
              {i === 0 ? 'Cover' : 'Photo ' + (i + 1)} · Alternative text
              <input
                value={p.alt}
                maxLength={250}
                onChange={(e) =>
                  change(photos.map((x) => (x === p ? { ...p, alt: e.target.value } : x)))
                }
              />
            </label>
            <div className="actions">
              {i > 0 && (
                <button
                  type="button"
                  onClick={() => arrange([p, ...photos.filter((x) => x !== p)])}
                >
                  Use as cover
                </button>
              )}
              <button type="button" onClick={() => arrange(photos.filter((x) => x !== p))}>
                Remove photo
              </button>
            </div>
          </div>
        </div>
      ))}
      {photos.length < 8 && (
        <label>
          Add photo · 5 MB maximum
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void upload(file);
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
const empty: Draft = {
  name: '',
  description: '',
  basePaise: 0,
  categoryId: '',
  photos: [],
  attributes: {},
  groups: [],
  featuredRank: 0,
};
type Editing = { source?: ProductRecord; duplicate?: boolean };
function Editor({
  editing,
  token,
  run,
  categories,
  cancel,
}: { editing: Editing; categories: Category[]; cancel: () => void } & Controls) {
  const record = editing.duplicate ? undefined : editing.source;
  const [item, setItem] = useState(editing.source?.details ?? empty);
  const [uploading, setUploading] = useState(false);
  const update = (patch: Partial<Draft>) => setItem((prev) => ({ ...prev, ...patch }));
  const attributes = {
    scent: 'Scent',
    size: 'Size',
    wax: 'Wax',
    netWeight: 'Net weight',
    burnTime: 'Burn time',
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const slug = new FormData(e.currentTarget).get('slug');
        run(async () => {
          if (record)
            await request(
              'products/' + record.id,
              token,
              { details: item, version: record.version },
              'PUT'
            );
          else await request('products', token, { details: item, slug });
        });
      }}
    >
      <fieldset className="editor" disabled={uploading}>
        <h2>{record ? 'Edit product' : editing.duplicate ? 'Duplicate product' : 'Add product'}</h2>
        <div className="fields">
          <label>
            Product name
            <input
              value={item.name}
              onChange={(e) => update({ name: e.target.value })}
              required
              maxLength={120}
            />
          </label>
          <Slug value={record?.slug} locked={!!record} />
          <label>
            Category
            <select
              value={item.categoryId}
              onChange={(e) => update({ categoryId: e.target.value })}
            >
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Price
            label="Base price"
            value={item.basePaise}
            change={(basePaise) => update({ basePaise })}
          />
        </div>
        <label>
          Description
          <textarea
            rows={3}
            maxLength={5000}
            value={item.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </label>
        <details>
          <summary>Verified details and featured order</summary>
          <div className="fields">
            {(Object.keys(attributes) as (keyof typeof attributes)[]).map((key) => (
              <label key={key}>
                {attributes[key]}
                <input
                  value={item.attributes[key] ?? ''}
                  maxLength={100}
                  onChange={(e) =>
                    update({
                      attributes: { ...item.attributes, [key]: e.target.value || undefined },
                    })
                  }
                />
              </label>
            ))}
            <label>
              Label preview area
              <select
                value={item.attributes.labelArea ?? ''}
                onChange={(e) =>
                  update({
                    attributes: {
                      ...item.attributes,
                      labelArea: (e.target.value as 'centre' | 'lower') || undefined,
                    },
                  })
                }
              >
                <option value="">No preview</option>
                <option value="centre">Centre</option>
                <option value="lower">Lower</option>
              </select>
            </label>
            <label>
              Featured rank
              <input
                type="number"
                min="0"
                value={item.featuredRank || ''}
                placeholder="Unranked"
                onChange={(e) => update({ featuredRank: Number(e.target.value) })}
              />
            </label>
          </div>
        </details>
        <Photos
          token={token}
          busy={setUploading}
          photos={item.photos}
          change={(photos) => update({ photos })}
        />
        <Options groups={item.groups} change={(groups) => update({ groups })} />
        <details>
          <summary>Preview product</summary>
          <ProductView item={item} preview />
        </details>
        <div className="actions">
          <button className="action">{uploading ? 'Uploading…' : 'Save draft'}</button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}
export function Catalogue({ token, products }: { token: string; products: boolean }) {
  const [rows, setRows] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Editing>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  async function load() {
    const categories = await list<Category>('categories');
    setCategories(
      categories.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
    );
    if (products) setRows(await list<ProductRecord>('products'));
  }
  useEffect(() => {
    load()
      .catch(() => setError('Could not load catalogue. Reload to try again.'))
      .finally(() => setBusy(false));
  }, []);
  const run: Run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setEditing(undefined);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };
  const controls = { token, run };
  return (
    <fieldset className="catalogue" disabled={busy}>
      {busy && <p role="status">Updating catalogue…</p>}
      {!products ? (
        <>
          <CategoryForm {...controls} />
          {categories.map((c) => (
            <CategoryForm key={c.id + '-' + c.version} category={c} {...controls} />
          ))}
        </>
      ) : editing ? (
        <Editor
          editing={editing}
          {...controls}
          categories={categories}
          cancel={() => {
            setError('');
            setEditing(undefined);
          }}
        />
      ) : (
        <>
          <div className="row">
            <span>{rows.length} products</span>
            <button className="action" onClick={() => setEditing({})}>
              Add product
            </button>
          </div>
          {rows.map((row) => {
            const item = row.details;
            const cover = item.photos[0];
            const mutate = (op: string) =>
              run(async () => {
                await request('products/' + row.id + '/' + op, token, { version: row.version });
              });
            return (
              <article className="product-row" key={row.id}>
                <div>{cover && <img src={photoUrl(cover.publicId, true)} alt={cover.alt} />}</div>
                <div>
                  <small>
                    {categories.find((c) => c.id === item.categoryId)?.name ?? 'Uncategorised'} ·{' '}
                    {amount(item.basePaise)}
                  </small>
                  <h3>{item.name}</h3>
                  <small>
                    {row.state} · Revision {row.revision}
                  </small>
                </div>
                <div className="actions">
                  <button onClick={() => setEditing({ source: row })}>Edit</button>
                  <button onClick={() => setEditing({ source: row, duplicate: true })}>
                    Duplicate
                  </button>
                  {row.state !== 'Published' && (
                    <button onClick={() => mutate('publish')}>Publish</button>
                  )}
                  {row.state.startsWith('Published') && (
                    <button onClick={() => mutate('hide')}>Hide</button>
                  )}
                </div>
              </article>
            );
          })}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
