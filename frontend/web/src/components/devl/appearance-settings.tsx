// Devl Appearance Settings: theme previews and type controls for this workspace.
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";
import {
  RadioGroupPrimitive,
  RadioPrimitive,
} from "@/components/ui/radio-group";
import {
  useDisplayPreferences,
  fontSizes,
} from "../../lib/display-preferences";

type ThemeChoice = "system" | "light" | "dark";
const tintTransition =
  "transition-[background-color,color,border-color] duration-300 ease-out";

const themeOptions: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function ThemeThumb({ variant }: { variant: "light" | "dark" }) {
  return (
    <span
      className={cn(
        "flex size-full bg-background",
        variant === "dark" && "dark",
      )}
      data-theme-preview={variant}
    >
      <span className="flex w-[26%] flex-col gap-[6%] border-r bg-muted px-[5%] pt-[9%]">
        <span
          className={cn(
            "size-2.5 rounded-[calc(var(--radius)*0.3)] bg-primary",
            tintTransition,
          )}
        />
        <span className="h-1 w-4/5 rounded-full bg-foreground/20" />
        <span className="h-1 w-3/5 rounded-full bg-foreground/12" />
        <span className="h-1 w-4/5 rounded-full bg-foreground/12" />
      </span>
      <span className="flex flex-1 flex-col gap-[7%] px-[8%] pt-[9%]">
        <span className="flex items-center justify-between">
          <span className="h-1.5 w-2/5 rounded-full bg-foreground/56" />
          <span
            className={cn(
              "h-2.5 w-1/4 rounded-[calc(var(--radius)*0.3)] bg-primary",
              tintTransition,
            )}
          />
        </span>
        {[0, 1, 2, 3].map((row) => (
          <span
            className="flex items-center gap-[6%] border-b pb-[5%] last:border-b-0"
            key={row}
          >
            <span className="size-1.5 shrink-0 rounded-[calc(var(--radius)*0.2)] border border-foreground/24" />
            <span
              className={cn(
                "h-1 rounded-full bg-foreground/16",
                row % 2 ? "w-1/2" : "w-3/4",
              )}
            />
          </span>
        ))}
      </span>
    </span>
  );
}

function ThemeCard({ value, label }: { value: ThemeChoice; label: string }) {
  return (
    <RadioPrimitive.Root
      className="group flex min-w-0 cursor-pointer flex-col items-center gap-2 outline-none"
      value={value}
    >
      <span
        className={cn(
          "relative block aspect-[16/11] w-full overflow-hidden rounded-lg border ring-offset-2 ring-offset-background transition-[box-shadow,scale] duration-150 ease-out group-active:scale-[0.98] group-focus-visible:ring-2 group-focus-visible:ring-ring",
          "group-data-checked:ring-2 group-data-checked:ring-foreground [@media(hover:hover)]:group-hover:not-group-data-checked:border-foreground/24",
        )}
      >
        {value === "system" ? (
          <>
            <span className="absolute inset-0">
              <ThemeThumb variant="light" />
            </span>
            <span className="absolute inset-0 [clip-path:inset(0_0_0_50%)]">
              <ThemeThumb variant="dark" />
            </span>
          </>
        ) : (
          <ThemeThumb variant={value} />
        )}
        <RadioPrimitive.Indicator
          className="absolute top-1.5 right-1.5 flex size-4.5 items-center justify-center rounded-full bg-foreground text-background shadow-xs/5 transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-75 data-starting-style:opacity-0"
          keepMounted={false}
        >
          <CheckIcon className="size-3" strokeWidth={3} />
        </RadioPrimitive.Indicator>
      </span>
      <span className="text-muted-foreground text-sm transition-colors group-data-checked:font-medium group-data-checked:text-foreground">
        {label}
      </span>
    </RadioPrimitive.Root>
  );
}

function Section({
  title,
  description,
  aside,
  children,
}: {
  title: string;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-medium text-sm">{title}</h2>
          {description && (
            <p className="text-pretty text-muted-foreground text-sm">
              {description}
            </p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const { fontSize, setFontSize } = useDisplayPreferences();
  return (
    <div className="max-w-2xl">
      <Section title="Theme">
        <RadioGroupPrimitive
          aria-label="Theme"
          value={theme ?? "system"}
          onValueChange={(value) => {
            if (themeOptions.some((option) => option.value === value))
              setTheme(String(value));
          }}
        >
          <div className="mt-4 grid grid-cols-3 gap-3 sm:gap-4">
            {themeOptions.map((option) => (
              <ThemeCard
                key={option.value}
                label={option.label}
                value={option.value}
              />
            ))}
          </div>
        </RadioGroupPrimitive>
      </Section>
      <Section
        title="Text size"
        aside={
          <output className="text-sm text-muted-foreground tabular-nums">
            {fontSize} px
          </output>
        }
      >
        <div className="mt-3 flex items-center gap-4 rounded-xl border bg-card px-4 py-3.5">
          <span aria-hidden className="text-xs">
            A
          </span>
          <Slider
            getAriaLabel={() => "Workspace text size"}
            min={fontSizes[0]}
            max={fontSizes[fontSizes.length - 1]}
            step={1}
            value={fontSize}
            onValueChange={(value) =>
              setFontSize(Array.isArray(value) ? value[0] : value)
            }
          />
          <span aria-hidden className="text-lg">
            A
          </span>
        </div>
      </Section>
    </div>
  );
}
