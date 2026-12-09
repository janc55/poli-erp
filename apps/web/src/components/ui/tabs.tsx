'use client';

import { cn } from '@/lib/utils';

export interface TabItem {
  key: string;
  label: string;
}

export function Tabs({
  items,
  value,
  onChange,
  className,
}: {
  items: TabItem[];
  value: string;
  onChange: (key: string) => void;
  className?: string;
}) {
  return (
    <div
      className={cn('flex flex-wrap gap-1 border-b border-slate-200', className)}
      role="tablist"
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={value === item.key}
          onClick={() => onChange(item.key)}
          className={cn(
            'rounded-t-lg border border-b-0 px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300',
            value === item.key
              ? 'border-primary-300 bg-primary-50 text-primary-700 dark:border-primary-500/40 dark:bg-primary-500/15 dark:text-primary-300'
              : 'border-transparent bg-white text-slate-600 hover:bg-slate-50 dark:bg-transparent dark:text-slate-400 dark:hover:bg-white/5',
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
