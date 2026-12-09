import type { ReactNode } from "react";
import "./styles.css";

export const metadata = { title: "EevoraDocs", description: "EevoraDocs synthetic workspace" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
