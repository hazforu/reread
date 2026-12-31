import { useEffect, useRef } from 'react';

const stack = [];
let bound = false;
let ignore = 0;

function onPop() {
  if (ignore > 0) {
    ignore--;
    return;
  }
  const top = stack.pop();
  if (top) top.onClose();
}

export default function useBack(active, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!bound) {
      bound = true;
      window.addEventListener('popstate', onPop);
    }
    if (!active) return;
    const entry = { onClose: () => closeRef.current() };
    stack.push(entry);
    window.history.pushState({ reread: stack.length }, '');
    return () => {
      const idx = stack.indexOf(entry);
      if (idx >= 0) {
        stack.splice(idx, 1);
        ignore++;
        window.history.back();
      }
    };
  }, [active]);
}
