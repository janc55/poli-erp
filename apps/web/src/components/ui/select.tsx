'use client';

import { forwardRef } from 'react';
import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20 dark:disabled:bg-slate-800',
        className,
      )}
      {...props}
    />
  ),
);
Select.displayName = 'Select';
