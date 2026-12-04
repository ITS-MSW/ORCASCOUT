# Contact and company directory

## Problem

A job seeker following Email DB reaches a placeholder despite having contacts and companies in their account. They need to find a recruiter, record outreach and return to the associated application.

## User stories

- Search all entries or narrow the list to companies or contacts. Search contact names, employers, positions and email addresses.
- Add and edit names, email addresses, LinkedIn links, tags and notes. A contact can also have a position, phone and optional employer. Companies accept multiple email addresses and links.
- Open an entry, copy an email address, compose a message in the mail client, visit LinkedIn or log the last contact time.
- Save an optional company website as a full URL or a bare domain. Show its logo in the directory and on applications linked directly to the company or through its contact. Use only the website hostname for Hunter lookups.
- Follow a company to its contacts, a contact to its company, and a related job to its selected application on the board.
- Cancel a deletion or confirm it. Keep each related job and contact, removing only its link to the deleted record.

## Acceptance

Email DB uses the résumé library’s inset pastel covers in a full-width responsive card grid. Each company or contact keeps its cover color through searches and tab changes. Show the name, logo or initials, available directory information and related counts. A visible address can be copied directly, and Details opens the full record including additional addresses. Check both entry types, a search with no matches, keyboard access and phone width.

Open Details from a company or contact card. A dithered cover frames the company logo when available. For a linked contact, the employer supplies the logo and the contact remains the title. Unlinked contacts show their initials. Beneath the cover, labeled rows group contact channels, notes and linked records. Check a company, a linked contact and an entry without a website on desktop and phone. Long values and the footer actions must remain reachable.

Saving, changing or clearing the website updates the directory, board and list after reload. Companies without websites and failed image requests use the existing colored initials. Job posting URLs, LinkedIn profiles and email addresses do not supply logo domains. Older companies remain editable.

On desktop and mobile, Add contact and Add company appear in the shared top bar. Navigating away removes both actions. Dialogs retain their own submit, cancel and record controls.

In a local workspace, create a company, assign a contact, search both tabs, edit and log contact. Link a job, follow its directory link to the same job, then delete each disposable entry and verify its references are cleared. Two fictional accounts must see only their own records, counts and relationships. Reject a company assigned from another account. Release checks use disposable local data.
