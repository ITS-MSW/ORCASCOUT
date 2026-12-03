import { readdir, readFile } from "node:fs/promises";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

const source = new URL("../frontend/web/src/", import.meta.url);
const tokenSheet = new URL("styles/global.css", source);
const rawColor = /(?:^|[\s:,(="'\x60_[\]-])(?:#[\da-f]{3,4}\b|#[\da-f]{6}(?:[\da-f]{2})?\b|(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\()/i;
const paletteUtility = /\b(?:bg|text|border|ring|outline|fill|stroke|shadow|from|via|to|divide|decoration|accent|caret|placeholder)-(?:black|white|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/;

async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = new URL(encodeURIComponent(entry.name), directory);
    if (entry.isDirectory()) {
      await scan(new URL(path.href + "/"));
      continue;
    }
    if (!entry.isFile() || path.href === tokenSheet.href) continue;

    const name = relative(process.cwd(), fileURLToPath(path));
    if (entry.name.endsWith(".css")) {
      console.error(`${name}: Keep local styles in frontend/web/src/styles/global.css.`);
      process.exitCode = 1;
      continue;
    }
    if (!/\.[jt]sx?$/.test(entry.name) || entry.name.endsWith(".gen.ts")) continue;

    const text = await readFile(path, "utf8");
    const lines = text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " ")).split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (line.trimStart().startsWith("//")) continue;
      if (rawColor.test(line) || paletteUtility.test(line)) {
        console.error(`${name}:${index + 1}: Use a semantic color token from global.css.`);
        process.exitCode = 1;
      }
    }
  }
}

await scan(source);
