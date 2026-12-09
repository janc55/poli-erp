'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, LogOut, User, Stethoscope, Search } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { cn } from '@/lib/utils';

interface PatientOption {
  id: string;
  firstName?: string;
  lastName?: string;
  dni?: string;
}

export function Header() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PatientOption[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const response = await api.patients.search(term);
        if (!cancelled) {
          setResults((response.data ?? []) as PatientOption[]);
          setSearchOpen(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const firstName = user?.firstName ?? '';
  const lastName = user?.lastName ?? '';
  const initials = (firstName.charAt(0) || 'U').toUpperCase();
  const fullName = `${firstName} ${lastName}`.trim() || 'Usuario';

  return (
    <div className="sticky top-0 z-30">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-[#1B1C1F]">
        <div className="relative flex items-center gap-3">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => query.trim().length >= 2 && setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            placeholder="Buscar paciente por nombre o DNI..."
            aria-label="Buscar paciente"
            className="w-72 rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white sm:w-80"
          />
          {searchOpen && results.length > 0 ? (
            <div className="absolute left-0 top-full z-40 mt-1 w-80 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#26272B]">
              <ul className="max-h-72 overflow-y-auto">
                {results.map((patient) => (
                  <li key={patient.id}>
                    <Link
                      href={`/patients/${patient.id}`}
                      onClick={() => {
                        setSearchOpen(false);
                        setQuery('');
                      }}
                      className="block px-4 py-2 text-sm hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {patient.firstName} {patient.lastName}
                      </span>
                      {patient.dni ? (
                        <span className="ml-2 text-xs text-slate-500">
                          {patient.dni}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700 dark:bg-primary-500/20 dark:text-primary-300">
              {initials}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{fullName}</span>
              <span className="block text-xs text-slate-500">{user?.role ?? '—'}</span>
            </span>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-slate-400 transition-transform',
                open && 'rotate-180',
              )}
            />
          </button>

          {open && (
            <div className="absolute right-0 mt-2 w-56 rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#26272B]">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-700">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{fullName}</p>
                <p className="truncate text-xs text-slate-500">{user?.email ?? '—'}</p>
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">
                  <Stethoscope className="h-3 w-3" />
                  {user?.role ?? '—'}
                </span>
              </div>
              <div className="py-1">
                <Link
                  href="/settings"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  <User className="h-4 w-4" />
                  Perfil
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    logout();
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  Cerrar sesión
                </button>
              </div>
            </div>
          )}
          </div>
        </div>
      </header>

      <div className="border-b border-slate-200 bg-slate-50 px-6 py-1.5 dark:border-slate-800 dark:bg-[#191A1D]">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Policonsultorio UNIOR — Sistema de Gestión
        </p>
      </div>
    </div>
  );
}