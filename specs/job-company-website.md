# Company website on a job

## Problem

Saving an application requires only a company name and role, but displaying its company logo previously required a separate directory connection. The job listing URL often points at a recruiting platform.

## Experience

Add job and Edit application offer an optional Company website next to Company. Accept a domain or an HTTP(S) website, show a validation message for invalid input and save only on submission. The website belongs to that application. Removing it restores the linked company or contact company logo, or the company initials for a standalone job.

Import can fill the field from an explicitly identified employer homepage in structured listing data or a labeled company website in the posting text. A posting URL, application link, social profile, job board or company name alone supplies no homepage. Ambiguous candidates stay blank. As with other import fields, typing or clearing the website takes precedence over an import result.

## Acceptance

- Create a standalone application with stripe.com, reopen it, edit its website, reload, then clear the field and reload again. Check the board, list and recent Dashboard cards.
- Save an application with the website blank. Confirm an unrelated legacy update preserves a stored website. An explicit blank removes it. Account ownership checks apply to every write.
- Confirm an explicit employer homepage imports and a listing-only URL stays blank. Cancel an imported draft and confirm it creates no job or directory entry. A valid manual website or an intentional clear survives a subsequent import.
