import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { mfaClaim, staffAuth } from "./auth0";
import { discoverFirmIds, withStaffFirm, withStaffIdentity } from "./staff-db";
import { canWaiveDocuments, changeItemStatus, issueRequest, labels, nextStatuses, routineReminderEligible, type ItemStatus } from "./checklist";
import { Appearance } from "./appearance";
import { saveClient, setClientLifecycle, setReminderPause } from "./client-operations";
import { createDraftRequest, publishTemplate } from "./request-templates";
import { runMailCommand } from "./synthetic-mail";
import { campaignAudience } from "./campaigns";
import type { CampaignSegment } from "./campaign-audience";
import { createSyntheticLink } from "./client-link";
import { CampaignLinkForm } from "./campaign-link-form";
import { redirect } from "next/navigation";
import { staffSubject } from "./staff-subject";
import { SignInShell } from "./sign-in-shell";
import { BrandMark } from "./brand-art";
import { hostedPreview, syntheticGovernanceEnabled } from "./preview-config";
import { runSyntheticMailCycle } from "./synthetic-mail-cycle";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function issueClientLink(firm: string, request: string, _previous: string) {
  "use server";
  const actor = await staffSubject(firm);
  if (!actor || !uuid.test(request)) return "";
  return (await withStaffFirm(actor,firm,tx=>createSyntheticLink(tx,firm,request))) ?? "";
}

async function createRecord(firm: string, form: FormData) {
  "use server";
  const subject = await staffSubject(firm);
  if (!subject || !firm) throw new Error("Staff access required.");
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const kind = value("kind");
  const saved = await withStaffFirm(subject, firm, async tx => {
    if (kind === "annual-permission" && uuid.test(value("client"))) {
      return Boolean((await tx.execute(sql`UPDATE clients SET annual_outreach_allowed=${value("allow")==="on"},
        annual_outreach_suppressed=${value("suppress")==="on"} WHERE firm_id=${firm} AND id=${value("client")}`)).rowCount);
    }
    if (kind === "campaign") {
      const [member] = (await tx.execute<{role:string}>(sql`SELECT role FROM memberships WHERE firm_id=${firm} AND user_id=${subject} AND active`)).rows;
      if (!member || member.role === "staff") return false;
      const state = value("state");
      if (state === "draft") {
        const season = Number(value("season"));
        const segment = value("segment");
        const due = new Date(value("due")+"Z");
        if (!Number.isInteger(season) || season<2000 || season>9999 || !["current","previous","prospective"].includes(segment) ||
          !value("subject") || value("subject").length>120 || !value("body") || value("body").length>2000 || !Number.isFinite(due.valueOf())) return false;
        await tx.execute(sql`INSERT INTO annual_campaigns(firm_id,season,segment,subject,body,due_at)
          VALUES (${firm},${season},${segment},${value("subject")},${value("body")},${due.toISOString()})`);
        return true;
      }
      if (!uuid.test(value("campaign")) || !["scheduled","paused","cancelled"].includes(state)) return false;
      return Boolean((await tx.execute(sql`UPDATE annual_campaigns SET state=${state},
        approved_by=CASE WHEN ${state}='scheduled' THEN ${subject} ELSE approved_by END
        WHERE firm_id=${firm} AND id=${value("campaign")} AND state IN ('draft','scheduled','paused')
          AND (${state}<>'paused' OR state='scheduled')`)).rowCount);
    }
    if (kind === "revoke-links" && uuid.test(value("request"))) {
      await tx.execute(sql`UPDATE synthetic_client_links SET revoked=true WHERE firm_id=${firm} AND request_id=${value("request")} AND NOT revoked`);
      return true;
    }
    if (kind === "mail") {
      const command = value("command");
      if (command === "cycle" && hostedPreview()) {
        const ownerOrAdmin = await tx.execute(sql`SELECT 1 FROM memberships WHERE firm_id=${firm} AND user_id=${subject}
          AND active AND role IN ('admin','owner')`);
        return !!ownerOrAdmin.rows.length && runSyntheticMailCycle(tx, firm, subject);
      }
      return (command !== "approve" || uuid.test(value("message"))) &&
        runMailCommand(tx, firm, subject, command, value("message"), {subject:value("subject"),body:value("body")});
    }
    if (kind === "client" || kind === "edit-client") {
      if (kind === "edit-client" && !uuid.test(value("client"))) return false;
      if (kind === "client" && value("confirmDuplicate") !== "on") {
        const duplicate = await tx.execute(sql`select 1 from clients where firm_id=${firm}
          and (lower(btrim(display_name))=lower(${value("name")}) or (${value("email")}<>'' and lower(contact_email)=lower(${value("email")}))) limit 1`);
        if (duplicate.rows.length) return "duplicate";
      }
      return saveClient(tx, firm, { id: kind === "edit-client" ? value("client") : undefined,
        name: value("name"), relationship: value("relationship") || "current", email: value("email"), allowed: value("contactAllowed") === "on" });
    } else if (kind === "client-lifecycle" && uuid.test(value("client"))) {
      const active = value("active") === "true";
      const changed = await setClientLifecycle(tx, firm, value("client"), active);
      if (changed) await tx.execute(sql`insert into client_operation_events(firm_id,client_id,actor_id,action)
        values (${firm},${value("client")},${subject},${active ? "Client reopened" : "Client archived"})`);
      return changed;
    } else if ((kind === "pause-client" || kind === "pause-request") && uuid.test(value("record"))) {
      const scope = kind === "pause-client" ? "client" : "request";
      const paused = value("paused") === "true";
      const changed = await setReminderPause(tx, firm, scope, value("record"), paused);
      if (changed && scope === "client") await tx.execute(sql`insert into client_operation_events(firm_id,client_id,actor_id,action)
        values (${firm},${value("record")},${subject},${paused ? "Client reminders paused" : "Client reminders resumed"})`);
      if (changed && scope === "request") await tx.execute(sql`insert into client_operation_events(firm_id,client_id,actor_id,action)
        select r.firm_id,e.client_id,${subject},${paused ? "Request reminders paused" : "Request reminders resumed"}
        from requests r join engagements e on (r.firm_id,r.engagement_id)=(e.firm_id,e.id) where r.firm_id=${firm} and r.id=${value("record")}`);
      return changed;
    } else if (kind === "engagement" && uuid.test(value("client")) && /^\d{4}$/.test(value("year"))
      && Number(value("year")) >= 1900 && ["tax", "accounting"].includes(value("service"))) {
      await tx.execute(sql`insert into engagements (firm_id, client_id, tax_year, service_type)
        select ${firm}, id, ${Number(value("year"))}, ${value("service")} from clients where firm_id=${firm} and id=${value("client")} and status='active'
        on conflict (firm_id,client_id,tax_year,service_type) do nothing`);
    } else if (kind === "request" && uuid.test(value("engagement"))) {
      const [id, version, extra] = value("template").split(":");
      if (value("template") && (!uuid.test(id) || !/^[1-9]\d{0,8}$/.test(version ?? "") || extra !== undefined)) return false;
      return createDraftRequest(tx, firm, value("engagement"), id ? { id, version: Number(version) } : undefined);
    } else if (kind === "template" && (!value("templateId") || uuid.test(value("templateId")))) {
      return publishTemplate(tx, firm, value("name"), value("checklist"), value("templateId") || undefined);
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
  if (saved === "duplicate") redirect(`/?firm=${encodeURIComponent(firm)}&view=clients&duplicate=1`);
  if (!saved) throw new Error("The record changed, is unavailable, or the update is invalid.");
  revalidatePath("/");
}

export async function StaffWorkspace({ view = "overview", callbackFailed, selectedFirm, query, clientId, duplicate, purged, demoSignOut }: {
  view?: string; callbackFailed?: boolean; selectedFirm?: string; query?: string; clientId?: string; duplicate?: boolean; purged?: string; demoSignOut?: () => Promise<void>;
}) {
  const session = await staffAuth()?.getSession();
  const subject = await staffSubject(selectedFirm);
  if (!subject) return <SignInShell title={session ? "MFA confirmation required" : "Welcome back"}
    description={session ? "Sign out and sign in again to complete multi-factor authentication." : "Sign in to manage your firm’s clients, document requests, and reviews."}>
    {callbackFailed && <p role="alert">Sign-in could not finish. Start a fresh sign-in and keep the same tab open until you return to EevoraDocs.</p>}
    {session ? <a className="primary-action" href="/auth/logout">Sign out</a> : <a className="primary-action" href="/auth/login">Sign in to EevoraDocs</a>}
  </SignInShell>;
  const candidates = await discoverFirmIds(subject);
  const platformAdmin = !demoSignOut && await withStaffIdentity(subject, async tx =>
    (await tx.execute<{allowed:boolean}>(sql`SELECT public.is_platform_admin() AS allowed`)).rows[0]?.allowed);
  const available = (await Promise.all(candidates.map(id => withStaffFirm(subject, id, async tx =>
    (await tx.execute<{ id: string; name: string }>(sql`select id,name from firms where id=${id}`)).rows[0] ?? null
  )))).filter(firm => firm !== null);
  const preferred = process.env.EEVORA_STAFF_TEST_FIRM;
  const firm = selectedFirm ?? available.find(option => option.id === preferred)?.id ?? available[0]?.id;
  const save = createRecord.bind(null, firm ?? "");
  const data = firm && await withStaffFirm(subject, firm, async tx => ({
    governance: view === "reports" && syntheticGovernanceEnabled() &&
      (await tx.execute<{ allowed: boolean }>(sql`SELECT public.is_synthetic_firm_owner(${firm}) AS allowed`)).rows[0]?.allowed,
    campaigns: view === "campaigns" ? await Promise.all((await tx.execute<{id:string;season:number;segment:CampaignSegment;subject:string;body:string;state:string;due_at:string;eligible:number|null;simulated:number|null}>(sql`
      SELECT c.*,r.eligible,r.simulated FROM annual_campaigns c LEFT JOIN annual_campaign_runs r ON (r.firm_id,r.campaign_id)=(c.firm_id,c.id)
      WHERE c.firm_id=${firm} ORDER BY c.due_at DESC,c.id`)).rows.map(async c=>({...c,audience:c.state==="draft"?await campaignAudience(tx,firm,c.segment):[]}))) : [],
    campaignAdmin: view === "campaigns" && !!(await tx.execute(sql`SELECT 1 FROM memberships WHERE firm_id=${firm} AND user_id=${subject} AND active AND role IN ('admin','owner')`)).rows.length,
    report: view === "reports" ? (await tx.execute<{documents:number;review:number;routine:number;annual:number}>(sql`SELECT
      (SELECT count(*)::int FROM request_items WHERE firm_id=${firm}) documents,
      (SELECT count(*)::int FROM request_items WHERE firm_id=${firm} AND status='received') review,
      (SELECT count(*)::int FROM synthetic_delivery_events WHERE firm_id=${firm} AND event='simulated_delivered') routine,
      (SELECT coalesce(sum(simulated),0)::int FROM annual_campaign_runs WHERE firm_id=${firm}) annual`)).rows[0] : null,
    mail: view === "mail" ? (await tx.execute<{id:string;state:string;label:string}>(sql`
      select m.id,m.state,i.label from synthetic_mail m join request_items i
        on (m.firm_id,m.item_id)=(i.firm_id,i.id) where m.firm_id=${firm} order by m.due_at desc,m.id`)).rows : [],
    mailSettings: view === "mail" ? (await tx.execute<{mode:string;paused:boolean;role:string}>(sql`
      select coalesce(s.mode,'review') as mode,coalesce(s.paused,false) as paused,m.role
      from memberships m left join synthetic_mail_settings s on s.firm_id=m.firm_id
      where m.firm_id=${firm} and m.user_id=${subject} and m.active`)).rows[0] : null,
    clients: (await tx.execute<{ id: string; display_name: string; status: string; relationship: string; contact_email: string | null; contact_allowed: boolean; reminders_paused: boolean; annual_outreach_allowed:boolean; annual_outreach_suppressed:boolean }>(
      sql`select id, display_name, status, relationship, contact_email, contact_allowed, reminders_paused, annual_outreach_allowed, annual_outreach_suppressed from clients where firm_id=${firm} order by display_name,id`)).rows,
    engagements: (await tx.execute<{ id: string; client_id: string; display_name: string; tax_year: number; service_type: string; status: string }>(
      sql`select e.id,e.client_id,c.display_name,e.tax_year,e.service_type,e.status from engagements e join clients c on (c.firm_id,c.id)=(e.firm_id,e.client_id) where e.firm_id=${firm} order by e.tax_year desc,e.id`)).rows,
    requests: (await tx.execute<{ id: string; display_name: string; tax_year: number; status: string; version: number; client_id: string; reminders_paused: boolean; client_paused: boolean; client_status: string }>(
      sql`select r.id,e.client_id,r.reminders_paused,c.reminders_paused as client_paused,c.status as client_status,c.display_name,e.tax_year,r.status,r.version from requests r join engagements e on (e.firm_id,e.id)=(r.firm_id,r.engagement_id) join clients c on (c.firm_id,c.id)=(e.firm_id,e.client_id) where r.firm_id=${firm} order by r.created_at desc,r.id`)).rows,
    templates: view === "requests" ? (await tx.execute<{ id:string; name:string; version:number; labels:string[] }>(
      sql`select distinct on (t.id) t.id,t.name,v.version,v.labels from request_templates t join request_template_versions v
        on (t.firm_id,t.id)=(v.firm_id,v.template_id) where t.firm_id=${firm} order by t.id,v.version desc`)).rows : [],
    clientHistory: typeof clientId === "string" && uuid.test(clientId) ? (await tx.execute<{id:string; actor_id:string; action:string; occurred_at:string}>(sql`
      select id,actor_id,action,occurred_at from client_operation_events where firm_id=${firm} and client_id=${clientId}
      order by occurred_at desc,id limit 100`)).rows : [],
    history: typeof clientId === "string" && uuid.test(clientId) ? (await tx.execute<{ id:string; label:string; actor_id:string; from_status:ItemStatus; to_status:ItemStatus; source:string; reason:string|null; occurred_at:string }>(sql`
      select h.id,i.label,h.actor_id,h.from_status,h.to_status,h.source,h.reason,h.occurred_at
      from request_item_events h join request_items i on (h.firm_id,h.item_id)=(i.firm_id,i.id)
      join requests r on (i.firm_id,i.request_id)=(r.firm_id,r.id)
      join engagements e on (r.firm_id,r.engagement_id)=(e.firm_id,e.id)
      where h.firm_id=${firm} and e.client_id=${clientId} order by h.occurred_at desc,h.id limit 100`)).rows : [],
    canWaive: (view === "requests" || view === "review") && await canWaiveDocuments(tx, firm, subject),
    canCorrect: view === "requests" && Boolean((await tx.execute(sql`select 1 from memberships where firm_id=${firm}
      and user_id=${subject} and active and role in ('owner','admin')`)).rows.length),
    items: ["requests","overview","review"].includes(view ?? "") || clientId ? (await tx.execute<{ id: string; request_id: string; label: string; status: ItemStatus; version: number }>(
      sql`select id,request_id,label,status,version from request_items where firm_id=${firm} order by label,id`)).rows : [],
    overview: view === "overview" ? (await tx.execute<{ drafts: number; upcoming: string | null }>(sql`SELECT
      (SELECT count(*)::int FROM synthetic_mail WHERE firm_id=${firm} AND state='draft') AS drafts,
      (SELECT min(due_at) FROM annual_campaigns WHERE firm_id=${firm} AND state='scheduled') AS upcoming`)).rows[0] : null,
  }));
  if (!data) return <SignInShell title="Workspace access unavailable" description="Your test account needs an active firm membership.">
    {platformAdmin && <a className="primary-action" href="/platform">Platform administration</a>}
    <a href="/accept-owner">Accept Owner invitation</a><a href="/auth/logout">Sign out</a>
  </SignInShell>;
  const current = ["engagements","requests","overview","review","mail","campaigns","reports"].includes(view ?? "") ? view : "clients";
  const client = typeof clientId === "string" ? data.clients.find(row => row.id === clientId) : undefined;
  const search = typeof query === "string" ? query.trim().slice(0, 120) : "";
  const directory = data.clients.filter(row => !search || [row.display_name, row.contact_email].some(value => value?.toLowerCase().includes(search.toLowerCase())));
  const workspaceUrl = (target: string) => `/?firm=${encodeURIComponent(firm!)}&view=${target}`;
  const awaitingReview = data.items.filter(item => item.status === "received").length;
  return <div className="workspace staff-workspace"><a className="skip-link" href="#workspace-content">Skip to content</a><header><a className="workspace-brand" href={workspaceUrl("overview")}><BrandMark />EevoraDocs</a><small>Test workspace · Email off</small><Appearance />{demoSignOut ? <form className="header-signout" action={demoSignOut}><button>Sign out</button></form> : <a href="/auth/logout">Sign out</a>}</header>
    <aside><form method="get"><input type="hidden" name="view" value={current} />
      <label>Firm<select name="firm" defaultValue={firm}>{available.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
      <button>Switch firm</button>
    </form><nav aria-label="Staff workspace">
      {([["overview","Overview"],["clients", "Clients"], ["engagements", "Engagements"], ["requests", "Document requests"],["review","Verification queue"],["mail","Email queue"],["campaigns","Annual campaigns"],["reports","Reports"]] as const).map(([key, label]) =>
        <a key={key} href={workspaceUrl(key)} aria-current={current === key ? "page" : undefined}>{label}</a>)}
    </nav>{platformAdmin && <nav aria-label="Platform"><a href="/platform">Platform administration</a></nav>}</aside>
    <main id="workspace-content" tabIndex={-1}>
      {view === "campaigns" ? <>
        <h1>Annual campaigns</h1><p>Synthetic scheduling only. Live email is off.</p>
        {data.campaignAdmin && <form action={save}>
          <input type="hidden" name="kind" value="campaign" /><input type="hidden" name="state" value="draft" />
          <label>Season<input type="number" name="season" min="2000" max="9999" required /></label>
          <label>Segment<select name="segment"><option value="current">Current</option><option value="previous">Previous</option><option value="prospective">Prospective</option></select></label>
          <label>Subject<input name="subject" required maxLength={120} /></label>
          <label>Body<textarea name="body" required maxLength={2000} /></label>
          <label>Scheduled date and time (UTC)<input type="datetime-local" name="due" required /></label>
          <button>Create campaign draft</button>
        </form>}
        {data.campaigns.map(c=><section key={c.id}>
          <h2>{c.subject}</h2><p>{c.season} · {c.segment} · {c.state} · {new Date(c.due_at).toISOString()}</p>
          <p>{c.body}</p>
          {c.state==="draft" && <details><summary>Recipient preview ({c.audience.length})</summary><ul>{c.audience.map(r=><li key={r.email}>{r.email}</li>)}</ul></details>}
          {c.simulated!==null && <p>Run result: {c.simulated} simulated out of {c.eligible} eligible</p>}
          {data.campaignAdmin && ["draft","paused","scheduled"].includes(c.state) && <form action={save}>
            <input type="hidden" name="kind" value="campaign" /><input type="hidden" name="campaign" value={c.id} />
            {c.state==="scheduled" ? <button name="state" value="paused">Pause</button> : <button name="state" value="scheduled">{c.state==="draft"?"Approve and schedule":"Resume"}</button>}
            <button name="state" value="cancelled">Cancel campaign</button>
          </form>}
        </section>)}
      </> : view === "reports" && data.report ? <>
        <h1>Reports</h1><p>Synthetic firm totals</p>
        <dl><dt>Checklist items</dt><dd>{data.report.documents}</dd><dt>Awaiting review</dt><dd>{data.report.review}</dd>
        <dt>Routine simulations delivered</dt><dd>{data.report.routine}</dd><dt>Annual simulations delivered</dt><dd>{data.report.annual}</dd></dl>
        {data.governance && firm && <section>
          <h2>Synthetic data controls</h2>
          <form method="post" action={`/synthetic-governance?firm=${encodeURIComponent(firm)}&action=export`}>
            <button>Download synthetic firm export</button>
          </form>
          <p>Remove synthetic checklist links that expired at least 24 hours ago.</p>
          <form method="post" action={`/synthetic-governance?firm=${encodeURIComponent(firm)}&action=purge`}>
            <button>Remove expired synthetic links</button>
          </form>
          {typeof purged === "string" && /^\d{1,10}$/.test(purged) && <p role="status">Expired links removed: {purged}</p>}
        </section>}
      </> : view === "mail" && data.mailSettings ? <>
        <h1>Email queue</h1>
        <p>Simulation only. Live email is off.</p>
        {hostedPreview() && data.mailSettings.role !== "staff" && <form action={save}>
          <input type="hidden" name="kind" value="mail" />
          <button name="command" value="cycle">Run synthetic mail and campaigns</button>
        </form>}
        <p>Mode: {data.mailSettings.mode} · {data.mailSettings.paused ? "Paused" : "Unpaused"}</p>
        <form action={save}><input type="hidden" name="kind" value="mail" />
          <button name="command" value="plan" disabled={data.mailSettings.paused}>Plan synthetic reminders</button>
          {data.mailSettings.role !== "staff" && <>
            <button name="command" value="dispatch" disabled={data.mailSettings.paused}>Simulate dispatch</button>
            <button name="command" value={data.mailSettings.paused ? "resume" : "pause"}>{data.mailSettings.paused ? "Resume" : "Pause"} queue</button>
            {data.mailSettings.mode === "automatic" && <button name="command" value="review">Switch to Review</button>}
            {data.mailSettings.role === "owner" && data.mailSettings.mode === "review" && <button name="command" value="automatic">Enable Automatic simulation</button>}
          </>}
        </form>
        {!data.mail.length && <p>No synthetic reminders queued.</p>}
        {data.mailSettings.role !== "staff" && <form action={save}>
          <input type="hidden" name="kind" value="mail" />
          <label>Template subject<input name="subject" required maxLength={120} /></label>
          <label>Template body<textarea name="body" required maxLength={2000} /></label>
          <button name="command" value="publish">Publish template version</button>
        </form>}
        <ul>{data.mail.map(message => <li key={message.id}>{message.label} · {message.state}
          {message.state === "draft" && data.mailSettings?.role !== "staff" && <form action={save}>
            <input type="hidden" name="kind" value="mail" /><input type="hidden" name="message" value={message.id} />
            <button name="command" value="approve">Approve draft</button>
          </form>}
        </li>)}</ul>
      </> : view === "overview" && data.overview ? <div className="overview-dashboard">
        <div className="overview-heading">
          <div><p className="firm-name">{available.find(option => option.id === firm)?.name}</p><h1>Overview</h1></div>
          <a className="primary-action" href={workspaceUrl("requests")}>Create request</a>
        </div>
        <dl className="dashboard-metrics">
          <div><dt>Active clients</dt><dd>{data.clients.filter(c => c.status === "active").length}</dd></div>
          <div><dt>Needs client action</dt><dd>{data.items.filter(i => i.status === "requested" || i.status === "needs_replacement").length}</dd></div>
          <div><dt>Awaiting staff review</dt><dd>{awaitingReview}</dd></div>
        </dl>
        <div className="dashboard-panel">
          <section aria-labelledby="attention-title">
            <h2 id="attention-title">Needs your attention</h2>
            <ul className="dashboard-queue">
              <li><div><strong>{awaitingReview ? `${awaitingReview} awaiting staff review` : "No receipts awaiting review"}</strong>
                <p>Review received documents before accepting them.</p></div><a href={workspaceUrl("review")}>Review receipts</a></li>
              <li><div><strong>{data.overview.drafts ? `${data.overview.drafts} email drafts` : "No email drafts"}</strong>
                <p>Open the queue to see reminders and approvals.</p></div><a href={workspaceUrl("mail")}>Open email queue</a></li>
            </ul>
          </section>
          <section aria-labelledby="outreach-title">
            <h2 id="outreach-title">Annual outreach</h2>
            <p>{data.overview.upcoming ? <>Next campaign <time dateTime={new Date(data.overview.upcoming).toISOString()}>{new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(data.overview.upcoming))} UTC</time></> : "No campaign scheduled."}</p>
            <a href={workspaceUrl("campaigns")}>View campaigns</a>
          </section>
        </div>
      </div> : view === "review" ? <>
        <h1>Verification queue</h1>
        {!data.items.some(i => i.status === "received") && <p>No documents awaiting review.</p>}
        <ul>{data.items.filter(i => i.status === "received").map(i => {
          const request = data.requests.find(r => r.id === i.request_id);
          return <li key={i.id}><a href={`/?firm=${encodeURIComponent(firm!)}&view=requests#request-${i.request_id}`}>{i.label} · {request?.display_name} · {request?.tax_year}</a> · Received</li>;
        })}</ul>
      </> : view === "engagements" ? <>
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
          <label>Checklist template<select name="template"><option value="">Blank checklist</option>{data.templates.map(t => <option key={t.id} value={`${t.id}:${t.version}`}>{t.name} · v{t.version}</option>)}</select></label>
          <button disabled={!data.engagements.some(e => ["draft","open"].includes(e.status))}>Create draft request</button>
        </form>
        <details><summary>Checklist templates</summary>
          <form action={save}><input type="hidden" name="kind" value="template" />
            <label>Existing template<select name="templateId"><option value="">New template</option>{data.templates.map(t => <option key={t.id} value={t.id}>{t.name} · v{t.version}</option>)}</select></label>
            <label>Template name<input name="name" required maxLength={120} /></label>
            <label>Checklist items, one per line<textarea name="checklist" required maxLength={3025} /></label>
            <button>Save template version</button>
          </form>
        </details>
        {data.requests.map(r => <section key={r.id} id={`request-${r.id}`}>
          <h2>{r.display_name} · {r.tax_year}</h2><p>{r.status} · Email off</p>
          {r.status==="issued" && <>
            <CampaignLinkForm issue={issueClientLink.bind(null,firm!,r.id)} />
            <p>Share the checklist link with the synthetic client. Use the external portal for file transfer, then record receipt here after confirming delivery.</p>
            <form action={save}><input type="hidden" name="kind" value="revoke-links" /><input type="hidden" name="request" value={r.id} /><button>Revoke checklist links</button></form>
          </>}
          <p>{r.client_paused ? "Client reminders paused" : r.reminders_paused ? "Request reminders paused" : "Reminders unpaused"}</p>
          <form action={save}><input type="hidden" name="kind" value="pause-request" /><input type="hidden" name="record" value={r.id} />
            <input type="hidden" name="paused" value={String(!r.reminders_paused)} /><button>{r.reminders_paused ? "Resume request reminders" : "Pause request reminders"}</button>
          </form>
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
            {item.status === "requested" && !routineReminderEligible(item, r) && <small> · Routine reminder suppressed</small>}
            {["draft", "issued"].includes(r.status) && (!["accepted","waived"].includes(item.status) || data.canCorrect) &&
              nextStatuses[item.status].filter(status => status !== "waived" || data.canWaive).map(status => <form key={status} action={save}>
              <input type="hidden" name="kind" value="status" /><input type="hidden" name="item" value={item.id} />
              <input type="hidden" name="version" value={item.version} /><input type="hidden" name="status" value={status} />
              {status !== "accepted" && <label>{status === "received" ? "Receipt method" : status === "waived" ? "Waiver reason" : "Reason"}<input name="reason" required maxLength={240} /></label>}
              <button>{status === "accepted" ? "Accept document" : status === "received" ? "Record receipt" : status === "waived" ? "Waive document" : status === "missing" ? "Reopen requirement" : "Require replacement"}</button>
            </form>)}
            {r.status === "issued" && nextStatuses[item.status].includes("received") && <form action={save}>
              <input type="hidden" name="kind" value="status" /><input type="hidden" name="item" value={item.id} />
              <input type="hidden" name="version" value={item.version} /><input type="hidden" name="status" value="received" />
              <input type="hidden" name="reason" value="External portal" />
              <button>Record confirmed portal receipt</button>
            </form>}
          </li>)}</ul>

        </section>)}
      </> : <>
        <h1>Clients</h1>
        {clientId ? client ? <section>
          <h2>{client.display_name}</h2><p>{client.status} · {client.reminders_paused ? "Reminders paused" : "Reminders available"} · Email off</p>
          <form action={save}><input type="hidden" name="kind" value="annual-permission" /><input type="hidden" name="client" value={client.id} />
            <label><input type="checkbox" name="allow" defaultChecked={client.annual_outreach_allowed} /> Allow annual outreach</label>
            <label><input type="checkbox" name="suppress" defaultChecked={client.annual_outreach_suppressed} /> Suppress annual outreach</label>
            <button>Save annual preferences</button>
          </form>
          <form action={save}><input type="hidden" name="kind" value="edit-client" /><input type="hidden" name="client" value={client.id} />
            <label>Display name<input name="name" required maxLength={120} defaultValue={client.display_name} /></label>
            <label>Relationship<select name="relationship" defaultValue={client.relationship}><option value="current">Current</option><option value="previous">Previous</option><option value="prospective">Prospective</option></select></label>
            <label>Contact email<input name="email" type="email" maxLength={254} defaultValue={client.contact_email ?? ""} /></label>
            <label><input type="checkbox" name="contactAllowed" defaultChecked={client.contact_allowed} /> Allow contact</label><button>Save client</button>
          </form>
          <form action={save}><input type="hidden" name="kind" value="client-lifecycle" /><input type="hidden" name="client" value={client.id} />
            <input type="hidden" name="active" value={String(client.status === "archived")} /><button>{client.status === "archived" ? "Reopen client" : "Archive client"}</button>
          </form>
          <form action={save}><input type="hidden" name="kind" value="pause-client" /><input type="hidden" name="record" value={client.id} />
            <input type="hidden" name="paused" value={String(!client.reminders_paused)} /><button>{client.reminders_paused ? "Resume client reminders" : "Pause client reminders"}</button>
          </form>
          <h3>Tax-year engagements</h3><ul>{data.engagements.filter(e => e.client_id === client.id).map(e => <li key={e.id}>{e.tax_year} · {e.service_type} · {e.status}</li>)}</ul>
          <h3>Document requests</h3><ul>{data.requests.filter(r => r.client_id === client.id).map(r => <li key={r.id}>
            <a href={`/?firm=${encodeURIComponent(firm!)}&view=requests#request-${r.id}`}>{r.tax_year} · {r.status}</a>
          </li>)}</ul>
          <h3>Document activity</h3><ul>{data.history.map(event => <li key={event.id}>
            {event.label} · {labels[event.from_status]} → {labels[event.to_status]} · {event.source}
            {" · "}<time dateTime={new Date(event.occurred_at).toISOString()}>{new Date(event.occurred_at).toISOString().slice(0,16).replace("T"," ")} UTC</time>
            {" · "}{event.actor_id}{event.reason ? ` · ${event.reason}` : ""}
          </li>)}</ul>
          <h3>Client activity</h3><ul>{data.clientHistory.map(event => <li key={event.id}>
            {event.action} · {event.actor_id} · <time dateTime={new Date(event.occurred_at).toISOString()}>{new Date(event.occurred_at).toISOString().slice(0,16).replace("T"," ")} UTC</time>
          </li>)}</ul>
        </section> : <p>Client unavailable.</p> : <>
          <form method="get"><input type="hidden" name="firm" value={firm} /><input type="hidden" name="view" value="clients" />
            <label>Search clients<input name="q" type="search" maxLength={120} defaultValue={search} /></label><button>Search</button>
          </form>
          {duplicate && <p role="alert">A matching name or contact exists in this firm. Review the directory before adding another record.</p>}
          <form action={save}><input type="hidden" name="kind" value="client" />
            <label>Display name<input name="name" required maxLength={120} /></label>
            <label>Relationship<select name="relationship"><option value="current">Current</option><option value="previous">Previous</option><option value="prospective">Prospective</option></select></label>
            <label>Contact email<input name="email" type="email" maxLength={254} /></label>
            {duplicate && <label><input type="checkbox" name="confirmDuplicate" /> Add anyway</label>}<button>Add client</button>
          </form>
          {!directory.length && <p>No matching clients.</p>}
          <ul>{directory.map(c => <li key={c.id}><a href={`/?firm=${encodeURIComponent(firm!)}&view=clients&client=${c.id}`}>{c.display_name}</a> · {c.status}</li>)}</ul>
        </>}
      </>}
    </main>
  </div>;
}
