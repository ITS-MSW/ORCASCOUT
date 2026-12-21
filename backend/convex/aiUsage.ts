import { v } from "convex/values";
import { query, internalMutation, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

/**
 * Record AI usage for tracking and quotas
 */
export const recordUsage = internalMutation({
  args: {
    userId: v.id("users"),
    type: v.string(),
    jobId: v.id("jobs"),
    tokensUsed: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("ai_requests", {
      userId: args.userId,
      type: args.type,
      model: "gemini-2.0-flash-exp",
      tokensUsed: args.tokensUsed,
      timestamp: Date.now(),
    });
  },
});

/**
 * Get AI usage count for the current month
 */
export const getMonthlyUsage = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { count: 0, limit: 20 };

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) return { count: 0, limit: 20 };

    // Get start of current month
    const now = new Date();
    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    ).getTime();

    const requests = await ctx.db
      .query("ai_requests")
      .withIndex("by_user_timestamp", (q) =>
        q.eq("userId", user._id).gte("timestamp", startOfMonth)
      )
      .collect();

    const limit = user.settings?.aiDailyQuota || 20;

    return {
      count: requests.length,
      limit,
      remaining: Math.max(0, limit - requests.length),
    };
  },
});

/**
 * Check if user has remaining AI quota
 */
export const hasRemainingQuota = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return false;

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) return false;

    // Get start of current month
    const now = new Date();
    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    ).getTime();

    const requests = await ctx.db
      .query("ai_requests")
      .withIndex("by_user_timestamp", (q) =>
        q.eq("userId", user._id).gte("timestamp", startOfMonth)
      )
      .collect();

    const limit = user.settings?.aiDailyQuota || 20;

    return requests.length < limit;
  },
});


// Reserve before calling the provider. Concurrent actions contend on the indexed
// range inside this mutation, so retries recheck the remaining allowance.
async function reserveJobImportFor(ctx: MutationCtx, user: Doc<"users"> | null) {
  if (!user) return false;
  const limit = Math.max(0, Math.min(20, Math.floor(user.settings?.aiDailyQuota ?? 20)));
  if (!limit) return false;
  const now = new Date();
  const month = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const used = await ctx.db.query("ai_requests").withIndex("by_user_timestamp", q =>
    q.eq("userId", user._id).gte("timestamp", month)).take(limit);
  if (used.length >= limit) return false;
  await ctx.db.insert("ai_requests", {
    userId: user._id, type: "job-import-attempt", model: "gemini-3.5-flash-lite",
    tokensUsed: 0, timestamp: now.getTime(),
  });
  return true;
}

export const reserveJobImport = internalMutation({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return false;
    const user = await ctx.db.query("users").withIndex("by_token", q =>
      q.eq("tokenIdentifier", identity.tokenIdentifier)).unique();
    return await reserveJobImportFor(ctx, user);
  },
});

/** The same allowance for an import that an API key started on the user's behalf. */
export const reserveJobImportForUser = internalMutation({
  args: { userId: v.id("users") },
  returns: v.boolean(),
  handler: async (ctx, { userId }) => await reserveJobImportFor(ctx, await ctx.db.get("users", userId)),
});
