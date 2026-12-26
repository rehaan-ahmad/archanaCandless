import type { Draft } from '../../packages/domain/pricing';
type Groups = Draft['groups'];
type Group = Groups[number];
const newChoice = () => ({ id: crypto.randomUUID(), label: '', extraPaise: 0 });
function newGroup(kind: Group['kind']): Group {
  const group = { id: crypto.randomUUID(), label: '', required: false };
  return kind === 'text'
    ? { ...group, kind, textPaise: 0, maxChars: 30 }
    : { ...group, kind, choices: [newChoice()] };
}
export function Price({
  label,
  value,
  change,
}: {
  label: string;
  value: number;
  change: (value: number) => void;
}) {
  return (
    <label>
      {label} (₹)
      <input
        type="number"
        min="0"
        step="0.01"
        required
        defaultValue={value / 100}
        onChange={(e) => change(Math.round(Number(e.target.value) * 100))}
      />
    </label>
  );
}
export function Options({ groups, change }: { groups: Groups; change: (groups: Groups) => void }) {
  return (
    <section>
      <h3>Options</h3>
      {groups.map((group, index) => {
        const update = (next: Group) => change(groups.map((g) => (g === group ? next : g)));
        return (
          <fieldset key={group.id}>
            <legend>
              {index + 1} ·{' '}
              {group.kind === 'single' ? 'Single choice' : group.kind === 'text' ? 'Text' : 'Extra'}
            </legend>
            <div className="fields">
              <label>
                Option label
                <input
                  value={group.label}
                  required
                  onChange={(e) => update({ ...group, label: e.target.value })}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={group.required}
                  onChange={(e) => update({ ...group, required: e.target.checked })}
                />{' '}
                Required
              </label>
              {group.kind === 'text' ? (
                <>
                  <label>
                    Character limit
                    <input
                      required
                      type="number"
                      min="1"
                      value={group.maxChars || ''}
                      onChange={(e) => update({ ...group, maxChars: Number(e.target.value) })}
                    />
                  </label>
                  <Price
                    label="Text charge"
                    value={group.textPaise}
                    change={(textPaise) => update({ ...group, textPaise })}
                  />
                </>
              ) : (
                group.choices.map((c) => {
                  const edit = (next: typeof c) =>
                    update({
                      ...group,
                      choices: group.choices.map((current) => (current === c ? next : current)),
                    });
                  return (
                    <div className="choice" key={c.id}>
                      <label>
                        Choice name
                        <input
                          required
                          value={c.label}
                          onChange={(e) => edit({ ...c, label: e.target.value })}
                        />
                      </label>
                      <Price
                        label="Extra charge"
                        value={c.extraPaise}
                        change={(extraPaise) => edit({ ...c, extraPaise })}
                      />
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!!c.disabled}
                          onChange={(e) => edit({ ...c, disabled: e.target.checked })}
                        />{' '}
                        Disabled
                      </label>
                      {group.choices.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            update({ ...group, choices: group.choices.filter((x) => x !== c) })
                          }
                        >
                          Remove choice
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <div className="actions">
              {group.kind === 'single' && (
                <button
                  type="button"
                  onClick={() => update({ ...group, choices: [...group.choices, newChoice()] })}
                >
                  Add choice
                </button>
              )}
              <button type="button" onClick={() => change(groups.filter((g) => group !== g))}>
                Remove option
              </button>
            </div>
          </fieldset>
        );
      })}
      <div className="actions">
        {(['single', 'toggle', 'text'] as const).map((kind) => (
          <button type="button" key={kind} onClick={() => change([...groups, newGroup(kind)])}>
            + {kind === 'single' ? 'Single choice' : kind === 'toggle' ? 'Extra' : 'Text'}
          </button>
        ))}
      </div>
    </section>
  );
}
