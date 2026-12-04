export async function copyEmail(
  email: string,
  anchor: HTMLAnchorElement | null,
) {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(email);
    return;
  }

  // LAN previews served over HTTP can only copy a selection.
  const selection = window.getSelection();
  if (!anchor || !selection) throw new Error("Copy unavailable");
  const range = document.createRange();
  range.selectNodeContents(anchor);
  selection.removeAllRanges();
  selection.addRange(range);
  if (!document.execCommand("copy")) throw new Error("Copy unavailable");
  selection.removeAllRanges();
}
