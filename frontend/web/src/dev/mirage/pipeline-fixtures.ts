import type { Company, Contact } from "../../data/directory";
import { stages, type Job } from "../../data/jobs";
import type { Template } from "../../data/templates";
import { createdAt } from "./fixtures";

const day = 86_400_000;
const organisations = [
  "Saffron Quay", "Driftglass Labs", "Larch & Loom", "Mosaic Transit", "Folded Atlas", "Clay Finch",
  "Saltfern Research", "Cobalt Field", "Indigo Weir", "Wild Mint Studio", "Stonefruit Collective", "Copper Spindle",
  "Glass Reed", "Mallow Instruments", "Winter Kite", "Nightjar Cartography", "North Pier Press", "Pine Arch",
  "Cedar Tern", "Violet Keel", "Amber Circuit", "Paper Gull", "Ridge Fern", "Lumen Estuary",
];
const sectors = ["Engineering", "Design", "Research", "Operations", "Climate", "Transport"];
const roles = ["Product designer", "Frontend engineer", "Research lead", "Data analyst", "Accessibility specialist",
  "Staff design systems engineer, international platforms", "Platform engineer", "Operations coordinator",
  "UX writer", "Mobile engineer", "Technical programme manager", "Service designer"];
const places = ["Casablanca", "Remote", "Berlin", "Montréal", "Lisbon", "Nairobi", "Manchester"];
const firstNames = ["Mina", "Nico", "Inès", "Samir", "Elin", "Tala", "Younes", "Luz", "Cleo", "Anouk"];
const lastNames = ["Harlow", "Vale", "Idrissi", "Reeve", "Solano", "Firth", "Amani"];
const positions = ["Recruiter", "Hiring manager", "Team lead", "Referral contact"];
const domain = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "") + ".example";

export const companies: Company[] = organisations.map((name, i) => ({
  kind: "company", id: `pipeline-company-${i}`, name,
  emails: i % 8 === 0 ? [] : i % 3 === 0 ? [`jobs@${domain(name)}`, `talent@${domain(name)}`] : [`team@${domain(name)}`],
  tags: i % 5 === 0 ? [] : [sectors[i % sectors.length]],
  notes: i % 4 === 0 ? "Ask about the interview format before the first call." : undefined,
  createdAt: createdAt - (200 - i) * day,
}));

export const contacts: Contact[] = Array.from({ length: 70 }, (_, i) => {
  const company = i % 8 === 0 ? undefined : companies[i % (companies.length - 2)];
  const first = firstNames[i % firstNames.length];
  const last = lastNames[Math.floor(i / firstNames.length)];
  const date = createdAt - (150 - i) * day;
  return {
    kind: "contact", id: `pipeline-contact-${i}`, name: first + " " + last,
    companyId: company?.id, email: `contact${i + 1}@${company ? domain(company.name) : "mail.example"}`,
    position: i % 9 === 0 ? undefined : positions[i % positions.length],
    tags: i % 3 === 0 ? ["Referral", "Follow-up"] : [], createdAt: date,
    lastContact: i % 3 === 0 ? undefined : date + (i % 40) * day,
  };
});

const jobStatuses = [...stages, "saved", "applied", "applied", "interview", "interview"] as const;
export const applications: Job[] = Array.from({ length: 96 }, (_, i) => {
  const company = companies[i % companies.length];
  const round = Math.floor(i / companies.length);
  const contact = contacts.find(c => c.companyId === company.id);
  return {
    id: `pipeline-job-${i}`, title: roles[(i + round * 3) % roles.length], companyName: company.name,
    status: jobStatuses[(i + round * 5) % jobStatuses.length], createdAt: createdAt - ((i * 17) % 77) * day,
    location: i % 8 === 0 ? undefined : places[i % places.length],
    remoteType: [undefined, "remote", "hybrid", "onsite"][i % 4],
    salary: i % 4 === 0 ? "MAD 18,000–24,000 per month" : undefined,
    url: i % 3 === 0 ? `https://${domain(company.name)}/careers/${i + 1}` : undefined,
    notes: i % 5 === 0 ? "Ask about the team’s accessibility work.\nFollow up after the portfolio review." : undefined,
    contactId: i % 3 === 0 ? contact?.id : undefined,
    emailDbCompanyId: i % 3 === 1 ? company.id : undefined,
  };
});

const messages: [string, string, string[]][] = [
  ["Referral introduction", "Would you have time to introduce me to the hiring team?", ["Referral", "Outreach"]],
  ["Portfolio introduction", "I have attached two portfolio pieces that explain my contribution.", ["Portfolio", "Application"]],
  ["Confirm a screening call", "The proposed time works for me. Who will be joining the call?", ["Interview"]],
  ["Ask about accessibility", "Could we enable live captions for the interview?", ["Interview", "Accessibility"]],
  ["Reschedule an interview", "Could we move our conversation to one of the slots below?", ["Interview", "Scheduling"]],
  ["Share availability", "Tuesday morning and Thursday afternoon both work in my time zone.", ["Scheduling"]],
  ["Clarify a take-home brief", "Should I prioritise the prototype or the written rationale for this exercise?", ["Interview", "Portfolio"]],
  ["Send a work sample", "Here is the work sample we discussed, with a short note about the constraints.", ["Portfolio"]],
  ["Follow up after a panel", "I enjoyed meeting the panel. Is there a date for the next decision?", ["Interview", "Follow-up"]],
  ["Request offer details", "Could you share the written offer and the benefits overview?", ["Offer"]],
  ["Discuss start date", "I am available to start in four weeks. Would that fit the team’s plans?", ["Offer", "Scheduling"]],
  ["Decline an offer", "Thank you for the offer and the time you invested. I have decided to withdraw.", ["Offer", "Closure"]],
  ["Ask for feedback", "I appreciated the chance to interview. Is there any feedback you can share?", ["Closure", "Follow-up"]],
  ["Reconnect next quarter", "I would like to stay in touch about future openings on the team.", ["Outreach", "Follow-up"]],
  ["Quick note", "Thanks again for making time today.", []],
  ["Bilingual introduction", "Bonjour,\n\nJe vous remercie pour notre échange. I can share my portfolio in either language.", ["Outreach"]],
];
export const outreachTemplates: Template[] = messages.map(([title, body, tags], i) => ({
  id: `pipeline-template-${i}`, title, body, tags, subject: i % 4 ? title : undefined,
  createdAt: createdAt - i * day,
}));
