import { cookies } from "next/headers";
import { mfaClaim, staffAuth } from "./auth0";
import { demoAccounts, getLocalDb } from "./local-db";

export async function staffSubject(firm?: string) {
  if (process.env.NODE_ENV === "development" && process.env.EEVORA_AUTH_MODE === "demo" && firm) {
    const token = (await cookies()).get("eevora-local-demo")?.value;
    const account = demoAccounts.find(entry => entry.firmId === firm);
    if (token && account && await (await getLocalDb()).getFirm(token, firm)) return account.id;
  }
  const session = await staffAuth()?.getSession();
  return session?.user[mfaClaim] === true && typeof session.user.sub === "string" ? session.user.sub : null;
}
