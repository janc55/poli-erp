import { NextResponse, type NextRequest } from 'next/server';
import { isTokenValid } from '@/lib/auth/token';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/patients',
  '/appointments',
  '/queue',
  '/medical-records',
  '/billing',
  '/receipts',
  '/service-orders',
  '/cash-sessions',
  '/accounting',
  '/inventory',
  '/reports',
  '/settings',
  '/users',
  '/admin',
  '/lab-orders',
  '/imaging-orders',
  '/notifications',
  '/audit',
  '/change-password',
];

const PUBLIC_PATHS = ['/login', '/forgot-password', '/reset-password'];

function redirectToLogin(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.searchParams.set('redirectTo', request.nextUrl.pathname);
  const response = NextResponse.redirect(url);
  response.cookies.delete('poli_auth');
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname === '/' ||
    PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!isProtected) return NextResponse.next();

  const token = request.cookies.get('poli_auth')?.value;
  if (!token || !isTokenValid(token)) {
    return redirectToLogin(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
