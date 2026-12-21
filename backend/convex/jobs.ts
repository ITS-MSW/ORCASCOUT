import type { DatabaseReader, MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { normalizeCompanyWebsite } from "../company-website";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * List all jobs for the current user
 */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) return [];

    return await ctx.db
      .query("jobs")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();
  },
});

/**
 * Get job statistics for dashboard
 */
export const getStats = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return {
        total: 0,
        saved: 0,
        applied: 0,
        interview: 0,
        offer: 0,
        rejected: 0,
      };
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) {
      return {
        total: 0,
        saved: 0,
        applied: 0,
        interview: 0,
        offer: 0,
        rejected: 0,
      };
    }

    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();

    const stats = {
      total: jobs.length,
      saved: jobs.filter((j) => j.status === "saved").length,
      applied: jobs.filter((j) => j.status === "applied").length,
      interview: jobs.filter((j) => j.status === "interview").length,
      offer: jobs.filter((j) => j.status === "offer").length,
      rejected: jobs.filter(
        (j) => j.status === "rejected" || j.status === "ghosted"
      ).length,
    };

    return stats;
  },
});

/**
 * Get recent jobs for dashboard (last 5 updated)
 */
export const getRecent = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) return [];

    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(5);

    return jobs;
  },
});

/**
 * Get a single job by ID
 */
export const get = query({
  args: { id: v.id("jobs") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const job = await ctx.db.get(args.id);
    if (!job) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || job.userId !== user._id) {
      return null;
    }

    return job;
  },
});

/**
 * Create a new job
 */
export const create = mutation({
  args: {
    title: v.string(),
    companyName: v.string(),
    companyWebsite: v.optional(v.string()),
    url: v.optional(v.string()),
    location: v.optional(v.string()),
    salary: v.optional(v.string()),
    remoteType: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    notes: v.optional(v.string()),
    cvVersionId: v.optional(v.id("cv_versions")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) throw new Error("User not found");
    if (args.cvVersionId && !(await ownsResume(ctx.db, user._id, args.cvVersionId))) {
      throw new Error("Resume unavailable");
    }

    return await insertJob(ctx, user._id, args);
  },
});

export interface NewJobFields {
  title: string;
  companyName: string;
  companyWebsite?: string;
  url?: string;
  location?: string;
  salary?: string;
  remoteType?: string;
  tags?: string[];
  notes?: string;
  status?: string;
  /** The resume sent for this job. Check that the user owns it before inserting. */
  cvVersionId?: Id<"cv_versions">;
}

/** Whether a resume belongs to this user, so a job can name it as the one sent. */
export async function ownsResume(db: DatabaseReader, userId: Id<"users">, cvVersionId: Id<"cv_versions">) {
  const cv = await db.get("cv_versions", cvVersionId);
  return cv?.userId === userId;
}

/** Insert a job for an already authorized user. New jobs start in Saved unless a stage is given. */
export async function insertJob(ctx: MutationCtx, userId: Id<"users">, fields: NewJobFields) {
  const now = Date.now();
  return await ctx.db.insert("jobs", {
    userId,
    title: fields.title,
    companyName: fields.companyName,
    companyWebsite: normalizeCompanyWebsite(fields.companyWebsite),
    url: fields.url,
    location: fields.location,
    salary: fields.salary,
    remoteType: fields.remoteType,
    tags: fields.tags || [],
    notes: fields.notes,
    status: fields.status ?? "saved",
    cvVersionId: fields.cvVersionId,
    createdAt: now,
    updatedAt: now,
  });
}

/**
 * Update job status (for drag & drop)
 */
export const updateStatus = mutation({
  args: {
    id: v.id("jobs"),
    status: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");

    const job = await ctx.db.get(args.id);
    if (!job) throw new Error("Job not found");

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || job.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    await ctx.db.patch(args.id, {
      status: args.status,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Update job details
 */
export const update = mutation({
  args: {
    id: v.id("jobs"),
    title: v.optional(v.string()),
    companyName: v.optional(v.string()),
    companyWebsite: v.optional(v.string()),
    url: v.optional(v.string()),
    location: v.optional(v.string()),
    salary: v.optional(v.string()),
    remoteType: v.optional(v.string()),
    notes: v.optional(v.string()),
    // The resume sent for this job; null takes it off. Left out, it stays as it is.
    cvVersionId: v.optional(v.union(v.id("cv_versions"), v.null())),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");

    const job = await ctx.db.get(args.id);
    if (!job) throw new Error("Job not found");

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || job.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    const { id, cvVersionId, ...updates } = args;
    if (updates.companyWebsite !== undefined) {
      updates.companyWebsite = normalizeCompanyWebsite(updates.companyWebsite);
    }
    if (cvVersionId && !(await ownsResume(ctx.db, user._id, cvVersionId))) {
      throw new Error("Resume unavailable");
    }
    await ctx.db.patch(id, {
      ...updates,
      ...(cvVersionId !== undefined ? { cvVersionId: cvVersionId ?? undefined } : {}),
      updatedAt: Date.now(),
    });
  },
});

/**
 * Update fit score for a job (called by AI action)
 */
export const updateFitScore = mutation({
  args: {
    jobId: v.id("jobs"),
    fitScore: v.number(),
    fitRationale: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");

    const job = await ctx.db.get(args.jobId);
    if (!job) throw new Error("Job not found");

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || job.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    await ctx.db.patch(args.jobId, {
      fitScore: args.fitScore,
      fitRationale: args.fitRationale,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Delete a job
 */
export const remove = mutation({
  args: {
    id: v.id("jobs"),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");

    const job = await ctx.db.get(args.id);
    if (!job) throw new Error("Job not found");

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || job.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    await ctx.db.delete(args.id);
  },
});

async function ownedJob(ctx: MutationCtx, jobId: Id<"jobs">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthorized");
  const user = await ctx.db.query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  const job = await ctx.db.get("jobs", jobId);
  if (!user || !job || job.userId !== user._id) throw new Error("Application unavailable");
  return job;
}

/**
 * Link a contact to a job
 */
export const linkContact = mutation({
  args: {
    jobId: v.id("jobs"),
    contactId: v.id("contacts"),
  },
  handler: async (ctx, args) => {
    const job = await ownedJob(ctx, args.jobId);
    const target = await ctx.db.get("contacts", args.contactId);
    if (!target || target.userId !== job.userId) throw new Error("Directory entry unavailable");

    await ctx.db.patch("jobs", args.jobId, {
      emailDbCompanyId: undefined,
      contactId: args.contactId,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Unlink a contact from a job
 */
export const unlinkContact = mutation({
  args: {
    jobId: v.id("jobs"),
  },
  handler: async (ctx, args) => {
    await ownedJob(ctx, args.jobId);

    await ctx.db.patch(args.jobId, {
      contactId: undefined,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Link a company to a job
 */
export const linkCompany = mutation({
  args: {
    jobId: v.id("jobs"),
    companyId: v.id("companies"),
  },
  handler: async (ctx, args) => {
    const job = await ownedJob(ctx, args.jobId);
    const target = await ctx.db.get("companies", args.companyId);
    if (!target || target.userId !== job.userId) throw new Error("Directory entry unavailable");

    await ctx.db.patch("jobs", args.jobId, {
      contactId: undefined,
      emailDbCompanyId: args.companyId,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Unlink a company from a job
 */
export const unlinkCompany = mutation({
  args: {
    jobId: v.id("jobs"),
  },
  handler: async (ctx, args) => {
    await ownedJob(ctx, args.jobId);

    await ctx.db.patch(args.jobId, {
      emailDbCompanyId: undefined,
      updatedAt: Date.now(),
    });
  },
});

export const unlinkDirectoryEntry = mutation({
  args: { jobId: v.id("jobs") },
  returns: v.null(),
  handler: async (ctx, { jobId }) => {
    await ownedJob(ctx, jobId);
    await ctx.db.patch("jobs", jobId, { contactId: undefined, emailDbCompanyId: undefined, updatedAt: Date.now() });
    return null;
  },
});
