import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { cvExtension, cvFormatHint, cvMaxBytes } from "../cv-formats";

function fileVersions(ctx: Pick<QueryCtx, "db">, storageId: Id<"_storage">) {
  return ctx.db.query("cv_versions").withIndex("by_fileRef_userId",
    (q) => q.eq("fileRef", storageId));
}

/**
 * Generate an upload URL for CV file upload
 */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }
    return await ctx.storage.generateUploadUrl();
  },
});

/**
 * Save CV metadata after successful file upload
 */
export const saveCV = mutation({
  args: {
    storageId: v.id("_storage"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    // Get user from database
    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) {
      throw new Error("User not found");
    }

    const versions = fileVersions(ctx, args.storageId);
    const first = await versions.first();
    if (first) {
      const last = await fileVersions(ctx, args.storageId).order("desc").first();
      if (first.userId !== user._id || last?.userId !== user._id) {
        throw new Error("File unavailable");
      }
      return first._id;
    }
    const file = await ctx.db.system.get("_storage", args.storageId);
    if (!file || file.size === 0 || file.size > cvMaxBytes || !cvExtension(file.contentType ?? "")) {
      throw new Error(cvFormatHint);
    }
    if (!args.name.trim()) throw new Error("Enter a version name.");
    const cvId = await ctx.db.insert("cv_versions", {
      userId: user._id,
      name: args.name.trim(),
      fileRef: args.storageId,
      createdAt: Date.now(),
    });

    return cvId;
  },
});

/**
 * Get all CVs for the current user
 */
export const getCVs = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) {
      return [];
    }

    const cvs = await ctx.db
      .query("cv_versions")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();

    return cvs;
  },
});

/**
 * Get a single CV by ID
 */
export const getCV = query({
  args: { cvId: v.id("cv_versions") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return null;
    }

    const cv = await ctx.db.get(args.cvId);
    if (!cv) {
      return null;
    }

    // Verify ownership
    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || cv.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    return cv;
  },
});

/**
 * Update CV name
 */
export const updateCVName = mutation({
  args: {
    cvId: v.id("cv_versions"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    const cv = await ctx.db.get(args.cvId);
    if (!cv) {
      throw new Error("CV not found");
    }

    // Verify ownership
    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || cv.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    if (!args.name.trim()) throw new Error("Enter a version name.");
    await ctx.db.patch(args.cvId, { name: args.name.trim() });
  },
});

/**
 * Delete CV and its file from storage
 */
export const deleteCV = mutation({
  args: { cvId: v.id("cv_versions") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    const cv = await ctx.db.get(args.cvId);
    if (!cv) {
      throw new Error("CV not found");
    }

    // Verify ownership
    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user || cv.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    // Delete file from storage if it exists
    const storageId = cv.fileRef && ctx.db.system.normalizeId("_storage", cv.fileRef);
    if (storageId) {
      const versions = await fileVersions(ctx, storageId).take(2);
      if (versions.length === 1 && await ctx.db.system.get("_storage", storageId)) {
        await ctx.storage.delete(storageId);
      }
    }

    // Jobs that name this resume as the one sent keep their records and lose the link.
    for await (const job of ctx.db.query("jobs").withIndex("by_user", (q) => q.eq("userId", user._id))) {
      if (job.cvVersionId === args.cvId) await ctx.db.patch(job._id, { cvVersionId: undefined });
    }

    // Delete CV record
    await ctx.db.delete(args.cvId);
  },
});

/**
 * Get download URL for a CV file
 */
export const getCVUrl = query({
  args: { storageId: v.optional(v.id("_storage")), cvId: v.optional(v.id("cv_versions")) },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || Boolean(args.cvId) === Boolean(args.storageId)) return null;
    const user = await ctx.db.query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier)).unique();
    if (!user) return null;
    let storageId = args.storageId;
    if (args.cvId) {
      const cv = await ctx.db.get(args.cvId);
      if (cv?.userId !== user._id || !cv.fileRef) return null;
      storageId = ctx.db.system.normalizeId("_storage", cv.fileRef) ?? undefined;
    }
    if (!storageId) return null;
    // The first and last entries bracket every owner of this file in the compound index.
    const first = await fileVersions(ctx, storageId).first();
    if (first?.userId !== user._id) return null;
    const last = await fileVersions(ctx, storageId).order("desc").first();
    return last?.userId === user._id ? await ctx.storage.getUrl(storageId) : null;
  },
});
