import { httpRouter } from "convex/server";
import { create, importFromListing, list, me, options } from "./agentApi";

const http = httpRouter();

for (const path of ["/api/v1/me", "/api/v1/jobs", "/api/v1/jobs/import"])
  http.route({ path, method: "OPTIONS", handler: options });
http.route({ path: "/api/v1/me", method: "GET", handler: me });
http.route({ path: "/api/v1/jobs", method: "GET", handler: list });
http.route({ path: "/api/v1/jobs", method: "POST", handler: create });
http.route({ path: "/api/v1/jobs/import", method: "POST", handler: importFromListing });

export default http;
