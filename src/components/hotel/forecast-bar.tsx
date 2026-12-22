"use client";

import { HIGH_AT, LOW_AT } from "@/lib/occupancy-forecast";

const pct = (share: number) => Math.round(share * 100);

/**
 * One week's bar: booked share, forecast share and the two flag lines, drawn as SVG attributes
 * (no inline styles under the CSP).
 *
 * A client component on purpose: drawn from a server component, the SVG children travel in the
 * server payload and, on a long page (Amharic text is three bytes a letter), part of them can arrive
 * in a later chunk. The server renderer then streams that part as a hidden `<svg style="display:none">`
 * placeholder, whose style attribute the CSP blocks. Rendered here, the whole SVG is drawn in one go.
 */
export function ForecastBar({ forecast, booked, label }: { forecast: number; booked: number; label: string }) {
  return (
    <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-3 w-full" role="img" aria-label={label}>
      <rect x="0" y="0" width="100" height="6" rx="1.5" className="fill-muted" />
      <rect x="0" y="0" width={pct(forecast)} height="6" rx="1.5" className="fill-primary/35" />
      <rect x="0" y="0" width={pct(booked)} height="6" rx="1.5" className="fill-primary" />
      <line x1={pct(LOW_AT)} x2={pct(LOW_AT)} y1="0" y2="6" className="stroke-foreground/40" strokeWidth="0.5" />
      <line x1={pct(HIGH_AT)} x2={pct(HIGH_AT)} y1="0" y2="6" className="stroke-foreground/40" strokeWidth="0.5" />
    </svg>
  );
}
