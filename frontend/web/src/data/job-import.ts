import { api } from "@orcascout/backend/api";
import { postingSource } from "@orcascout/backend/job-import-source";
import {
  parsePostingText,
  type ImportedJob,
} from "@orcascout/backend/job-import-text";
import { beforeBrowserRead, mirageEnabled } from "../lib/browser-workspace";
import type { BoardStore } from "./jobs";

export type JobPreview = ImportedJob & {
  enrichment: "unused" | "used" | "quota" | "unavailable";
};

export async function previewJob(
  store: BoardStore,
  input: { url?: string; text?: string },
): Promise<JobPreview> {
  if (store.client)
    return (await store.client()).action(api.jobImport.preview, input);
  if (store.scope !== "local") throw new Error("Sign in to import a job.");
  if (input.text)
    return { ...parsePostingText(input.text, input.url ? postingSource(input.url)?.listing : undefined), enrichment: "unused" };
  if (import.meta.env.DEV && mirageEnabled) {
    await beforeBrowserRead();
    const source = postingSource(input.url ?? "");
    if (
      source?.listing ===
      "https://job-boards.greenhouse.io/figma/jobs/5426468004"
    ) {
      return {
        ...parsePostingText(
          "Figma is hiring an enterprise account executive.",
          source.listing,
        ),
        title: "Account Executive, Enterprise",
        companyName: "Figma",
        location: "San Francisco, CA • New York, NY • United States",
        salary: "Annual Base Salary Range: USD 165,000–190,000",
        enrichment: "unused",
      };
    }
  }
  throw new Error(
    "Could not read this listing. Paste its job description instead.",
  );
}
