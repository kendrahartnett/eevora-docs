import { NextResponse, type NextRequest } from "next/server";
import { staffAuth } from "./app/auth0";

export async function proxy(request: NextRequest) {
  const auth = staffAuth();
  return auth ? auth.middleware(request) : NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
