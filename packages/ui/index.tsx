import { useEffect, useState, type ReactNode } from 'react';
import seal from '../../assets/brand/seal.png';
import '../../contracts/theme.css';
import './shell.css';
export function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main>
      <img src={seal} width="104" height="104" alt="अर्चना Candles" />
      <p className="brand">अर्चना Candles</p>
      <section>
        <small>Local preview</small>
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
}
export function useData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch('/api/v1/' + path)
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((result) => setData(result.data))
      .catch(() => setFailed(true));
  }, [path]);
  return {
    data,
    status: failed ? (
      <p role="alert">
        Service unavailable. <button onClick={() => location.reload()}>Retry</button>
      </p>
    ) : !data ? (
      <p role="status">Loading…</p>
    ) : null,
  };
}
