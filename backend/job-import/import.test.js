import { describe, expect, test } from "bun:test";
import { readPublicJob, boundedText } from "./fetch";
import { EventEmitter } from "node:events";
import { checkedLookup, publicAddress, publicHop } from "./public-http";
import { enrichPublicJob } from "./gemini";
import { parsePostingText } from "./text";
import { preview } from "../convex/jobImport";
import { extractJobDetails } from "../convex/ai";
import { reserveJobImport } from "../convex/aiUsage";

const listing = "https://careers.example.com/jobs/42";
const plainPage =
  "<nav>Personal information</nav><main><article><h1>Design Engineer</h1><h2>Responsibilities</h2><p>Build accessible products with North Studio.</p><form>Applicant name and email</form></article></main>";
const companyResult = () =>
  Response.json({
    candidates: [
      {
        content: {
          parts: [
            {
              text: JSON.stringify({
                companyName: "North Studio",
                title: "Invented",
                salary: "200k",
              }),
            },
          ],
        },
      },
    ],
  });

describe("public listing preview", () => {
  test("Greenhouse listing routes use its API, decode markup, pay and missing fields", async () => {
    const job = await readPublicJob(
      "https://boards.greenhouse.io/acme/jobs/42?tracking=example",
      async (url) => {
        expect(url).toBe(
          "https://boards-api.greenhouse.io/v1/boards/acme/jobs/42?pay_transparency=true",
        );
        return {
          text: JSON.stringify({
            id: 42,
            title: "Designer",
            company_name: "Acme",
            content: "&lt;p&gt;Design &amp;amp; research&lt;/p&gt;",
            pay_input_ranges: [
              { currency_type: "USD", min_cents: 100000, max_cents: 200000 },
            ],
          }),
        };
      },
    );
    expect(job).toMatchObject({
      title: "Designer",
      companyName: "Acme",
      salary: "USD 1,000–2,000",
      description: "Design & research",
      remoteType: "",
      location: "",
    });
  });

  test("ordinary employer JSON-LD resolves from @graph; missing values stay blank", async () => {
    const item = {
      "@graph": [
        {
          "@type": "JobPosting",
          title: "Designer",
          hiringOrganization: { name: "Acme" },
          description: "<p>Build a product</p>",
        },
      ],
    };
    const job = await readPublicJob(listing, async () => ({
      text:
        '<script type="application/ld+json">' +
        JSON.stringify(item) +
        "</script>",
    }));
    expect(job).toMatchObject({
      title: "Designer",
      companyName: "Acme",
      description: "Build a product",
      location: "",
      salary: "",
    });
  });

  test("recognized job detail retains only posting text and can enrich missing facts", async () => {
    const job = await readPublicJob(listing, async () => ({ text: plainPage }));
    expect(job).toMatchObject({ title: "Design Engineer", companyName: "" });
    expect(job.description).toContain("North Studio");
    expect(job.description).not.toContain("Personal information");
    expect(job.description).not.toContain("Applicant name");
    const status = await enrichPublicJob(job, {
      policy: "paid-approved",
      key: "test",
      reserve: async () => true,
      request: async () => companyResult(),
    });
    expect(status).toBe("used");
    expect(job).toMatchObject({
      title: "Design Engineer",
      companyName: "North Studio",
      salary: "",
    });
  });

  test("a search, login page or multi-job structured listing offers paste", async () => {
    for (const html of [
      "<main><h1>Job openings</h1>Responsibilities</main>",
      "<article><h1>Sign in</h1>Job description</article>",
      '<script type="application/ld+json">[{"@type":"JobPosting"},{"@type":"JobPosting"}]</script>',
    ]) {
      const failure = await readPublicJob(listing, async () => ({
        text: html,
      })).catch((error) => error);
      expect(failure.message).toContain("couldn't find a job listing");
      expect(failure.problem).toBe("unreadable");
    }
  });

  test("any site's bot check or dead link says so instead of a generic failure", async () => {
    for (const [statusCode, headers, problem] of [
      [403, { "cf-mitigated": "challenge" }, "blocked"],
      [503, { "cf-mitigated": "challenge" }, "blocked"],
      [401, {}, "blocked"],
      [404, {}, "not_found"],
    ]) {
      const request = (_url, _options, respond) => {
        respond({ statusCode, headers, destroy() {} });
        return new EventEmitter();
      };
      const failure = await readPublicJob(listing, (...args) =>
        publicHop(...args, request),
      ).catch((error) => error);
      expect(failure.problem).toBe(problem);
    }
  });

  test("rechecks redirect destinations, drops trackers and bounds hop count", async () => {
    const urls = [];
    await readPublicJob(listing + "?utm_source=example", async (url) => {
      urls.push(url);
      return urls.length === 1
        ? { redirect: "https://work.example.org/opening/5" }
        : { text: plainPage };
    });
    expect(urls).toEqual([listing, "https://work.example.org/opening/5"]);
    let count = 0;
    await expect(
      readPublicJob(listing, async () => {
        count++;
        return { redirect: listing };
      }),
    ).rejects.toThrow();
    expect(count).toBe(4);
    await expect(
      readPublicJob(listing, async () => ({
        redirect: "http://careers.example.org/jobs/5",
      })),
    ).rejects.toThrow();
  });

  test("the socket lookup accepts only public DNS answers and the original hostname", async () => {
    function lookup(answers, name = "careers.example.com") {
      return new Promise((resolve, reject) =>
        checkedLookup("careers.example.com", async () => answers)(
          name,
          { all: true },
          (err, values) => (err ? reject(err) : resolve(values)),
        ),
      );
    }
    const publicAnswer = { address: "1.1.1.1", family: 4 };
    expect(await lookup([publicAnswer])).toEqual([publicAnswer]);
    await expect(
      lookup([publicAnswer, { address: "192.0.2.1", family: 4 }]),
    ).rejects.toThrow();
    await expect(lookup([publicAnswer], "other.example.com")).rejects.toThrow();
    for (const ip of [
      "127.0.0.1",
      "169.254.0.1",
      "168.63.129.16",
      "::1",
      "fe80::1",
      "fc00::1",
      "2001:db8::1",
      "::ffff:127.0.0.1",
    ])
      expect(publicAddress(ip)).toBe(false);
    expect(publicAddress("2606:4700:4700::1111")).toBe(true);
  });

  test("responses exceeding the byte limit are discarded", async () => {
    await expect(boundedText(new Response("excess"), 4)).rejects.toThrow();
  });
});

describe("account and provider policy", () => {
  const signedIn = {
    auth: { getUserIdentity: async () => ({ tokenIdentifier: "test" }) },
  };
  test("both inputs require identity and paste needs no quota, provider, job writes or workspace data", async () => {
    const guest = { auth: { getUserIdentity: async () => null } };
    for (const args of [{ url: listing }, { text: "Role: Designer" }])
      await expect(preview._handler(guest, args)).rejects.toThrow("Sign in");
    expect(
      await preview._handler(signedIn, {
        text: "Role: Designer\nCompany: North Studio\nWork arrangement: Hybrid",
      }),
    ).toMatchObject({
      title: "Designer",
      companyName: "North Studio",
      remoteType: "Hybrid",
      enrichment: "unused",
    });
    expect(
      await preview._handler(signedIn, { text: "Write software." }),
    ).toMatchObject({ description: "Write software.", title: "", salary: "" });
    await expect(
      preview._handler(signedIn, { text: "x".repeat(16001) }),
    ).rejects.toThrow("Shorten");
  });
  test("legacy action returns its seven string fields through the protected entry point", async () => {
    const result = await extractJobDetails._handler(
      { runAction: (_, input) => preview._handler(signedIn, input) },
      { text: "Role: Designer" },
    );
    expect(Object.keys(result).sort()).toEqual([
      "companyName",
      "description",
      "location",
      "remoteType",
      "salary",
      "title",
      "url",
    ]);
    expect(result.title).toBe("Designer");
  });
  test("provider stays off with key alone or policy alone; quota and upstream failures preserve plain fields", async () => {
    const job = parsePostingText("Design at North Studio.");
    const unused = () => {
      throw new Error("Unexpected call");
    };
    for (const config of [{ key: "test" }, { policy: "paid-approved" }])
      expect(
        await enrichPublicJob(job, {
          ...config,
          reserve: unused,
          request: unused,
        }),
      ).toBe("unused");
    const enabled = {
      key: "test",
      policy: "paid-approved",
      reserve: async () => true,
    };
    expect(
      await enrichPublicJob(job, {
        ...enabled,
        reserve: async () => false,
        request: unused,
      }),
    ).toBe("quota");
    for (const [response, expected] of [
      [new Response(null, { status: 429 }), "quota"],
      [new Response(null, { status: 503 }), "unavailable"],
      [Response.json({}), "unavailable"],
    ]) {
      expect(
        await enrichPublicJob(job, {
          ...enabled,
          request: async () => response,
        }),
      ).toBe(expected);
      expect(job).toMatchObject({
        description: "Design at North Studio.",
        companyName: "",
      });
    }
  });
  test("only redacted excerpt and grounded fields cross the model boundary", async () => {
    const job = parsePostingText(
      "North Studio\nEmail hr@example.org or call +1 212 555 0101.\nhttps://jobs.example.org/private\nAPI key: example-credential",
      listing,
    );
    await enrichPublicJob(job, {
      key: "synthetic",
      policy: "free-tier-approved",
      reserve: async () => true,
      request: async (url, options) => {
        expect(url).not.toContain("synthetic");
        for (const privatePart of [
          "hr@example.org",
          "212 555",
          "example-credential",
          "/private",
          listing,
        ])
          expect(options.body).not.toContain(privatePart);
        expect(options.headers["x-goog-api-key"]).toBe("synthetic");
        return companyResult();
      },
    });
    expect(job.companyName).toBe("North Studio");
    expect(job.salary).toBe("");
  });
  test("quota reserves against the authenticated viewer's bounded monthly index", async () => {
    let count = 0;
    const user = { _id: "viewer", settings: { aiDailyQuota: 1 } };
    const query = (table) => ({
      withIndex: (name, select) => {
        const q = {
          eq: (key, value) => {
            expect(value).toBe(table === "users" ? "test" : "viewer");
            return q;
          },
          gte: () => q,
        };
        select(q);
        expect(name).toBe(table === "users" ? "by_token" : "by_user_timestamp");
        return {
          unique: async () => user,
          take: async () => Array(count).fill({}),
        };
      },
    });
    const ctx = {
      ...signedIn,
      db: {
        query,
        insert: async (table, data) => {
          expect(data.userId).toBe("viewer");
          count++;
        },
      },
    };
    expect(await reserveJobImport._handler(ctx, {})).toBe(true);
    expect(await reserveJobImport._handler(ctx, {})).toBe(false);
    expect(count).toBe(1);
    user.settings.aiDailyQuota = 0;
    expect(await reserveJobImport._handler(ctx, {})).toBe(false);
  });
});
