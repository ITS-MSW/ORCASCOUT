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
