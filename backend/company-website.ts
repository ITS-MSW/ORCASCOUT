/** Accept a company domain or HTTP(S) website entered in the address book. */
export function parseCompanyWebsite(input?: string): URL | undefined {
  const value = input?.trim();
  if (!value || /[\s\\]/.test(value) || value.startsWith("/")) return;
  try {
    const url = new URL(
      /^[a-z][\w+.-]*:/i.test(value) ? value : "https://" + value,
    );
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return;
    if (
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/i.test(
        url.hostname,
      )
    )
      return;
    return url;
  } catch {
    return;
  }
}

export function normalizeCompanyWebsite(input?: string): string | undefined {
  if (!input?.trim()) return;
  const url = parseCompanyWebsite(input);
  if (!url)
    throw new Error("Enter a company domain or an HTTP or HTTPS website.");
  return url.href;
}
