import { NextResponse } from 'next/server';

const PROTECTED_ROUTES = ['/wishlist', '/profile', '/orders', '/checkout'];

export function proxy(request) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const accessToken = request.cookies.get('accessToken')?.value;

  if (!accessToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/wishlist/:path*', '/profile/:path*', '/orders/:path*', '/checkout/:path*', '/checkout'],
};
