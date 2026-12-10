"use client";
import { useActionState } from "react";

export function CampaignLinkForm({issue}: {issue:(previous:string,form:FormData)=>Promise<string>}) {
  const [token,action,pending] = useActionState(issue,"");
  return <form action={action}>
    <button disabled={pending}>Create 30-minute synthetic checklist link</button>
    <span aria-live="polite">{token && <a href={`/client/${token}`}>Open synthetic checklist</a>}</span>
  </form>;
}
