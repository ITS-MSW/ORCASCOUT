import { ArrowUpRight, Mail } from "@keyline-icons/react/duotone";
import type { Template } from "../../data/templates";
import { coverTints, paletteIndex } from "../../lib/card-palette";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { DialogTrigger } from "../ui/dialog";

// Keep manual placeholders verbatim when displaying and copying a message.
function MessagePreview({ text }: { text: string }) {
  const parts = text.split(/(\{\{[\w .-]+\}\}|\[[\w .-]+\])/gu);
  return parts.map((part, index) =>
    index % 2 ? (
      <mark key={index} className="rounded bg-accent px-0.5 text-accent-foreground">
        {part}
      </mark>
    ) : part,
  );
}

export function TemplateCard({ row, open }: { row: Template; open: () => void }) {
  const triggerId = `open-template-${row.id}`;
  return (
    <li className="grid min-w-0 gap-1.5 rounded-3xl border bg-card p-1.5 text-card-foreground shadow-xs @2xl:grid-cols-[minmax(13rem,0.8fr)_minmax(0,1.6fr)]">
      <div className={cn(
        "relative grid min-w-0 content-start gap-3 rounded-2xl px-4 py-4 @2xl:p-5",
        coverTints[paletteIndex(row.id, coverTints.length)],
      )}>
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-card/75">
            <Mail className="size-5" />
          </span>
          <h2 className="min-w-0 text-lg leading-tight font-semibold tracking-tight @2xl:text-xl">
            <label htmlFor={triggerId} className="line-clamp-3 cursor-pointer wrap-anywhere after:absolute after:inset-0">
              {row.title}
            </label>
          </h2>
        </div>
        {row.tags.length > 0 && (
          <ul aria-label="Template tags" className="flex flex-wrap gap-1.5">
            {row.tags.map((tag, index) => (
              <li key={index} className="max-w-full rounded-full bg-card/75 px-2.5 py-1 text-xs wrap-anywhere">
                {tag}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid min-w-0 content-between gap-3 px-3 py-3 @2xl:px-5">
        <div className="grid min-w-0 gap-1.5">
          {row.subject && (
            <p className="line-clamp-2 text-sm font-semibold wrap-anywhere">
              <span className="me-2 font-normal text-muted-foreground">Subject</span>
              <MessagePreview text={row.subject} />
            </p>
          )}
          <p className="line-clamp-3 max-w-prose text-sm leading-relaxed whitespace-pre-line text-muted-foreground wrap-anywhere">
            <MessagePreview text={row.body} />
          </p>
        </div>
        <div className="justify-self-end">
          <DialogTrigger
            id={triggerId}
            render={<Button size="sm" variant="outline" />}
            aria-label={"Open " + row.title}
            onClick={open}
          >
            Open template <ArrowUpRight aria-hidden />
          </DialogTrigger>
        </div>
      </div>
    </li>
  );
}
