import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/server/session";

export async function middleware(request: NextRequest) {
  const secret = process.env.APP_SECRET;
  const ok = secret ? await verifySessionToken(secret, request.cookies.get(SESSION_COOKIE)?.value) : false;
  if (ok) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
