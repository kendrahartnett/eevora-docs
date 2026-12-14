import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { hashLink } from "../client-link";
import { staffSubject } from "../staff-subject";
import { withStaffIdentity } from "../staff-db";
import { FirmForm } from "./firm-form";
import { revalidatePath } from "next/cache";
import { SignInShell } from "../sign-in-shell";

async function createFirm(_: string, form: FormData) {
  "use server";
  const actor = await staffSubject();
  if (!actor) return "";
  const name = String(form.get("firm") ?? "").trim();
  const owner = String(form.get("owner") ?? "").trim();
  if (!name || name.length > 100 || !/^(auth0|google-oauth2)\|[A-Za-z0-9_-]{1,128}$/.test(owner)) return "";
  const code = randomBytes(32).toString("base64url");
  const result = await withStaffIdentity(actor, async tx =>
    (await tx.execute<{id:string|null}>(sql`SELECT public.provision_synthetic_firm(${name},${owner},${hashLink(code)}) AS id`)).rows[0]?.id);
  if (!result) return "";
  revalidatePath("/platform");
  return code;
}

async function reissueInvitation(_: string, form: FormData) {
  "use server";
  const actor = await staffSubject();
  const firm = form.get("firm");
  if (!actor || typeof firm !== "string" || !/^pilot-[0-9a-f-]{36}$/.test(firm)) return "";
  const code = randomBytes(32).toString("base64url");
  const result = await withStaffIdentity(actor, async tx =>
    (await tx.execute<{issued:boolean}>(sql`SELECT public.reissue_synthetic_owner_invite(${firm},${hashLink(code)}) AS issued`)).rows[0]?.issued);
  if (!result) return "";
  revalidatePath("/platform");
  return code;
}

export default async function PlatformPage() {
  const subject = await staffSubject();
  if (!subject) return <SignInShell title="Platform administration" description="Sign in with your platform account and complete MFA.">
    <a className="primary-action" href="/auth/login?prompt=login&returnTo=%2Fplatform">Sign in to EevoraDocs</a>
  </SignInShell>;
  const firms = await withStaffIdentity(subject, async tx => {
    if (!(await tx.execute<{allowed:boolean}>(sql`SELECT public.is_platform_admin() AS allowed`)).rows[0]?.allowed) return null;
    return (await tx.execute<{firm_id:string;name:string;state:string}>(sql`SELECT * FROM public.list_platform_firms()`)).rows;
  });
  if (!firms) return <main><h1>Platform access unavailable</h1><a href="/">Back to workspace</a></main>;
  return <div className="workspace platform-workspace"><main>
    <a href="/">Back to workspace</a><h1>Platform administration</h1>
    <p>Synthetic workspaces only. Live email is off.</p>
    <FirmForm createFirm={createFirm} />
    <h2>Firms</h2>
    {firms.length ? <ul>{firms.map(firm => <li key={firm.firm_id}>
      <strong>{firm.name}</strong> · {firm.state}
      {firm.state !== "Owner accepted" && <FirmForm createFirm={reissueInvitation} firmId={firm.firm_id} />}
    </li>)}</ul> : <p>No firms onboarded yet.</p>}
  </main></div>;
}
