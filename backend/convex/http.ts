import { httpRouter } from "convex/server";
import { create, getOne, importFromListing, list, me, options, update } from "./agentApi";

const http = httpRouter();

for (const path of ["/api/v1/me", "/api/v1/jobs", "/api/v1/jobs/import"])
  http.route({ path, method: "OPTIONS", handler: options });
http.route({ pathPrefix: "/api/v1/jobs/", method: "OPTIONS", handler: options });
http.route({ path: "/api/v1/me", method: "GET", handler: me });
http.route({ path: "/api/v1/jobs", method: "GET", handler: list });
http.route({ path: "/api/v1/jobs", method: "POST", handler: create });
http.route({ path: "/api/v1/jobs/import", method: "POST", handler: importFromListing });
// /api/v1/jobs/<id>. Exact paths above take precedence over these prefixes.
http.route({ pathPrefix: "/api/v1/jobs/", method: "GET", handler: getOne });
http.route({ pathPrefix: "/api/v1/jobs/", method: "PATCH", handler: update });

export default http;
