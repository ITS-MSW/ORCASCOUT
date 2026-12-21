import { useId } from "react";
import { cn } from "@/lib/utils";

/*
 * The Mitos mark drawn as two strokes that turn the same way, then its two
 * bars. Each half of the loop starts where it passes under the other strand,
 * runs around its lobe and meets the other half on the crossing stroke, so
 * the mark keeps its half-turn symmetry while it is drawn.
 */
const strands = [
  "M186.1,190.6 L137,142 C109,114 74,97 52,123 C31,147 31,289 52,313 C74,339 109,321 137,293 L213,217.5",
  "M239.9,244.4 L289,293 C317,321 352,338 374,312 C395,288 395,146 374,122 C352,96 317,114 289,142 L213,217.5",
];

export function LogoLoader({
  label = "Loading",
  placement = "page",
  className,
}: {
  label?: string;
  /** `page` centers the mark in the viewport. `inline` centers it in its container. */
  placement?: "page" | "inline";
  className?: string;
}) {
  const gap = "logo-gap-" + useId().replace(/[^\w-]/g, "");
  return (
    <output
      aria-live="polite"
      data-placement={placement}
      className={cn("logo-loader", className)}
    >
      <svg
        aria-hidden
        viewBox="0 0 426 432"
        className="logo-loader-mark"
        fill="none"
        stroke="currentColor"
        strokeWidth={58}
      >
        <defs>
          {/* Each bar stops short of the crossing stroke, leaving the same gap as the loop. */}
          <clipPath id={gap + "top"}>
            <polygon points="0,0 376,0 0,376" />
          </clipPath>
          <clipPath id={gap + "bottom"}>
            <polygon points="426,58 426,432 52,432" />
          </clipPath>
        </defs>
        {strands.map((d) => (
          <path key={d} d={d} pathLength={1} className="logo-loader-strand" />
        ))}
        <g strokeLinecap="round">
          <line x1="252" y1="42" x2="252" y2="186" pathLength={1} clipPath={`url(#${gap}top)`} className="logo-loader-bar" />
          <line x1="160" y1="388" x2="160" y2="250" pathLength={1} clipPath={`url(#${gap}bottom)`} className="logo-loader-bar" />
        </g>
      </svg>
      <span className="logo-loader-label">{label}</span>
    </output>
  );
}
