import { NextResponse, type NextRequest } from "next/server";

function buildAllowedOrigins(request: NextRequest): Set<string> {
  const allowed = new Set<string>([request.nextUrl.origin]);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      allowed.add(new URL(siteUrl).origin);
    } catch {
      // Ignore malformed env URL
    }
  }
  const deployUrl = process.env.URL?.trim();
  if (deployUrl) {
    try {
      allowed.add(new URL(deployUrl).origin);
    } catch {
      // Ignore malformed Netlify URL
    }
  }
  if (process.env.NODE_ENV !== "production") {
    allowed.add("http://localhost:3000");
    allowed.add("http://127.0.0.1:3000");
  }
  return allowed;
}

function isOriginAllowed(origin: string | null, request: NextRequest): boolean {
  if (!origin) return true;
  if (buildAllowedOrigins(request).has(origin)) return true;

  if (origin.startsWith("chrome-extension://")) {
    const pinnedId = process.env.ALLOWED_CHROME_EXTENSION_ID?.trim();
    if (!pinnedId) return true;
    return origin === `chrome-extension://${pinnedId}`;
  }
  return false;
}

function buildCspHeader(): string {
  const isProd = process.env.NODE_ENV === "production";
  const directives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://www.google-analytics.com",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://generativelanguage.googleapis.com https://www.google-analytics.com https://region1.google-analytics.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://wa.me",
  ];
  if (isProd) {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ");
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains; preload"
  );
  response.headers.set("Content-Security-Policy", buildCspHeader());
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(self), geolocation=()"
  );
  response.headers.set("X-DNS-Prefetch-Control", "off");
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    const origin = request.headers.get("origin");
    const allowed = isOriginAllowed(origin, request);

    if (origin && !allowed) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Forbidden: cross-origin API request denied by CORS." },
          { status: 403 }
        )
      );
    }

    if (request.method === "OPTIONS") {
      const preflight = new NextResponse(null, { status: 204 });
      if (origin && allowed) {
        preflight.headers.set("Access-Control-Allow-Origin", origin);
        preflight.headers.set("Access-Control-Allow-Credentials", "true");
        preflight.headers.set(
          "Access-Control-Allow-Methods",
          "GET, POST, DELETE, OPTIONS"
        );
        preflight.headers.set(
          "Access-Control-Allow-Headers",
          "Content-Type, x-admin-token"
        );
        preflight.headers.set("Vary", "Origin");
      }
      return applySecurityHeaders(preflight);
    }

    const res = NextResponse.next();
    if (origin && allowed) {
      res.headers.set("Access-Control-Allow-Origin", origin);
      res.headers.set("Access-Control-Allow-Credentials", "true");
      res.headers.set("Vary", "Origin");
    }
    return applySecurityHeaders(res);
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
