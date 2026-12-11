import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { demoAccounts, getLocalDb } from "./local-db";
import { getDemoOverview } from "./overview-model";
import Overview from "./overview";
import { StaffWorkspace } from "./staff-workspace";
import { SignInShell } from "./sign-in-shell";

const cookieName = "eevora-local-demo";
export const dynamic = "force-dynamic";

async function signIn(form: FormData) {
  "use server";
  if (process.env.EEVORA_AUTH_MODE === "auth0") throw new Error("Demo sign-in is disabled.");
  const account = demoAccounts.find(candidate => candidate.id === form.get("account"));
  if (!account) redirect("/");
  const token = await (await getLocalDb()).signIn(account.id);
  if (!token) redirect("/");
  (await cookies()).set(cookieName, token, { httpOnly: true, sameSite: "strict", path: "/", maxAge: 3600 });
  redirect("/?firm=" + account.firmId + "&view=overview");
}

async function signOut() {
  "use server";
  if (process.env.EEVORA_AUTH_MODE === "auth0") throw new Error("Demo sign-out is disabled.");
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await (await getLocalDb()).signOut(token);
  jar.delete(cookieName);
  redirect("/");
}

export default async function Page({ searchParams }: { searchParams: Promise<{ firm?: string | string[]; view?: string; signIn?: string; q?: string; client?: string; duplicate?: string; purged?: string }> }) {
  if (process.env.EEVORA_AUTH_MODE === "auth0") {
    const { view, signIn, firm, q, client, duplicate, purged } = await searchParams;
    return <StaffWorkspace view={view} selectedFirm={typeof firm === "string" ? firm : undefined} callbackFailed={signIn === "callback_failed"} query={q} clientId={client} duplicate={duplicate === "1"} purged={purged} />;
  }
  if (process.env.NODE_ENV !== "development") {
    return <div className="workspace demo-login"><main><h1>EevoraDocs</h1><p>Synthetic sign-in runs in local development.</p></main></div>;
  }
  const token = (await cookies()).get(cookieName)?.value;
  const { firm } = await searchParams;
  const selected = token && typeof firm === "string" ? await (await getLocalDb()).getFirm(token, firm) : null;
  const { view, q, client, duplicate, purged } = await searchParams;
  if (selected && process.env.EEVORA_AUTH_MODE === "demo") return <StaffWorkspace view={view} selectedFirm={selected.id} query={q} clientId={client} duplicate={duplicate === "1"} purged={purged} demoSignOut={signOut} />;
  if (selected) return <>
    <Overview firmName={selected.name} firmId={selected.id} overview={getDemoOverview(selected.id)} />
    <form action={signOut} className="demo-signout"><button>Sign out</button></form>
  </>;

  return <SignInShell title="Welcome to EevoraDocs" description={token && firm ? "This demo account does not have access to that workspace." : "Choose a synthetic account to explore a local workspace."}>
    <form action={signIn}>{demoAccounts.map(account =>
      <button key={account.id} name="account" value={account.id}>{account.firmName}</button>
    )}</form>
  </SignInShell>;
}
