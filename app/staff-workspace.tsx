import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { mfaClaim, staffAuth } from "./auth0";
import { withStaffFirm } from "./staff-db";
import { canWaiveDocuments, changeItemStatus, issueRequest, labels, nextStatuses, type ItemStatus } from "./checklist";
import { demoAccounts } from "./local-db";
import { Appearance } from "./appearance";
import { cookies } from "next/headers";
import { getLocalDb } from "./local-db";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function staffSubject(firm?: string) {
  if (process.env.NODE_ENV === "development" && process.env.EEVORA_AUTH_MODE === "demo" && firm) {
    const token = (await cookies()).get("eevora-local-demo")?.value;
    const account = demoAccounts.find(entry => entry.firmId === firm);
    if (token && account && await (await getLocalDb()).getFirm(token, firm)) return account.id;
  }
  const session = await staffAuth()?.getSession();
  return session?.user[mfaClaim] === true && typeof session.user.sub === "string" ? session.user.sub : null;
}

async function createRecord(firm: string, form: FormData) {
  "use server";
  const subject = await staffSubject(firm);
  if (!subject || !firm) throw new Error("Staff access required.");
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const kind = value("kind");
  const saved = await withStaffFirm(subject, firm, async tx => {
    if (kind === "client" && value("name").length >= 1 && value("name").length <= 120) {
      await tx.execute(sql`insert into clients (firm_id, display_name, relationship) values (${firm}, ${value("name")}, 'current')`);
    } else if (kind === "engagement" && uuid.test(value("client")) && /^\d{4}$/.test(value("year"))
      && Number(value("year")) >= 1900 && ["tax", "accounting"].includes(value("service"))) {
      await tx.execute(sql`insert into engagements (firm_id, client_id, tax_year, service_type)
        select ${firm}, id, ${Number(value("year"))}, ${value("service")} from clients where firm_id=${firm} and id=${value("client")} and status='active'
        on conflict (firm_id,client_id,tax_year,service_type) do nothing`);
    } else if (kind === "request" && uuid.test(value("engagement"))) {
      await tx.execute(sql`insert into requests (firm_id, engagement_id)
        select ${firm}, id from engagements where firm_id=${firm} and id=${value("engagement")} and status in ('draft','open')`);
    } else if (kind === "item" && uuid.test(value("request")) && value("label").length >= 1 && value("label").length <= 120) {
      const draft = await tx.execute(sql`select id from requests where firm_id=${firm} and id=${value("request")} and status='draft' for update`);
      if (!draft.rows.length) return false;
      return Boolean((await tx.execute(sql`insert into request_items (firm_id,request_id,label)
        select firm_id,id,${value("label")} from requests where firm_id=${firm} and id=${value("request")} and status='draft'`)).rowCount);
    } else if (kind === "issue" && uuid.test(value("request")) && /^[1-9]\d{0,8}$/.test(value("version"))) {
      return issueRequest(tx, firm, subject, value("request"), Number(value("version")));
    } else if (kind === "status" && uuid.test(value("item")) && /^[1-9]\d{0,8}$/.test(value("version"))) {
      return changeItemStatus(tx, firm, subject, value("item"), Number(value("version")), value("status"), value("reason"));
    }
    return ["client", "engagement", "request"].includes(kind);
  });
  if (!saved) throw new Error("The record changed, is unavailable, or the update is invalid.");
  revalidatePath("/");
}

export async function StaffWorkspace({ view, callbackFailed, selectedFirm }: { view?: string; callbackFailed?: boolean; selectedFirm?: string }) {
  const session = await staffAuth()?.getSession();
  const subject = await staffSubject(selectedFirm);
  if (!subject) return <div className="workspace demo-login"><main>
    <h1>{session ? "MFA confirmation required" : "EevoraDocs staff sign-in"}</h1>
    <p>{session ? "Auth0 returned a session without the required MFA confirmation. Workspace access is blocked." : "Sign in with your test account and complete multi-factor authentication."}</p>
    {callbackFailed && <p role="alert">Sign-in could not finish. Start a fresh sign-in and keep the same tab open until you return to EevoraDocs.</p>}
    {session ? <a href="/auth/logout">Sign out</a> : <a href="/auth/login">Sign in with Auth0</a>}
  </main></div>;
  const candidates = [...new Set([process.env.EEVORA_STAFF_TEST_FIRM, ...demoAccounts.map(account => account.firmId)].filter((id): id is string => !!id))];
  const available = (await Promise.all(candidates.map(id => withStaffFirm(subject, id, async tx =>
    (await tx.execute<{ id: string; name: string }>(sql`select id,name from firms where id=${id}`)).rows[0] ?? null
  )))).filter(firm => firm !== null);
  const firm = selectedFirm ?? available[0]?.id;
  const save = createRecord.bind(null, firm ?? "");
  const data = firm && await withStaffFirm(subject, firm, async tx => ({
    clients: (await tx.execute<{ id: string; display_name: string; status: string }>(sql`select id, display_name, status from clients where firm_id=${firm} order by display_name,id`)).rows,
    engagements: (await tx.execute<{ id: string; display_name: string; tax_year: number; service_type: string; status: string }>(
      sql`select e.id,c.display_name,e.tax_year,e.service_type,e.status from engagements e join clients c on (c.firm_id,c.id)=(e.firm_id,e.client_id) where e.firm_id=${firm} order by e.tax_year desc,e.id`)).rows,
    requests: (await tx.execute<{ id: string; display_name: string; tax_year: number; status: string; version: number }>(
      sql`select r.id,c.display_name,e.tax_year,r.status,r.version from requests r join engagements e on (e.firm_id,e.id)=(r.firm_id,r.engagement_id) join clients c on (c.firm_id,c.id)=(e.firm_id,e.client_id) where r.firm_id=${firm} order by r.created_at desc,r.id`)).rows,
    canWaive: view === "requests" && await canWaiveDocuments(tx, firm, subject),
    items: view === "requests" ? (await tx.execute<{ id: string; request_id: string; label: string; status: ItemStatus; version: number }>(
      sql`select id,request_id,label,status,version from request_items where firm_id=${firm} order by label,id`)).rows : [],
  }));
  if (!data) return <main><h1>Workspace access unavailable</h1><p>Your test account needs an active firm membership.</p><a href="/auth/logout">Sign out</a></main>;
  const current = view === "engagements" || view === "requests" ? view : "clients";
  return <div className="workspace staff-workspace"><a className="skip-link" href="#workspace-content">Skip to content</a><header><strong>EevoraDocs</strong><small>Test workspace · Email off</small><Appearance /><a href="/auth/logout">Sign out</a></header>
    <aside><form method="get"><input type="hidden" name="view" value={current} />
      <label>Firm<select name="firm" defaultValue={firm}>{available.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
      <button>Switch firm</button>
    </form><nav aria-label="Staff workspace">
      {([["clients", "Clients"], ["engagements", "Engagements"], ["requests", "Document requests"]] as const).map(([key, label]) =>
        <a key={key} href={`/?firm=${encodeURIComponent(firm!)}&view=${key}`} aria-current={current === key ? "page" : undefined}>{label}</a>)}
    </nav></aside>
    <main id="workspace-content" tabIndex={-1}>
      {view === "engagements" ? <>
        <h1>Engagements</h1>
        <form action={save}>
          <input type="hidden" name="kind" value="engagement" />
          <label>Client<select name="client" required>{data.clients.filter(c => c.status === "active").map(c => <option key={c.id} value={c.id}>{c.display_name}</option>)}</select></label>
          <label>Tax year<input name="year" type="number" min="1900" max="9999" required /></label>
          <label>Service<select name="service"><option value="tax">Tax</option><option value="accounting">Accounting</option></select></label>
          <button disabled={!data.clients.some(c => c.status === "active")}>Create engagement</button>
        </form>
        <ul>{data.engagements.map(e => <li key={e.id}>{e.display_name} · {e.tax_year} · {e.service_type} · {e.status}</li>)}</ul>
      </> : view === "requests" ? <>
        <h1>Document requests</h1>
        <form action={save}>
          <input type="hidden" name="kind" value="request" />
          <label>Engagement<select name="engagement" required>{data.engagements.filter(e => ["draft","open"].includes(e.status)).map(e => <option key={e.id} value={e.id}>{e.display_name} · {e.tax_year} · {e.service_type}</option>)}</select></label>
          <button disabled={!data.engagements.some(e => ["draft","open"].includes(e.status))}>Create draft request</button>
        </form>
        {data.requests.map(r => <section key={r.id}>
          <h2>{r.display_name} · {r.tax_year}</h2><p>{r.status} · Email off</p>
          {r.status === "draft" && <form action={save}>
            <input type="hidden" name="kind" value="item" /><input type="hidden" name="request" value={r.id} />
            <label>Document needed<input name="label" required maxLength={120} /></label><button>Add checklist item</button>
          </form>}
          {r.status === "draft" && <form action={save}>
            <input type="hidden" name="kind" value="issue" /><input type="hidden" name="request" value={r.id} />
            <input type="hidden" name="version" value={r.version} />
            <button disabled={!data.items.some(item => item.request_id === r.id)}>Issue request locally</button>
          </form>}
          <ul>{data.items.filter(item => item.request_id === r.id).map(item => <li key={item.id}>
            <strong>{item.label}</strong> · {labels[item.status]}
            {["draft", "issued"].includes(r.status) && nextStatuses[item.status].filter(status => status !== "waived" || data.canWaive).map(status => <form key={status} action={save}>
              <input type="hidden" name="kind" value="status" /><input type="hidden" name="item" value={item.id} />
              <input type="hidden" name="version" value={item.version} /><input type="hidden" name="status" value={status} />
              {status !== "accepted" && <label>{status === "received" ? "Receipt method" : status === "waived" ? "Waiver reason" : "Replacement reason"}<input name="reason" required maxLength={240} /></label>}
              <button>{status === "accepted" ? "Accept document" : status === "received" ? "Record receipt" : status === "waived" ? "Waive document" : "Request replacement"}</button>
            </form>)}
          </li>)}</ul>
        </section>)}
      </> : <>
        <h1>Clients</h1>
        <form action={save}><input type="hidden" name="kind" value="client" />
          <label>Display name<input name="name" required maxLength={120} /></label><button>Add client</button>
        </form>
        <ul>{data.clients.map(c => <li key={c.id}>{c.display_name} · {c.status}</li>)}</ul>
      </>}
    </main>
  </div>;
}
