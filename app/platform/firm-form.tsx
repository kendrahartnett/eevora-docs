"use client";

import { useActionState } from "react";

export function FirmForm({createFirm, firmId}: {createFirm: (previous: string, form: FormData) => Promise<string>; firmId?: string}) {
  const [code, action, pending] = useActionState(
    (previous: string | null, form: FormData) => createFirm(previous ?? "", form), null);
  return <form action={action} className="onboarding-form">
    {firmId ? <input type="hidden" name="firm" value={firmId} /> : <>
    <h2>Create a firm and invite its Owner</h2>
    <label>Firm name<input name="firm" required maxLength={100} /></label>
    <label>Owner’s exact Auth0 User ID<input name="owner" required maxLength={150} /></label>
    </>}
    <button disabled={pending}>{firmId ? "Replace invitation code" : "Create synthetic firm"}</button>
    <div role="status">{code ? (firmId ? "New code ready. The previous code is invalid." : "Firm created. Owner invitation ready.") : code === "" ? "The invitation could not be created." : null}</div>
    {code && <><p>Share the <a href="/accept-owner">Owner invitation page</a> and this one-time code with the intended Owner. It expires in 24 hours.</p>
      <label>Owner invitation code<input readOnly value={code} /></label></>}
  </form>;
}
