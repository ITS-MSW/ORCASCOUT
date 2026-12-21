import { httpRouter } from "convex/server";
import { create, getOne, importFromListing, list, me, options, update } from "./agentApi";
import * as resumes from "./agentResumes";
import * as templates from "./agentTemplates";

const http = httpRouter();

const exact = ["/api/v1/me", "/api/v1/jobs", "/api/v1/jobs/import", "/api/v1/resumes", "/api/v1/resumes/upload-url", "/api/v1/templates"];
for (const path of exact) http.route({ path, method: "OPTIONS", handler: options });
for (const pathPrefix of ["/api/v1/jobs/", "/api/v1/resumes/", "/api/v1/templates/"])
  http.route({ pathPrefix, method: "OPTIONS", handler: options });

http.route({ path: "/api/v1/me", method: "GET", handler: me });
http.route({ path: "/api/v1/jobs", method: "GET", handler: list });
http.route({ path: "/api/v1/jobs", method: "POST", handler: create });
http.route({ path: "/api/v1/jobs/import", method: "POST", handler: importFromListing });
// /api/v1/jobs/<id>. Exact paths above take precedence over these prefixes.
http.route({ pathPrefix: "/api/v1/jobs/", method: "GET", handler: getOne });
http.route({ pathPrefix: "/api/v1/jobs/", method: "PATCH", handler: update });

http.route({ path: "/api/v1/resumes", method: "GET", handler: resumes.list });
http.route({ path: "/api/v1/resumes", method: "POST", handler: resumes.create });
http.route({ path: "/api/v1/resumes/upload-url", method: "POST", handler: resumes.uploadUrl });
http.route({ pathPrefix: "/api/v1/resumes/", method: "GET", handler: resumes.getOne });
http.route({ pathPrefix: "/api/v1/resumes/", method: "PATCH", handler: resumes.update });

http.route({ path: "/api/v1/templates", method: "GET", handler: templates.list });
http.route({ path: "/api/v1/templates", method: "POST", handler: templates.create });
http.route({ pathPrefix: "/api/v1/templates/", method: "GET", handler: templates.getOne });
http.route({ pathPrefix: "/api/v1/templates/", method: "PATCH", handler: templates.update });

export default http;
