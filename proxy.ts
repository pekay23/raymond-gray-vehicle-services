import { type NextRequest, NextResponse } from "next/server";

/**
 * Next.js 16 Proxy file (replaces deprecated middleware.ts).
 *
 * IMPORTANT: This proxy is route-protection only. It does NOT gate page routes.
 * The matcher regex excludes all static assets and dev-mode paths.
 */
export default async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Block sensitive files/config from being fetched directly.
  if (isSensitivePath(path)) {
    return new NextResponse(null, { status: 404 });
  }

  // Setup basic route protection logic for when auth is implemented.
  const isProtectedRoute = path.startsWith("/portal") || path.startsWith("/admin");

  if (isProtectedRoute) {
    // TODO: Replace with actual auth check (e.g. Supabase auth or NextAuth session check)
    const isAuthenticated = false; // Placeholder

    if (!isAuthenticated) {
      return NextResponse.redirect(new URL("/signin", request.url));
    }
  }

  const response = NextResponse.next();

  return response;
}

const SENSITIVE_PATHS = [
  "/.env",
  "/.git/",
  "/.next/",
  "/node_modules/",
  "/package.json",
  "/tsconfig.json",
  "/next.config.*",
  "/proxy.*",
  "/middleware.*",
  "/bun.lock",
  "/scripts/",
  "/src/",
  "/public/.well-known/",
];

function isSensitivePath(path: string): boolean {
  for (const prefix of SENSITIVE_PATHS) {
    if (path === prefix || path.startsWith(prefix)) return true;
  }
  return false;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - _next/development (Turbopack dev-mode HMR & page chunks)
     * - favicon.ico (favicon file)
     */
    "/((?!api|_next/static|_next/image|_next/development|favicon.ico).*)",
  ],
};