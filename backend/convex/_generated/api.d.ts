/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agentApi from "../agentApi.js";
import type * as agentResumes from "../agentResumes.js";
import type * as agentTemplates from "../agentTemplates.js";
import type * as ai from "../ai.js";
import type * as aiUsage from "../aiUsage.js";
import type * as apiKeys from "../apiKeys.js";
import type * as companies from "../companies.js";
import type * as contacts from "../contacts.js";
import type * as cvs from "../cvs.js";
import type * as http from "../http.js";
import type * as jobImport from "../jobImport.js";
import type * as jobs from "../jobs.js";
import type * as templates from "../templates.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agentApi: typeof agentApi;
  agentResumes: typeof agentResumes;
  agentTemplates: typeof agentTemplates;
  ai: typeof ai;
  aiUsage: typeof aiUsage;
  apiKeys: typeof apiKeys;
  companies: typeof companies;
  contacts: typeof contacts;
  cvs: typeof cvs;
  http: typeof http;
  jobImport: typeof jobImport;
  jobs: typeof jobs;
  templates: typeof templates;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
