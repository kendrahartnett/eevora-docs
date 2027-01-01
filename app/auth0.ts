import { Auth0Client } from "@auth0/nextjs-auth0/server";
import { NextResponse } from "next/server";

export const mfaClaim = "https://eevoradocs.com/claims/mfa";
let client: Auth0Client | undefined;

export function staffAuth() {
  if (process.env.EEVORA_AUTH_MODE !== "auth0") return null;
  for (const key of ["AUTH0_DOMAIN", "AUTH0_CLIENT_ID", "AUTH0_CLIENT_SECRET", "AUTH0_SECRET", "APP_BASE_URL"]) {
    if (!process.env[key]) throw new Error(`Missing Auth0 configuration: ${key}`);
  }
  const primaryOrigin = process.env.APP_BASE_URL!;
  const testOrigin = process.env.EEVORA_AUTH_TEST_ORIGIN;
  return client ??= new Auth0Client({
    appBaseUrl: testOrigin ? [primaryOrigin, testOrigin] : primaryOrigin,
    enableAccessTokenEndpoint: false,
    onCallback: async (error, context, session) => {
      const destination = new URL("/", context.appBaseUrl ?? primaryOrigin);
      const returnTo = context.returnTo ?? "";
      if (error || !session) {
        console.warn("Auth0 callback did not complete", error?.code ?? "missing_session");
        destination.searchParams.set("signIn", "callback_failed");
      } else if (returnTo === "/accept-owner" || returnTo === "/platform" ||
        /^\/client\/[A-Za-z0-9_-]{43}$/.test(returnTo)) {
        destination.pathname = returnTo;
      }
      return NextResponse.redirect(destination);
    },
    beforeSessionSaved: async session => ({
      ...session,
      user: { ...session.user, [mfaClaim]: session.user[mfaClaim] === true },
    }),
  });
}
