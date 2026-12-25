import { useEffect, useRef, useState } from 'react';

function resolveWsUrl() {
  const apiBase = String(import.meta.env.VITE_API_URL || '').trim();
  if (apiBase) {
    try {
      const parsed = new URL(apiBase);
      const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${parsed.host}/ws`;
    } catch {
      // fall through to same-origin proxy
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

/**
 * Authenticated WebSocket hook (HttpOnly cookie auth) with bounded exponential backoff.
 */
export function useRealtimeEvents(onEvent, enabled = true) {
  const [status, setStatus] = useState('disconnected');
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (!enabled) return undefined;

    let closedByUser = false;
    let attempt = 0;
    let ws = null;
    let timer = null;

    const connect = () => {
      if (closedByUser) return;
      setStatus('connecting');
      try {
        ws = new WebSocket(resolveWsUrl());
      } catch {
        setStatus('disconnected');
        return;
      }

      ws.onopen = () => {
        attempt = 0;
        setStatus('connected');
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg && typeof handlerRef.current === 'function') {
            handlerRef.current(msg);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setStatus('disconnected');
      };

      ws.onclose = () => {
        if (closedByUser) return;
        setStatus('disconnected');
        attempt += 1;
        if (attempt <= 5) {
          const delay = Math.min(1000 * 2 ** (attempt - 1), 10000);
          timer = setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (timer) clearTimeout(timer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [enabled]);

  return { status };
}
