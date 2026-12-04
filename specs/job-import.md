# Auto-fill a new job

## Problem statement

Applicants retype listing details into Add a job. The legacy extractor required a model key even when the board published those fields directly.

## Solution and user stories

1. As an applicant, I can enter a public listing URL, import it and review the role, employer, location, pay, work arrangement and posting description before saving.
2. If a listing is unavailable, I can paste its description. Explicit labels populate matching fields and the description remains available in Notes even when no labels are present.
3. I can keep typing while an import runs. Fields I edited, including fields I cleared, take precedence. Cancel discards the draft. Only Add job creates an application.
4. When an import returns partial information I can see what still needs manual entry. Unknown facts remain blank.

## Implementation decisions

- Keep the authenticated legacy extraction action and its URL/text arguments and string result fields. The account client obtains a fresh authenticated client per operation.
- Use the Greenhouse Job Board API for recognized listing URLs. Read JobPosting JSON-LD on public employer pages. When structured data is incomplete, read Lever posting markup or a single semantic job detail with a role heading and responsibilities or qualifications. Skip navigation, forms and footers. Search pages and collections with multiple postings require a single-job link or pasted text. Allow only HTTPS, validate all DNS answers as public unicast and pin the TLS socket to a checked address at every hop. Keep hostname verification active. Bound redirects, request time and response size. Discard tracking queries. Private destinations, blocked pages and unsupported formats go straight to paste.
- Deterministic extraction and pasted descriptions work with the provider disabled. Never send pasted text, saved notes, CVs, account data or original URLs to Gemini. Optional server-side fallback uses only bounded, redacted public posting text, fills missing fields, and preserves deterministic results when quota, configuration or the provider prevents enrichment.
- Leave Gemini disabled by default. A deployment operator must explicitly confirm the serving policy and configure the server key to enable it. Set JOB_IMPORT_GEMINI_POLICY to paid-approved or free-tier-approved only after confirming the project tier and eligibility for everyone served. An unset value or key alone disables enrichment. Google requires paid service for the EEA, UK and Switzerland. The app cannot enroll in billing. Reserve each model attempt atomically against the UTC monthly allowance for the viewer, capped at 20. Provider failures consume their reservation to bound retries. Keep the existing job schema and storage paths.
- The development review workspace can exercise the import and save journey using isolated records and a known Greenhouse fixture. Production retrieval requires an authenticated Convex action.

## Testing decisions

- In Add a job, an Indeed employer Jobs tab, search result or shared link with a selected `jk` or `vjk` opens the same country's public `/viewjob?jk=<key>`. Keep that direct URL on import and on recovery by paste. Unselected results, conflicting keys and redirects to other jobs must never fill the draft.
- Import a single available Indeed JobPosting or its visible job header and description. Prefer the listing header's location to places mentioned in its prose. If Indeed denies the request or presents a verification page, stop and ask the applicant to paste the job title, company, location and description. Distinguish a denied request from an expired or unselected job.
- Check the Moroccan employer link with `jk=30e16dbdf2c0b201`. For access-denied and available responses, verify with fixtures. Paste ordinary French and English listing text, including title, employer, ratings, location and job-detail headings. Preserve the pasted text in Notes and leave ambiguous fields blank.

- A LinkedIn search or collection link with one selected numeric `currentJobId` and a direct `/jobs/view/<id-or-slug-and-id>` link import the same job. Retain only the clean direct URL. Accept copied LinkedIn links up to 16,384 characters including tracking. Keep the existing limits for other sites and outgoing requests.
- Request only the normal public job detail. Follow direct LinkedIn redirects for the same ID, including a numeric link redirected to a title slug. Reject ambiguous IDs, a different posting, expired or closed jobs, and access or sign-in pages. An explicit HTTP 429 offers a later retry or paste. An ambiguous search link asks for a direct job link or paste.
- Verify both links in Add a job. Where the public page is available, compare the role, employer, location and description with that single posting. Exercise both JobPosting JSON-LD and LinkedIn's visible job header and description. Related roles, sign-in prompts and recommendation cards must stay out of the draft.

Open Jobs, choose Add job and use the public Figma Greenhouse posting 5426468004. Review the title and company, edit a field, cancel and verify the board count. Repeat, save and reopen. Exercise labeled and unlabeled paste, expired and unsupported URLs, redirects, network/size limits, absent credentials, quota denial and provider failure. Verify account isolation and untouched manual input during a delayed response.

Run the focused suite with `bun test backend/job-import/import.test.js`. The live public-reader check uses Node, the runtime of the Convex action.

## Out of scope

Fit scoring, writing assistance, CV processing, billing changes and cloud rollout belong to separate work.

[Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html) · [Google Gemini terms](https://aistudio.google.com/docs/terms) · [Model deprecations](https://aistudio.google.com/docs/deprecations)
