"use node";

import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { readPublicJob, unavailable } from "../job-import/fetch";
import { enrichPublicJob } from "../job-import/gemini";
import { postingSource } from "../job-import/source";
import {
  maxPostingLength,
  parsePostingText,
  type ImportedJob,
} from "../job-import/text";

export const preview = action({
  args: { url: v.optional(v.string()), text: v.optional(v.string()) },
  returns: v.object({
    title: v.string(),
    companyName: v.string(),
    location: v.string(),
    salary: v.string(),
    remoteType: v.string(),
    description: v.string(),
    url: v.string(),
    enrichment: v.union(
      v.literal("unused"),
      v.literal("used"),
      v.literal("quota"),
      v.literal("unavailable"),
    ),
  }),
  handler: async (
    ctx,
    { url, text },
  ): Promise<
    ImportedJob & { enrichment: "unused" | "used" | "quota" | "unavailable" }
  > => {
    if (!(await ctx.auth.getUserIdentity()))
      throw new ConvexError("Sign in to import a job.");
    if ((text?.length ?? 0) > maxPostingLength || (url?.length ?? 0) > 2048)
      throw new ConvexError("Shorten the posting and try again.");
    if (text?.trim())
      return {
        ...parsePostingText(
          text,
          url ? postingSource(url)?.listing : undefined,
        ),
        enrichment: "unused",
      };
    if (!url || !postingSource(url))
      throw new ConvexError(
        "This listing site is unsupported. Paste its job description instead.",
      );
    let job: ImportedJob;
    try {
      job = await readPublicJob(url);
    } catch {
      throw new ConvexError(unavailable);
    }
    const enrichment = await enrichPublicJob(job, {
      policy: process.env.JOB_IMPORT_GEMINI_POLICY,
      key: process.env.GEMINI_API_KEY,
      reserve: () => ctx.runMutation(internal.aiUsage.reserveJobImport, {}),
    });
    return { ...job, enrichment };
  },
});
