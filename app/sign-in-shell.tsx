import type { ReactNode } from "react";
import { BrandMark, Wave } from "./brand-art";

export function SignInShell({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return <div className="sign-in-shell">
    <main className="sign-in-card">
      <div className="sign-in-brand"><Wave /><BrandMark /><span>EevoraDocs</span></div>
      <h1>{title}</h1>
      <p>{description}</p>
      <div className="sign-in-actions">{children}</div>
    </main>
  </div>;
}
