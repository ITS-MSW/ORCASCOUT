import { describe, expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { preview } from "../convex/jobImport";
import { readPublicJob } from "./fetch";
import { publicHop } from "./public-http";
import { postingSource } from "./source";
import { parsePostingText } from "./text";

const origin = "https://ma.indeed.com";
const id = "30e16dbdf2c0b201";
const selected =
  origin + "/cmp/Drm/jobs?jk=" + id + "&start=0&clearPrefilter=1";
const listing = origin + "/viewjob?jk=" + id;
const title = "Développeur Full Stack – Stage PFE (E-commerce B2B / FMCG)";
// Fictional body. The reported listing's header and body name different cities.
const html = `<head><link rel="canonical" href="${listing}"></head><main>
<h1 data-testid="jobsearch-JobInfoHeader-title">${title}</h1>
<a data-testid="inlineHeader-companyName">DRM</a><div data-testid="inlineHeader-companyLocation">Tanger</div>
<div id="jobDescriptionText"><p>Concevoir un catalogue B2B.</p><p>Ville : Casablanca</p><p>100 % télétravail</p></div>
<aside>Autres offres : Commercial à Fès</aside></main>`;
const ld = (item) =>
  '<script type="application/ld+json">' + JSON.stringify(item) + "</script>";
const post = {
  "@type": "JobPosting",
  title: "Engineer",
  url: listing,
  hiringOrganization: { name: "Example studio" },
  description: "Maintain an application.",
};

describe("Indeed job import", () => {
  test("company, search and shared links request only the selected country posting", async () => {
    for (const raw of [
      selected,
      listing + "&from=appshareandroid",
      origin + "/jobs?q=stage&vjk=" + id,
      origin + "/q-stage-emplois.html?vjk=" + id,
      origin + "/?vjk=" + id + "&from=" + "x".repeat(3000),
      origin + "/rc/clk?jk=" + id,
    ]) {
      const calls = [];
      const job = await readPublicJob(raw, async (url, mime) => {
        calls.push(url);
        expect(mime).toBe("text/html");
        return { text: html };
      });
      expect(calls).toEqual([listing]);
      expect(job).toMatchObject({
        url: listing,
        title,
        companyName: "DRM",
        location: "Tanger",
        remoteType: "Remote",
        salary: "",
      });
      expect(job.description).toContain("Casablanca");
      expect(job.description).not.toContain("Autres offres");
    }
  });

  test("unselected, conflicting and malformed keys make no request", async () => {
    for (const path of [
      "/cmp/Drm/jobs",
      "/jobs?q=stage",
      "/viewjob?jk=123",
      "/jobs?jk=" + id + "&vjk=1111111111111111",
      "/job/developer-1111111111111111?jk=" + id,
      "/viewjob?jk=" + id + "&jk=",
    ]) {
      let calls = 0;
      await expect(
        readPublicJob(origin + path, async () => {
          calls++;
          return { text: html };
        }),
      ).rejects.toThrow("Open one Indeed job");
      expect(calls).toBe(0);
    }
    expect(
      postingSource("https://indeed.com.jobs.example.org/viewjob?jk=" + id)
        ?.kind,
    ).toBe("page");
    expect(postingSource("http://ma.indeed.com/viewjob?jk=" + id)).toBeNull();
  });

  test("follows a direct same-key redirect and rejects replacement jobs, search pages and other hosts", async () => {
    const calls = [];
    const slug = "https://www.indeed.com/job/engineer-" + id;
    const job = await readPublicJob(selected, async (url) => {
      calls.push(url);
      return calls.length === 1
        ? { redirect: slug + "?from=email" }
        : { text: ld(post) };
    });
    expect(calls).toEqual([listing, slug]);
    expect(job).toMatchObject({
      url: listing,
      title: "Engineer",
      companyName: "Example studio",
      description: "Maintain an application.",
    });
    for (const redirect of [
      "/viewjob?jk=1111111111111111",
      "/jobs?vjk=" + id,
      "/account/login",
      "https://jobs.example.com/1",
    ]) {
      let count = 0;
      await expect(
        readPublicJob(selected, async () => {
          count++;
          return { redirect };
        }),
      ).rejects.toThrow();
      expect(count).toBe(1);
    }
  });

  test("rejects inconsistent identity, expiration, and collections", async () => {
    for (const text of [
      html.replace(listing, listing.replace(id, "1111111111111111")),
      ld({ ...post, url: "/jobs?vjk=" + id }),
      ld({ ...post, validThrough: "2000-12-31" }),
      ld([post, post]),
      "<main><h1>Job search</h1><p>Job description</p></main>",
    ]) {
      await expect(
        readPublicJob(selected, async () => ({ text })),
      ).rejects.toThrow();
    }
  });

  test("explains an explicit denial or verification page and never retries; a missing listing is distinct", async () => {
    for (const [status, headers, message] of [
      [401, {}, "did not allow"],
      [403, {}, "did not allow"],
      [200, { "cf-mitigated": "challenge" }, "did not allow"],
      [429, {}, "limiting requests"],
      [404, {}, "no longer available"],
      [410, {}, "no longer available"],
    ]) {
      let attempts = 0;
      const fake = (_url, _options, respond) => {
        attempts++;
        respond({ headers, statusCode: status, destroy() {} });
        return new EventEmitter();
      };
      await expect(
        readPublicJob(selected, (...args) => publicHop(...args, fake)),
      ).rejects.toThrow(message);
      expect(attempts).toBe(1);
    }
    await expect(
      readPublicJob(selected, async () => ({
        text:
          "<title>Additional Verification Required - Indeed.com</title>" +
          ld(post),
      })),
    ).rejects.toThrow("paste");
  });

  test("French clipboard header wins over city in prose; labeled French text works without a header", async () => {
    const text = [
      title,
      "DRM",
      "Tanger",
      "Détails de l'emploi",
      "Type de poste",
      "Stage",
      "Lieu",
      "Tanger",
      "Description du poste",
      "Ville : Casablanca",
      "Ce stage se déroule à 100 % en télétravail.",
    ].join("\n");
    const ctx = {
      auth: { getUserIdentity: async () => ({ tokenIdentifier: "fixture" }) },
    };
    expect(await preview._handler(ctx, { text, url: selected })).toMatchObject({
      title,
      companyName: "DRM",
      location: "Tanger",
      remoteType: "Remote",
      description: text,
      url: listing,
      enrichment: "unused",
    });
    expect(
      parsePostingText(
        "Intitulé du poste : Designer\nSociété : Agence Exemple\nLieu : Fès\nRémunération : 8 000 MAD\nLieu du poste : En présentiel",
      ),
    ).toMatchObject({
      title: "Designer",
      companyName: "Agence Exemple",
      location: "Fès",
      salary: "8 000 MAD",
      remoteType: "On-site",
    });
  });

  test("English clipboard ignores the rating and apply controls; prose-only input keeps unknowns blank", () => {
    const text = [
      "Warehouse assistant - job post",
      "Example Studio",
      "·",
      "3.7",
      "Austin, TX",
      "$20 an hour",
      "Apply on company site",
      "Job details",
      "Job type",
      "Part-time",
      "Full job description",
      "Work with the warehouse team.",
    ].join("\n");
    expect(parsePostingText(text)).toMatchObject({
      title: "Warehouse assistant",
      companyName: "Example Studio",
      location: "Austin, TX",
      salary: "$20 an hour",
      description: text,
    });
    expect(
      parsePostingText(
        "Description du poste\nAccompagner notre équipe à Casablanca.",
      ),
    ).toMatchObject({ title: "", companyName: "", location: "" });
  });
});
