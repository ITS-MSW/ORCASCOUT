import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";

const web = new URL("../frontend/web/", import.meta.url);
const tokenSheet = new URL("src/styles/global.css", web);
const ignoredDirs = new Set(["node_modules", "dist", "build", ".tanstack", ".output", "coverage"]);
const colorProperty = /^(?:color|background|background-color|(?:border(?:-[\w]+)?|outline|text-decoration|accent|caret)-color|fill|stroke)$/i;
const cssKeyword = /^(?:transparent|currentcolor|inherit|initial|unset|revert(?:-layer)?|none|auto)$/i;
const rawColor = /(?:^|[\s:,(="'\x60_[\]-])(?:#[\da-f]{3,4}\b|#[\da-f]{6}(?:[\da-f]{2})?\b|(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\()/i;
const paletteUtility = /\b(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|shadow|from|via|to|divide|decoration|accent|caret|placeholder)-(?:black|white|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/;

function report(path, line, message) {
  console.error(relative(process.cwd(), fileURLToPath(path)) + ":" + line + ": " + message);
  process.exitCode = 1;
}

function isThemeScope(parent) {
  if (parent.type === "atrule") return parent.name === "theme";
  if (parent.type !== "rule") return false;
  return parent.selectors.every((selector) =>
    /^\[data-theme-preview="(?:dark|light)"\]$/.test(selector) ||
    /^(?::root|html)(?:\[[^\]]+\]|\.[\w-]+)*$|^\.dark$|^\[data-theme(?:=[^\]]+)?\]$/.test(selector),
  );
}

const css = postcss.parse(await readFile(tokenSheet, "utf8"), { from: fileURLToPath(tokenSheet) });
const tokens = new Set();
css.walkDecls(/^--/, (decl) => {
  if (isThemeScope(decl.parent)) tokens.add(decl.prop);
});

function isToken(name) {
  return name.startsWith("--color-") || tokens.has(name);
}

css.walkDecls((decl) => {
  if (decl.prop.startsWith("--") && isThemeScope(decl.parent)) return;
  const namedColor = colorProperty.test(decl.prop) && /^[a-z]+$/i.test(decl.value) && !cssKeyword.test(decl.value);
  if (isToken(decl.prop) || namedColor || rawColor.test(decl.value)) {
    report(tokenSheet, decl.source.start.line, "Define palette values in the theme and use tokens in component rules.");
  }
});
css.walkAtRules("apply", (rule) => {
  if (paletteUtility.test(rule.params)) report(tokenSheet, rule.source.start.line, "Use a semantic color utility.");
});

// Coss registry sources with import paths resolved to the project aliases.
const stockPrimitives = {
  "avatar.tsx": "09e7894b1972a96ddbde4854ad210aa92c7e70d2e6282f5723355253de11655b",
  "badge.tsx": "7a7ee3bec46d1cfb3980916175ca663ae0e74adc309866a5dae14d78717511d9",
  "button.tsx": "d1f5d19e0e5b40446291b73cce7844e9523ad8a2b04017f430c15e32d7d683ba",
  "checkbox.tsx": "32a37e2dd7e6e2fdd307cf83c9410492e9c893f4a79b8f53f910d63f7a093d54",
  "dialog.tsx": "d3741c8d8660b3a6619ba30a033d4a43bc59920facd8d4af4a3a08407df983f1",
  "field.tsx": "d0fd4903f5219b629e5a0be63ca0c87f261cea12a8ad8d5260d5c9da37ca0686",
  "input-group.tsx": "db84284f1b8227f89aede27ab3f2a3d760b63711a5389e63d08ce13b22156d7e",
  "input.tsx": "9af36cf96d9e085dd2510cc6b46c2babbe2d0688f9da83cedd0ab8f42cd14222",
  "kbd.tsx": "c5c9efe162d4095da03beb7c4f6d7c4ba1b7462ef36be69a7841c494f250f69d",
  "label.tsx": "2745906b9d11edfafed2695223b61e436d029886eb7ed547d0bcc40da3070c96",
  "popover.tsx": "2cf9c10502c464e957b99b1ca96e3c5f845a4ef12dd5068860933b84c271d991",
  "radio-group.tsx": "a33118b0cfcf4180aca7e5195d7654baa491dea9c99c95b7e8ab7fc50c111b68",
  "scroll-area.tsx": "383e9c73b537bb44e9a90d7b6f2366b7002a0cf1cba319ded8a7f89813cc664a",
  "segmented-control.tsx": "a49f6a0aebeb55f7e4dadb7796626588ab2fbb535f49aecef6c72d4c2ed045ba",
  "select.tsx": "4813f781431445879423d34bfe4f8e88ca8248476ab20a9494f4b5a9436e516a",
  "slider.tsx": "debce47033487a33d7e73b1574816bdea3f15773c1c8d6e013769783f10fdb48",
  "spinner.tsx": "b04f8a7c117104280360491cf91f1a7cdea0f275fbe4382f0e61b68ccfb49435",
  "switch.tsx": "c487a6c84aa81ab63ea3e59f75253dfb923e23131672f1a08672fb9d56f3588e",
  "textarea.tsx": "35909c438247cb3da54bf96324c9ed5d2e225a28af2e73fbba71c869b09f4df4",
  "tooltip.tsx": "a9907430b86087e786b64c4ccae5c5b168b7dfa8ca5b2f1ae34f33ad40f7a023"
};

async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = new URL(encodeURIComponent(entry.name), directory);
    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) await scan(new URL(path.href + "/"));
      continue;
    }
    if (!entry.isFile() || path.href === tokenSheet.href) continue;
    if (/\.css$/i.test(entry.name)) {
      report(path, 1, "Keep local styles in frontend/web/src/styles/global.css.");
      continue;
    }
    if (!/\.(?:[jt]sx?|html)$/i.test(entry.name) || entry.name.endsWith(".gen.ts")) continue;

    const text = await readFile(path, "utf8");
    if (directory.pathname.endsWith("/src/components/ui/") && Object.hasOwn(stockPrimitives, entry.name)) {
      const digest = createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex");
      if (digest !== stockPrimitives[entry.name]) report(path, 1, "Restore the stock Coss component or verify its registry upgrade.");
      continue;
    }
    const code = text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
    for (const [index, line] of code.split(/\r?\n/).entries()) {
      if (line.trimStart().startsWith("//")) continue;
      if (rawColor.test(line) || paletteUtility.test(line)) {
        report(path, index + 1, "Use a semantic color token from global.css.");
      }
      for (const match of line.matchAll(/\b(?:color|background(?:Color)?|borderColor|outlineColor|fill|stroke)["']?\s*:\s*["']([a-z]+)["']/gi)) {
        if (!cssKeyword.test(match[1])) report(path, index + 1, "Use a color token in inline styles.");
      }
    }
    // Catch inline style objects, Tailwind arbitrary properties and DOM style writes.
    for (const match of code.matchAll(/(--[\w-]+)["']?\s*:|\.setProperty\(\s*["'](--[\w-]+)["']/g)) {
      if (isToken(match[1] ?? match[2])) {
        report(path, code.slice(0, match.index).split("\n").length, "Define shared tokens only in global.css.");
      }
    }
  }
}

await scan(web);
