"use client";
import { useActionState } from "react";

export function CampaignLinkForm({issue}: {issue:(previous:string,form:FormData)=>Promise<string>}) {
  const [token,action,pending] = useActionState(
    async (previous: string | null, form: FormData) => issue(previous ?? "", form),
    null,
  );
  return <form action={action}>
    <button disabled={pending}>Create 30-minute synthetic checklist link</button>
    <span role="status" aria-atomic="true">{pending ? "Creating checklist link…" : token ? "Checklist link ready." : token === "" ? "Checklist link unavailable for this request." : ""}</span>
    {token && !pending && <a href={`/client/${token}`}>Open synthetic checklist</a>}
  </form>;
}
