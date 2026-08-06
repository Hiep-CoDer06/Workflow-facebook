'use client';

import { useCallback, useEffect, useState } from 'react';

const cache = new Map();
const inflight = new Map();

async function defaultFetcher(key) {
  const response = await fetch(key, { cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed: ${response.status}`);
  return data;
}

export function useSWR(key, fetcher = defaultFetcher, { refreshInterval = 0, revalidateOnFocus = true } = {}) {
  const [data, setData] = useState(() => cache.get(key));
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(!cache.has(key));
  const mutate = useCallback(async () => {
    if (inflight.has(key)) return inflight.get(key);
    const request = Promise.resolve(fetcher(key)).then(result => { cache.set(key, result); setData(result); setError(null); return result; }).catch(reason => { setError(reason); throw reason; }).finally(() => inflight.delete(key));
    inflight.set(key, request); return request;
  }, [key, fetcher]);
  useEffect(() => { let mounted = true; setIsLoading(!cache.has(key)); mutate().finally(() => { if (mounted) setIsLoading(false); }); const interval = refreshInterval ? window.setInterval(() => { mutate().catch(() => {}); }, refreshInterval) : null; const onFocus = () => { if (revalidateOnFocus) mutate().catch(() => {}); }; if (revalidateOnFocus) window.addEventListener('focus', onFocus); return () => { mounted = false; if (interval) window.clearInterval(interval); window.removeEventListener('focus', onFocus); }; }, [key, mutate, refreshInterval, revalidateOnFocus]);
  return { data, error, isLoading, mutate };
}

