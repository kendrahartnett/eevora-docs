import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { staffSubject } from "../staff-subject";
import { withStaffIdentity } from "../staff-db";
import { hashLink } from "../client-link";
import { SignInShell } from "../sign-in-shell";

async function accept(form: FormData) {
  "use server";
  const subject = await staffSubject();
  const code = String(form.get("code") ?? "").trim();
  const firm = subject && /^[A-Za-z0-9_-]{43}$/.test(code) && await withStaffIdentity(subject, async tx =>
    (await tx.execute<{id:string|null}>(sql`SELECT public.accept_synthetic_owner_invite(${hashLink(code)}) AS id`)).rows[0]?.id);
  if (!firm) redirect("/accept-owner?invalid=1");
  redirect(`/?firm=${encodeURIComponent(firm)}&view=overview`);
}

export default async function AcceptOwner({searchParams}: {searchParams: Promise<{invalid?:string}>}) {
  const subject = await staffSubject();
  const {invalid} = await searchParams;
  return <SignInShell title="Accept Owner invitation" description={subject ? "Enter the one-time code from your platform administrator." : "Sign in and complete MFA to accept your invitation."}>
    {subject ? <form action={accept} className="onboarding-form">
      <label>Invitation code<input name="code" required maxLength={43} autoComplete="off" /></label>
      <button>Accept invitation</button>
      {invalid === "1" && <p role="alert">Invitation unavailable for this account.</p>}
    </form> : <a className="primary-action" href="/auth/login?prompt=login&returnTo=%2Faccept-owner">Sign in to EevoraDocs</a>}
  </SignInShell>;
}
