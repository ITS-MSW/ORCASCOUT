import { describe, expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { preview } from "../convex/jobImport";
import { readPublicJob } from "./fetch";
import { publicHop } from "./public-http";
import { maxCopiedUrlLength, postingSource } from "./source";

const id = "4469123456";
const selected =
  "https://www.linkedin.com/jobs/search-results/?currentJobId=" + id;
const listing = "https://www.linkedin.com/jobs/view/" + id + "/";
const localized = "https://ma.linkedin.com/jobs/view/designer-at-studio-" + id;
const markup = `<head><link rel="canonical" href="${localized}"></head>
<main><section class="top-card-layout"><h1 class="top-card-layout__title">Product designer</h1>
<a class="topcard__org-name-link">North Studio</a><span class="topcard__flavor--bullet">Casablanca</span></section>
<section class="description" data-semaphore-content-urn="urn:li:jobPosting:${id}">
<div class="description__text"><div class="show-more-less-html__markup"><p>Design &amp; research.</p><p>Work arrangement: Hybrid</p></div><button>Show more</button></div></section>
<aside data-semaphore-content-urn="urn:li:jobPosting:99"><div class="show-more-less-html__markup">Other role</div></aside>
<form>Sign in</form></main>`;
const signedIn = {
  auth: { getUserIdentity: async () => ({ tokenIdentifier: "test" }) },
};
const post = {
  "@type": "JobPosting",
  title: "Designer",
  hiringOrganization: { name: "Studio" },
  description: "Design the product.",
  url: localized,
};
const ld = (data) =>
  '<script type="application/ld+json">' + JSON.stringify(data) + "</script>";

describe("public LinkedIn job import", () => {
  test("selected, direct and localized links read a single posting and return its stable URL", async () => {
    for (const [raw, target] of [
      [selected + "&trk=" + "x".repeat(3000), listing],
      [selected.replace("search-results", "search"), listing],
      [selected.replace("search-results", "collections/recommended"), listing],
      [listing + "?trackingId=x#fragment", listing],
      [localized + "?currentJobId=" + id, localized],
    ]) {
      const calls = [];
      const job = await readPublicJob(raw, async (url, accept) => {
        calls.push(url);
        expect(accept).toBe("text/html");
        return { text: markup };
      });
      expect(calls).toEqual([target]);
      expect(job).toMatchObject({
        title: "Product designer",
        companyName: "North Studio",
        location: "Casablanca",
        remoteType: "Hybrid",
        salary: "",
        url: listing,
      });
      expect(job.description.replace(/\s+/g, " ")).toBe(
        "Design & research. Work arrangement: Hybrid",
      );
    }
  });

  test("the authenticated action accepts long tracked links and still bounds input", async () => {
    const long = selected + "&trk=" + "x".repeat(3000);
    expect(
      await preview._handler(signedIn, { url: long, text: "Role: Designer" }),
    ).toMatchObject({ url: listing });
    await expect(
      preview._handler(signedIn, {
        url: long + "x".repeat(maxCopiedUrlLength),
      }),
    ).rejects.toThrow("shorter listing link");
    expect(
      postingSource("https://jobs.example.com/" + "a".repeat(2100)),
    ).toBeNull();
  });

  test("missing, non-numeric or conflicting selections fail before a request", async () => {
    for (const url of [
      selected.split("?")[0],
      selected + "x",
      selected + "&currentJobId=7",
      listing + "?currentJobId=7",
      "https://www.linkedin.com/jobs/view/incomplete-title",
    ]) {
      let calls = 0;
      await expect(
        readPublicJob(url, async () => {
          calls++;
          return { text: markup };
        }),
      ).rejects.toThrow("one job ID");
      expect(calls).toBe(0);
    }
    await expect(
      preview._handler(signedIn, { url: selected + "x" }),
    ).rejects.toThrow("one job ID");
  });

  test("a same-job redirect keeps its slug, while changed or unconfirmed destinations stop before the next request", async () => {
    const calls = [];
    const job = await readPublicJob(selected, async (url) => {
      calls.push(url);
      return calls.length === 1
        ? { redirect: localized + "?trk=guest" }
        : { text: ld(post) };
    });
    expect(calls).toEqual([listing, localized]);
    expect(job).toMatchObject({
      title: "Designer",
      companyName: "Studio",
      description: "Design the product.",
      url: listing,
    });
    for (const redirect of [
      "/jobs/view/7/",
      "/authwall",
      "/jobs/search",
      selected,
      "https://jobs.example.com/7",
      localized.replace("https:", "http:"),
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

  test("expired, gated, conflicting and multi-post pages never supply another role", async () => {
    for (const html of [
      markup.replace(localized, localized.replace(id, "99")),
      markup.replace("jobPosting:" + id, "jobPosting:99"),
      markup +
        '<figcaption class="closed-job__flavor--closed">No longer accepting applications</figcaption>',
      markup + '<meta name="pageKey" content="d_checkpoint_authwall">',
      ld({ ...post, validThrough: "2000-01-01" }),
      ld({ ...post, url: localized.replace(id, "99") }),
      ld([post, post]),
      "<main><h1>Similar roles</h1><h2>Responsibilities</h2>Other jobs</main>",
      "<main><h1>Sign in</h1><form>Join to see this role</form></main>",
    ])
      await expect(
        readPublicJob(selected, async () => ({ text: html })),
      ).rejects.toThrow();
  });

  test("only an explicit HTTP 429 reports throttling; a declined request is never retried", async () => {
    for (const [statusCode, message, problem] of [
      [429, "limiting requests", "rate_limited"],
      [403, "blocks automated reading", "blocked"],
      [404, "No listing was found", "not_found"],
      [410, "No listing was found", "not_found"],
      [500, "Listing unavailable", undefined],
    ]) {
      let calls = 0;
      let closed = false;
      const request = (_url, _options, respond) => {
        calls++;
        respond({
          statusCode,
          headers: {},
          destroy() {
            closed = true;
          },
        });
        return new EventEmitter();
      };
      const failure = await readPublicJob(selected, (...args) =>
        publicHop(...args, request),
      ).catch((error) => error);
      expect(failure.message).toContain(message);
      expect(failure.problem).toBe(problem);
      expect(calls).toBe(1);
      expect(closed).toBe(true);
    }
  });
});
