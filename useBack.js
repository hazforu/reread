import { useEffect, useRef } from 'react';

const stack = [];
let bound = false;
let depth = 0;
let ignore = 0;
let timer = null;

function flush() {
  timer = null;
  if (typeof window === 'undefined') return;
  const diff = stack.length - depth;
  if (diff > 0) {
    for (let i = 0; i < diff; i++) {
      depth++;
      window.history.pushState({ rereadDepth: depth }, '');
    }
  } else if (diff < 0) {
    ignore++;
    depth += diff;
    window.history.go(diff);
  }
}

function scheduleFlush() {
  if (timer !== null) return;
  timer = setTimeout(flush, 0);
}

function onPop(e) {
  if (ignore > 0) {
    ignore--;
    return;
  }
  const nextDepth = typeof e.state?.rereadDepth === 'number' ? e.state.rereadDepth : 0;
  if (nextDepth >= depth) {
    depth = nextDepth;
    return;
  }
  depth = nextDepth;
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
    scheduleFlush();
    return () => {
      const idx = stack.indexOf(entry);
      if (idx >= 0) {
        stack.splice(idx, 1);
        scheduleFlush();
      }
    };
  }, [active]);
}
