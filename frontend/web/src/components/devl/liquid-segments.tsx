"use client";

import {
  motion,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionStyle,
} from "motion/react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

export interface LiquidSegmentsOption<T extends string = string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  count?: number;
  disabled?: boolean;
  href?: string;
}

export interface LiquidSegmentsProps<T extends string = string> {
  options: LiquidSegmentsOption<T>[];
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  size?: "sm" | "default";
  fullWidth?: boolean;
  className?: string;
  "aria-label"?: string;
}

type Rect = { x: number; w: number };

export function LiquidSegments<T extends string = string>({
  options,
  value: valueProp,
  defaultValue,
  onValueChange,
  size = "default",
  fullWidth = false,
  className,
  "aria-label": ariaLabel = "Options",
}: LiquidSegmentsProps<T>) {
  const [inner, setInner] = useState<T>(defaultValue ?? options[0]?.value);
  const value = valueProp ?? inner;
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const reduce = useReducedMotion();
  const filterId = `goo-seg-${useId().replace(/:/g, "")}`;

  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLElement | null)[]>([]);
  const focusRefs = useRef<(HTMLInputElement | HTMLAnchorElement | null)[]>([]);
  const links = options.every((option) => option.href);
  const [rects, setRects] = useState<Rect[]>([]);
  const [trackWidth, setTrackWidth] = useState(0);
  const drag = useRef<{ startX: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [dragX, setDragX] = useState<number | null>(null);

  const measure = useCallback(() => {
    setRects(
      buttonRefs.current.map((b) =>
        b ? { x: b.offsetLeft, w: b.offsetWidth } : { x: 0, w: 0 },
      ),
    );
    setTrackWidth(trackRef.current?.offsetWidth ?? 0);
  }, []);

  useLayoutEffect(() => {
    measure();
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    for (const b of buttonRefs.current) if (b) observer.observe(b);
    return () => observer.disconnect();
  }, [measure, options.length]);

  const select = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    if (valueProp === undefined) setInner(option.value);
    onValueChange?.(option.value);
  };

  const nearestIndex = (x: number) => {
    let best = selectedIndex;
    let bestDistance = Number.POSITIVE_INFINITY;
    rects.forEach((r, i) => {
      if (options[i]?.disabled) return;
      const d = Math.abs(r.x + r.w / 2 - x);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    return best;
  };

  const localX = (event: PointerEvent) =>
    event.clientX - (trackRef.current?.getBoundingClientRect().left ?? 0);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    suppressClick.current = false;
    drag.current = { startX: event.clientX, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    if (!state.moved && Math.abs(event.clientX - state.startX) > 4) {
      state.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (state.moved) setDragX(localX(event));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    drag.current = null;
    if (!state?.moved) return;
    suppressClick.current = true;
    select(nearestIndex(localX(event)));
    setDragX(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, index: number) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    let next = index;
    if (step) {
      for (let i = 1; i <= options.length; i++) {
        const candidate = (index + step * i + options.length) % options.length;
        if (!options[candidate]?.disabled) {
          next = candidate;
          break;
        }
      }
    } else if (event.key === "Home")
      next = options.findIndex((o) => !o.disabled);
    else if (event.key === "End")
      next = options.findLastIndex((o) => !o.disabled);
    else return;
    event.preventDefault();
    select(next);
    focusRefs.current[next]?.focus();
  };

  const activeIndex = dragX === null ? selectedIndex : nearestIndex(dragX);
  const settled = rects[activeIndex];
  const lead =
    settled && dragX !== null
      ? {
          x: Math.min(
            Math.max(dragX - settled.w / 2, rects[0].x),
            (rects.at(-1)?.x ?? 0) + (rects.at(-1)?.w ?? 0) - settled.w,
          ),
          w: settled.w,
        }
      : settled;

  const leadX = useSpring(0, { stiffness: 520, damping: 34, mass: 0.8 });
  const leadW = useSpring(0, { stiffness: 520, damping: 34, mass: 0.8 });
  const trailX = useSpring(0, { stiffness: 230, damping: 24 });
  const trailW = useSpring(0, { stiffness: 230, damping: 24 });
  const leadLeft = useTransform(leadX, (x) => x + "px");
  const leadWidth = useTransform(leadW, (w) => w + "px");
  const trailLeft = useTransform(trailX, (x) => x + "px");
  const trailWidth = useTransform(trailW, (w) => w + "px");
  const placed = useRef(false);
  const x = lead?.x;
  const width = lead?.w;
  const settledX = settled?.x;
  const settledWidth = settled?.w;

  useLayoutEffect(() => {
    if (
      x === undefined ||
      width === undefined ||
      settledX === undefined ||
      !settledWidth
    )
      return;
    const targets: [typeof leadX, number][] = [
      [leadX, x],
      [leadW, width],
      [trailX, settledX + settledWidth * 0.1],
      [trailW, settledWidth * 0.8],
    ];
    for (const [value, to] of targets) {
      if (!placed.current || reduce) value.jump(to);
      else value.set(to);
    }
    placed.current = true;
  }, [x, width, settledX, settledWidth, reduce, leadX, leadW, trailX, trailW]);

  // The selected labels sit in a copy of the row, clipped to the blob, so text under the pill always reads.
  const clipPath = useTransform(
    [leadX, leadW, trailX, trailW],
    ([lx, lw, tx, tw]: number[]) => {
      const left = Math.min(lx, tx);
      const right = Math.max(lx + lw, tx + tw);
      return `inset(4px ${Math.max(trackWidth - right, 0)}px 4px ${left}px round var(--radius-lg))`;
    },
  );

  const segmentClass = cn(
    "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
    size === "sm" ? "h-7 px-3 text-xs" : "h-8 px-3.5 text-sm",
    fullWidth && "flex-1",
  );
  const content = (option: LiquidSegmentsOption<T>, selected: boolean) => (
    <>
      {option.icon}
      <span className={cn(fullWidth && option.icon && "@max-sm:sr-only")}>
        {option.label}
      </span>
      {option.count !== undefined && (
        <span
          className={cn(
            "min-w-5 rounded-md px-1.5 py-px text-center font-mono text-[10px] tabular-nums leading-4",
            selected ? "bg-primary-foreground/16" : "bg-foreground/8",
          )}
        >
          {option.count}
        </span>
      )}
    </>
  );

  return (
    <div
      aria-label={links ? undefined : ariaLabel}
      className={cn(
        "relative isolate inline-flex touch-pan-y select-none rounded-xl bg-muted p-1",
        fullWidth && "@container flex w-full",
        className,
      )}
      onPointerCancel={() => {
        drag.current = null;
        setDragX(null);
      }}
      onPointerDown={onPointerDown}
      onPointerLeave={() => {
        if (!drag.current?.moved) drag.current = null;
      }}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      ref={trackRef}
      role={links ? undefined : "radiogroup"}
    >
      <svg aria-hidden className="absolute size-0">
        <filter
          colorInterpolationFilters="sRGB"
          height="200%"
          id={filterId}
          width="140%"
          x="-20%"
          y="-50%"
        >
          <feGaussianBlur in="SourceGraphic" result="blur" stdDeviation="5" />
          <feColorMatrix
            in="blur"
            result="goo"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </svg>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-1.5 left-0 -z-10 w-full [filter:var(--goo-filter)]",
          !settled && "hidden",
        )}
        style={{ "--goo-filter": `url(#${filterId})` } as CSSProperties}
      >
        <motion.span
          className="absolute inset-y-px left-0 w-(--pill-width) translate-x-(--pill-x) rounded-lg bg-primary"
          style={
            { "--pill-x": trailLeft, "--pill-width": trailWidth } as MotionStyle
          }
        />
        <motion.span
          className="absolute inset-y-0 left-0.5 w-[calc(var(--pill-width)-4px)] translate-x-(--pill-x) rounded-lg bg-primary"
          style={
            { "--pill-x": leadLeft, "--pill-width": leadWidth } as MotionStyle
          }
        />
      </span>
      {/* The goo filter grows and rounds the blob, so it sits 2px inside a crisp copy of the lead that keeps the button radius. */}
      <motion.span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-1 left-0 -z-10 w-(--pill-width) translate-x-(--pill-x) rounded-lg bg-primary",
          !settled && "hidden",
        )}
        style={{ "--pill-x": leadLeft, "--pill-width": leadWidth } as MotionStyle}
      />
      {options.map((option, index) => {
        const checked = index === selectedIndex;
        const itemClass = cn(
          segmentClass,
          "cursor-pointer text-muted-foreground outline-none transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
        );
        if (option.href)
          return (
            <a
              className={itemClass}
              key={option.value}
              href={option.href}
              aria-current={checked ? "page" : undefined}
              onClick={(event) => {
                if (
                  event.ctrlKey ||
                  event.metaKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                if (!suppressClick.current) select(index);
                suppressClick.current = false;
              }}
              onKeyDown={(event) => onKeyDown(event, index)}
              ref={(node) => {
                buttonRefs.current[index] = focusRefs.current[index] = node;
              }}
            >
              {content(option, false)}
            </a>
          );
        return (
          <label
            key={option.value}
            className={itemClass}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
          >
            <input
              className="sr-only"
              type="radio"
              name={filterId}
              checked={checked}
              disabled={option.disabled}
              onChange={() => {
                if (!suppressClick.current) select(index);
                suppressClick.current = false;
              }}
              onKeyDown={(event) => onKeyDown(event, index)}
              ref={(node) => {
                focusRefs.current[index] = node;
              }}
            />
            {content(option, false)}
          </label>
        );
      })}
      <motion.div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 flex p-1 text-primary-foreground [clip-path:var(--pill-clip)]",
          !settled && "hidden",
        )}
        style={{ "--pill-clip": clipPath } as MotionStyle}
      >
        {options.map((option) => (
          <span className={segmentClass} key={option.value}>
            {content(option, true)}
          </span>
        ))}
      </motion.div>
    </div>
  );
}
