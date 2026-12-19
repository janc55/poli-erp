'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

function setup() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const elements = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
  if (elements.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -7% 0px', threshold: 0.08 },
  );

  const viewport = window.innerHeight;
  for (const element of elements) {
    if (element.getBoundingClientRect().top < viewport * 0.94) {
      element.classList.add('is-visible');
    } else {
      observer.observe(element);
    }
  }

  document.documentElement.classList.add('motion-ready');
  return () => {
    observer.disconnect();
    document.documentElement.classList.remove('motion-ready');
    for (const element of elements) element.classList.remove('is-visible');
  };
}

export function MotionController() {
  const pathname = usePathname();

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const cleanup = setup();
      if (cleanup) cleanupRef = cleanup;
    });
    let cleanupRef: (() => void) | undefined;
    return () => {
      window.cancelAnimationFrame(frame);
      cleanupRef?.();
    };
  }, [pathname]);

  return null;
}
