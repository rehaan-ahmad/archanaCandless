import { createRoot } from 'react-dom/client';
import { Shell, useData } from '@candles/ui';
function Dashboard() {
  const { data, status } = useData<{ storageFull: boolean }>('owner/summary');
  const mail = useData<{ items: string[] }>('owner/mail');
  return (
    <Shell title="Owner dashboard">
      {status}
      {data && (
        <>
          {data.storageFull && <p role="alert">Storage limit reached. Payments paused.</p>}
          <div className="row">
            <strong>Live payments</strong>Off
          </div>
          <h2 id="mail">Local mail</h2>
          {mail.status}
          {mail.data?.items.map((message, i) => (
            <p key={i}>{message}</p>
          ))}
          {mail.data?.items.length === 0 && <p>No test messages.</p>}
        </>
      )}
    </Shell>
  );
}
createRoot(document.getElementById('root')!).render(<Dashboard />);
