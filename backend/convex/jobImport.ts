"use node";

import { ConvexError, v } from "convex/values";
import { action, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { readPublicJob } from "../job-import/fetch";
import {
  ListingError,
  unavailable,
  type ListingProblem,
} from "../job-import/errors";
import { enrichPublicJob } from "../job-import/gemini";
import { maxCopiedUrlLength, postingSource } from "../job-import/source";
import {
  maxPostingLength,
  parsePostingText,
  type ImportedJob,
} from "../job-import/text";

type Enrichment = "unused" | "used" | "quota" | "unavailable";

/** A ConvexError the web shows as is; agents also get why the import failed. */
class ImportFailure extends ConvexError<string> {
  constructor(
    message: string,
    readonly problem: ListingProblem | "invalid" = "invalid",
  ) {
    super(message);
  }
}

const problems = v.union(
  v.literal("blocked"),
  v.literal("not_found"),
  v.literal("unreadable"),
  v.literal("unsupported"),
  v.literal("rate_limited"),
  v.literal("unavailable"),
  v.literal("invalid"),
);
type Preview = ImportedJob & { enrichment: Enrichment };

const previewResult = v.object({
  title: v.string(),
  companyName: v.string(),
  companyWebsite: v.optional(v.string()),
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
});

/** Read a posting from pasted text or a public listing link. Errors are ConvexErrors with a user-facing message. */
async function importPosting(
  { url, text }: { url?: string; text?: string },
  reserve: () => Promise<boolean>,
): Promise<Preview> {
  if ((text?.length ?? 0) > maxPostingLength)
    throw new ImportFailure("Shorten the posting and try again.");
  if ((url?.length ?? 0) > maxCopiedUrlLength)
    throw new ImportFailure(
      "Use a shorter listing link or paste its job description.",
    );
  if (text?.trim())
    return {
      ...parsePostingText(
        text,
        url ? postingSource(url)?.listing : undefined,
      ),
      enrichment: "unused",
    };
  let job: ImportedJob;
  try {
    job = await readPublicJob(url ?? "");
  } catch (error) {
    throw error instanceof ListingError
      ? new ImportFailure(error.message, error.problem)
      : new ImportFailure(unavailable, "unavailable");
  }
  const enrichment = await enrichPublicJob(job, {
    policy: process.env.JOB_IMPORT_GEMINI_POLICY,
    key: process.env.GEMINI_API_KEY,
    reserve,
  });
  return { ...job, enrichment };
}

export const preview = action({
  args: { url: v.optional(v.string()), text: v.optional(v.string()) },
  returns: previewResult,
  handler: async (ctx, input): Promise<Preview> => {
    if (!(await ctx.auth.getUserIdentity()))
      throw new ConvexError("Sign in to import a job.");
    return importPosting(input, () =>
      ctx.runMutation(internal.aiUsage.reserveJobImport, {}),
    );
  },
});

/** The same import for a request that an API key made on the user's behalf. */
export const importForUser = internalAction({
  args: {
    userId: v.id("users"),
    url: v.optional(v.string()),
    text: v.optional(v.string()),
  },
  returns: v.union(
    v.object({ ok: v.literal(true), job: previewResult }),
    v.object({
      ok: v.literal(false),
      message: v.string(),
      problem: v.optional(problems),
    }),
  ),
  handler: async (ctx, { userId, url, text }) => {
    try {
      const job = await importPosting({ url, text }, () =>
        ctx.runMutation(internal.aiUsage.reserveJobImportForUser, { userId }),
      );
      return { ok: true as const, job };
    } catch (error) {
      if (error instanceof ImportFailure)
        return {
          ok: false as const,
          message: error.data,
          problem: error.problem,
        };
      if (error instanceof ConvexError && typeof error.data === "string")
        return { ok: false as const, message: error.data };
      throw error;
    }
  },
});
