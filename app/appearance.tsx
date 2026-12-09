"use client";

import { useEffect, useState } from "react";

export function Appearance() {
  const [theme, setTheme] = useState("system");
  useEffect(() => {
    const saved = localStorage.getItem("eevora-appearance");
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.appearance = theme;
  }, [theme]);
  return <label className="appearance">Appearance
    <select value={theme} onChange={event => {
      const value = event.target.value;
      localStorage.setItem("eevora-appearance", value);
      setTheme(value);
    }}>
      <option value="system">System</option><option value="dark">Dark</option><option value="light">Light</option>
    </select>
  </label>;
}
