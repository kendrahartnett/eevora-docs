"use client";

import { useEffect, useState } from "react";
import type { getDemoOverview } from "./overview-model";

const groups = [
  ["Work", "Overview", "Clients", "Document Requests", "Incoming Files"],
  ["Follow-up", "Automations", "Email Queue", "Annual Campaigns"],
  ["Manage", "Exceptions", "Reports", "Settings"],
];

export default function Overview({ firmName, firmId, overview }: { firmName: string; firmId: string; overview: ReturnType<typeof getDemoOverview> }) {
  const home = "/?firm=" + encodeURIComponent(firmId);
  const [light, setLight] = useState(false);
  useEffect(() => { setLight(localStorage.getItem("eevora-appearance") === "light"); }, []);

  return <div className={light ? "workspace light" : "workspace"}>
    <header><a href={home}><span aria-hidden="true">◆</span> EevoraDocs</a><div><small>Demo data</small><button aria-pressed={light} onClick={() => {
      localStorage.setItem("eevora-appearance", light ? "dark" : "light");
      setLight(!light);
    }}>Light mode</button></div></header>
    <aside><strong>{firmName}</strong>
      <nav aria-label="Workspace">{groups.map(([group, ...items]) =>
        <section key={group}><h2>{group}</h2>{items.map(item => item === "Overview"
          ? <a key={item} href={home} aria-current="page">{item}</a>
          : <span key={item}>{item}</span>)}</section>)}</nav>
    </aside>
    <main>
      <h1>Overview</h1><p>{firmName}</p>
      <p className="mode">Email delivery preview · <strong>Review</strong></p>
      <dl className="metrics">{[["Active clients", overview.activeClients], ["Needs client action", overview.needsClientAction], ["Awaiting staff review", overview.awaitingReview], ["Exceptions", overview.exceptions]].map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="columns">
        <section><h2>Needs your attention</h2><ul>
          <li><strong>{overview.awaitingReview} receipts awaiting review</strong><p>Received items still need staff review.</p></li>
          <li><strong>{overview.exceptions} exceptions need an owner</strong><p>{overview.deliveryFailures} delivery failures · {overview.overdueReviews} overdue review</p></li>
          <li><strong>{overview.drafts} drafts need approval</strong><p>Drafts wait for an Owner or Admin to approve them.</p></li>
        </ul></section>
        <section><h2>Next email run</h2><p>{overview.scheduled} messages in the demo queue</p><h2>Annual outreach</h2><p>2026 tax-year preparation</p></section>
      </div>
    </main>
  </div>;
}
