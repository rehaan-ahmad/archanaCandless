import { createRoot } from 'react-dom/client';
import { Shell, useData } from '@candles/ui';
import type { publicProduct } from '@candles/domain';
function Store() {
  const { data, status } = useData<{ items: (typeof publicProduct._output)[] }>('catalogue');
  return (
    <Shell title="Sample collection">
      {status}
      {data?.items.map((item) => (
        <div className="row" key={item.id}>
          <strong>{item.name}</strong>
          <span>
            {(item.basePaise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}
          </span>
        </div>
      ))}
      <p>Test prices only. Ordering is off.</p>
    </Shell>
  );
}
createRoot(document.getElementById('root')!).render(<Store />);
