import { useEffect, useRef, useState } from 'react';

export function useClipboard(duration = 3000) {
  const [status, setStatus] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(text) {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('unavailable');
    }
    timer.current = setTimeout(() => setStatus(''), duration);
  }

  return { copy, status };
}
