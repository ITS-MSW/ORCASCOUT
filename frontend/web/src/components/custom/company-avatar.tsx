import { useState } from "react";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import { cn } from "@/lib/utils";

const monogramTones = [
  "bg-info/10 text-info-foreground",
  "bg-accent text-accent-foreground",
  "bg-success/10 text-success-foreground",
  "bg-secondary text-secondary-foreground",
];

function hashIndex(s: string, n: number) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % n;
}

function initials(name: string) {
  return (name.match(/[\p{L}\p{N}]+/gu) ?? [])
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase();
}

function LogoImage({ domain }: { domain: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      src={`https://logos.hunter.io/${domain}`}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => setLoaded(false)}
      className={cn(
        "absolute inset-0 size-full bg-card object-contain",
        !loaded && "opacity-0",
      )}
    />
  );
}

export function CompanyAvatar({
  name,
  website,
  className,
}: {
  name: string;
  website?: string;
  className: string;
}) {
  const domain = parseCompanyWebsite(website)?.hostname.replace(/^www\./, "");
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden font-semibold tracking-tight",
        monogramTones[hashIndex(name, monogramTones.length)],
        className,
      )}
    >
      {initials(name)}
      {domain && <LogoImage key={domain} domain={domain} />}
    </span>
  );
}
