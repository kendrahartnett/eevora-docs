import { useId } from "react";

export function BrandMark({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return <svg className={className} viewBox="0 0 100 110" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-front`} x1="17" y1="90" x2="79" y2="12" gradientUnits="userSpaceOnUse"><stop stopColor="#6830dc" /><stop offset=".48" stopColor="#aa6bff" /><stop offset="1" stopColor="#e2baff" /></linearGradient>
      <linearGradient id={`${id}-side`} x1="10" y1="54" x2="48" y2="66" gradientUnits="userSpaceOnUse"><stop stopColor="#d2a4ff" /><stop offset=".5" stopColor="#8736f1" /><stop offset="1" stopColor="#4b1a95" /></linearGradient>
    </defs>
    <path d="M16 32 43 12H92L72 32H42L16 54V32Z" fill={`url(#${id}-front)`} />
    <path d="M16 32v23l26-23V13L16 32Z" fill={`url(#${id}-side)`} />
    <path d="m16 61 28-22h42L66 60H44L16 83V61Z" fill={`url(#${id}-front)`} />
    <path d="M16 61v22l28-23V39L16 61Z" fill={`url(#${id}-side)`} />
    <path d="m16 83 28-22v20h42L65 101H38c-12 0-22-6-22-18Z" fill={`url(#${id}-front)`} />
    <path d="m16 83 28-22v20l-19 16c-6-3-9-8-9-14Z" fill={`url(#${id}-side)`} />
  </svg>;
}
export function Wave() {
  return <div className="wave-field" aria-hidden="true"><svg viewBox="0 0 1440 230" preserveAspectRatio="none"><defs><linearGradient id="wave-color"><stop stopColor="#7131ac" stopOpacity=".1" /><stop offset=".35" stopColor="#a959ef" stopOpacity=".6" /><stop offset=".7" stopColor="#b665ff" stopOpacity=".8" /><stop offset="1" stopColor="#58248b" stopOpacity=".1" /></linearGradient></defs>{Array.from({ length: 24 }, (_, i) => <path key={i} d={`M-100 ${120 + i * 4} C180 ${-70 + i * 9}, 300 ${260 - i * 2}, 620 ${130 + i * 3} S1060 ${5 + i * 4}, 1540 ${110 + i * 6}`} fill="none" stroke="url(#wave-color)" strokeWidth=".7" strokeDasharray={i % 3 === 0 ? "1 5" : undefined} />)}</svg></div>;
}
