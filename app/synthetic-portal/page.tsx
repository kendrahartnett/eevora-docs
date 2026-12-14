import { notFound } from "next/navigation";
import { hostedPreview } from "../preview-config";

export const dynamic = "force-dynamic";

export default function SyntheticPortal() {
  if (process.env.NODE_ENV !== "development" && !hostedPreview()) notFound();
  return <div className="workspace platform-workspace"><main>
    <h1>External portal rehearsal</h1>
    <p>In a live workflow, you would sign in to your firm’s document portal and submit the files requested on your checklist.</p>
    <p>This rehearsal accepts no files or credentials. Close this tab to return to your checklist.</p>
  </main></div>;
}
