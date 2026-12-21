import { ConvexError, v } from "convex/values";
import { action, internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { generateApiKey, hashApiKey, keyStart, scopes as allScopes } from "../agent-api/keys";

export const maxKeys = 20;
export const requestsPerMinute = 120;
const maxNameLength = 60;

const scope = v.union(...allScopes.map((name) => v.literal(name)));

function uniqueScopes(values: string[]) {
  const unique = [...new Set(values)];
  if (!unique.length) throw new ConvexError("Give the key at least one permission.");
  return unique;
}

async function viewer(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

/** The signed-in user's keys, newest first. Hashes never leave the backend. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      id: v.id("api_keys"),
      name: v.string(),
      start: v.string(),
      scopes: v.array(v.string()),
      createdAt: v.number(),
      lastUsedAt: v.optional(v.number()),
    }),
  ),
  handler: async (ctx) => {
    const user = await viewer(ctx);
    if (!user) return [];
    const keys = await ctx.db
      .query("api_keys")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(maxKeys);
    return keys.map(({ _id, name, start, scopes, createdAt, lastUsedAt }) => ({
      id: _id, name, start, scopes, createdAt, lastUsedAt,
    }));
  },
});

/**
 * Create a key and return it once. Runs as an action so the secret comes from
 * a non-deterministic, cryptographically secure source.
 */
export const create = action({
  args: { name: v.string(), scopes: v.array(scope) },
  returns: v.object({ id: v.id("api_keys"), key: v.string() }),
  handler: async (ctx, args): Promise<{ id: Id<"api_keys">; key: string }> => {
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError("Sign in to create an API key.");
    const key = generateApiKey();
    const id = await ctx.runMutation(internal.apiKeys.store, {
      name: args.name,
      scopes: args.scopes,
      hash: await hashApiKey(key),
      start: keyStart(key),
    });
    return { id, key };
  },
});

export const store = internalMutation({
  args: { name: v.string(), scopes: v.array(scope), hash: v.string(), start: v.string() },
  returns: v.id("api_keys"),
  handler: async (ctx, args) => {
    const user = await viewer(ctx);
    if (!user) throw new ConvexError("Sign in to create an API key.");
    const name = args.name.trim();
    if (!name) throw new ConvexError("Name the key.");
    if (name.length > maxNameLength) throw new ConvexError(`Use a name of at most ${maxNameLength} characters.`);
    const scopes = uniqueScopes(args.scopes);
    const existing = await ctx.db
      .query("api_keys")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(maxKeys);
    if (existing.length >= maxKeys) throw new ConvexError(`Revoke a key first. You can keep up to ${maxKeys}.`);
    return await ctx.db.insert("api_keys", {
      userId: user._id,
      name,
      hash: args.hash,
      start: args.start,
      scopes,
      createdAt: Date.now(),
    });
  },
});

/** Change what a key may do. Agents keep the same key, and the change applies to their next request. */
export const setScopes = mutation({
  args: { id: v.id("api_keys"), scopes: v.array(scope) },
  returns: v.null(),
  handler: async (ctx, { id, scopes }) => {
    const user = await viewer(ctx);
    const key = await ctx.db.get("api_keys", id);
    if (!user || !key || key.userId !== user._id) throw new ConvexError("This key no longer exists.");
    await ctx.db.patch("api_keys", id, { scopes: uniqueScopes(scopes) });
    return null;
  },
});

/** Revoking deletes the key, so requests that use it fail at once. */
export const revoke = mutation({
  args: { id: v.id("api_keys") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const user = await viewer(ctx);
    const key = await ctx.db.get("api_keys", id);
    if (!user || !key || key.userId !== user._id) throw new ConvexError("This key no longer exists.");
    await ctx.db.delete("api_keys", id);
    return null;
  },
});

const denied = v.object({
  ok: v.literal(false),
  status: v.union(v.literal(401), v.literal(403), v.literal(429)),
  message: v.string(),
  retryAfter: v.optional(v.number()),
});

/** Resolve a hashed key to its owner, check its scope and count the request. */
export const authenticate = internalMutation({
  args: { hash: v.string(), scope: v.optional(scope) },
  returns: v.union(
    v.object({
      ok: v.literal(true),
      userId: v.id("users"),
      keyId: v.id("api_keys"),
      name: v.string(),
      scopes: v.array(v.string()),
    }),
    denied,
  ),
  handler: async (ctx, args) => {
    const key = await ctx.db.query("api_keys").withIndex("by_hash", (q) => q.eq("hash", args.hash)).unique();
    const user = key && (await ctx.db.get("users", key.userId));
    if (!key || !user)
      return { ok: false as const, status: 401 as const, message: "This API key is not valid. Create a new one in Mitos under Settings, API keys." };
    if (args.scope && !key.scopes.includes(args.scope))
      return { ok: false as const, status: 403 as const, message: `This key doesn't have the ${args.scope} permission. Turn it on for this key in Mitos under Settings, API keys.` };
    const now = Date.now();
    const windowStart = now - (now % 60_000);
    const windowCount = key.windowStart === windowStart ? (key.windowCount ?? 0) + 1 : 1;
    if (windowCount > requestsPerMinute)
      return {
        ok: false as const,
        status: 429 as const,
        message: `Slow down. A key can make ${requestsPerMinute} requests a minute.`,
        retryAfter: Math.max(1, Math.ceil((windowStart + 60_000 - now) / 1000)),
      };
    await ctx.db.patch("api_keys", key._id, { lastUsedAt: now, windowStart, windowCount });
    return { ok: true as const, userId: key.userId, keyId: key._id, name: key.name, scopes: key.scopes };
  },
});
