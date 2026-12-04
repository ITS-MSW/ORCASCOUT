import { describe, expect, test } from "bun:test";
import { create, update } from "./convex/jobs";
import { readPublicJob } from "./job-import/fetch";
import { parsePostingText } from "./job-import/text";

const listing = "https://careers.example.com/jobs/42";
const draft = { title: "Design engineer", companyName: "Example" };

describe("job company website", () => {
  test("only explicit employer website evidence enters an import", async () => {
    const job = await readPublicJob(listing, async () => ({
      text: '<script type="application/ld+json">' + JSON.stringify({
        "@type": "JobPosting", title: draft.title, url: listing,
        hiringOrganization: { name: "Example", sameAs: ["https://linkedin.com/company/example", "https://stripe.com"] },
      }) + "</script>",
    }));
    expect(job.companyWebsite).toBe("https://stripe.com/");
    expect(parsePostingText("Company website: stripe.com").companyWebsite).toBe("https://stripe.com/");
    expect(parsePostingText("Company website: stripe.com\nEmployer website: example.org").companyWebsite).toBeUndefined();
    for (const line of [
      "Company: Stripe", "Apply: https://stripe.com", "Description: https://stripe.com",
      "Company website: https://boards.greenhouse.io/example", "Employer website: https://jobs.lever.co",
      "Company website: https://ma.indeed.com", "Company website: https://apply.example.com",
      "Company website: https://example.com/careers/apply", "Company website: name@example.com",
    ]) expect(parsePostingText(line, listing).companyWebsite).toBeUndefined();
  });

  test("create and owner update normalize, omit, reject and explicitly clear", async () => {
    let viewer = "owner";
    let record;
    const ctx = {
      auth: { getUserIdentity: async () => ({ tokenIdentifier: viewer }) },
      db: {
        query: () => ({ withIndex: () => ({ unique: async () => ({ _id: viewer }) }) }),
        insert: async (_, fields) => { record = { ...fields }; return "job"; },
        get: async () => record,
        patch: async (_, fields) => {
          for (const [key, value] of Object.entries(fields)) {
            if (value === undefined) delete record[key];
            else record[key] = value;
          }
        },
      },
    };
    await create._handler(ctx, draft);
    expect(record.companyWebsite).toBeUndefined();
    await create._handler(ctx, { ...draft, companyWebsite: " Stripe.COM " });
    expect(record.companyWebsite).toBe("https://stripe.com/");
    await update._handler(ctx, { id: "job", notes: "legacy client" });
    expect(record.companyWebsite).toBe("https://stripe.com/");
    await expect(update._handler(ctx, { id: "job", companyWebsite: "bad value" })).rejects.toThrow("company domain");
    await expect(create._handler(ctx, { ...draft, companyWebsite: "person@stripe.com" })).rejects.toThrow("company domain");
    expect(record.companyWebsite).toBe("https://stripe.com/");
    await update._handler(ctx, { id: "job", companyWebsite: "example.com" });
    viewer = "other";
    await expect(update._handler(ctx, { id: "job", companyWebsite: "" })).rejects.toThrow("Unauthorized");
    expect(record.companyWebsite).toBe("https://example.com/");
    viewer = "owner";
    await update._handler(ctx, { id: "job", companyWebsite: " " });
    expect(Object.hasOwn(record, "companyWebsite")).toBe(false);
  });
});
