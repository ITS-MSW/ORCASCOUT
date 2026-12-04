import type { Directory } from "../../data/directory";
import type { Job } from "../../data/jobs";
import type { ProfileFields } from "../../data/profile";
import type { Template } from "../../data/templates";

export const createdAt = Date.UTC(2026, 10, 16, 9);
const day = 86_400_000;
const tideline = "company-tideline";
const relay = "company-relay";
const ari = "contact-ari";

export const directory: Directory = {
  companies: [
    { kind: "company", id: tideline, name: "Tideline Studio", emails: ["careers@tideline.example"], tags: ["Design"], createdAt },
    { kind: "company", id: relay, name: "Relay Works", emails: ["team@relay.example"], tags: ["Engineering"], createdAt },
  ],
  contacts: [
    { kind: "contact", id: ari, name: "Ari Chen", position: "Design lead", email: "ari@tideline.example", companyId: tideline, createdAt },
    { kind: "contact", id: "contact-noor", name: "Noor Bell", position: "Recruiter", email: "noor@relay.example", companyId: relay, createdAt, lastContact: createdAt + day },
  ],
};

export const jobs: Job[] = [
  { id: "job-design", title: "Product designer", companyName: "Tideline Studio", status: "interview", contactId: ari, location: "Remote", createdAt },
  { id: "job-frontend", title: "Frontend engineer", companyName: "Relay Works", status: "applied", emailDbCompanyId: relay, location: "Amsterdam", createdAt: createdAt + day },
  { id: "job-systems", title: "Design systems engineer", companyName: "Juniper Ferry", status: "saved", location: "London", createdAt: createdAt + day * 2 },
  { id: "job-platform", title: "Platform designer", companyName: "Bracken Press", status: "offer", createdAt: createdAt + day * 3 },
  { id: "job-research", title: "Research lead", companyName: "Quiet Harbour", status: "archived", createdAt: createdAt + day * 4 },
];

export const templates: Template[] = [
  { id: "template-thanks", title: "After the interview", subject: "Thank you for the conversation", body: "Thank you for walking me through the role. I enjoyed hearing about the team’s plans.", tags: ["Interview"], createdAt },
  { id: "template-followup", title: "Application follow-up", subject: "Checking in on my application", body: "I’m following up on my application and would be happy to share more about my experience.", tags: ["Follow-up"], createdAt },
];
export const profile: ProfileFields = {
  title: "Product designer", skills: ["Research", "Prototyping"], timezone: "Africa/Casablanca", defaultSignature: "Sam Vale",
};
