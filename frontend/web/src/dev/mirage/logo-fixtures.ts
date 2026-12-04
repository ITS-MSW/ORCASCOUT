import type { Company, Contact } from "../../data/directory";
import type { Job } from "../../data/jobs";
import { createdAt } from "./fixtures";

// Public brand domains, with fictional applications and a fictional contact.
const brands = [
  { name: "Stripe", domain: "stripe.com", role: "Product designer", status: "saved" },
  { name: "GitHub", domain: "github.com", role: "Developer advocate", status: "applied" },
  { name: "Linear", domain: "linear.app", role: "Frontend engineer", status: "interview" },
  { name: "Hunter", domain: "hunter.io", role: "Product engineer", status: "offer" },
] as const;

export const logoCompanies: Company[] = brands.map(({ name, domain }) => ({
  kind: "company", id: "logo-company-" + domain, name, website: "https://" + domain,
  emails: [], createdAt,
}));

export const logoContact: Contact = {
  kind: "contact", id: "logo-contact-linear", name: "Ellis Vale",
  companyId: "logo-company-linear.app", createdAt,
};

export const logoJobs: Job[] = brands.map(({ name, domain, role, status }) => ({
  id: "logo-job-" + domain, title: role, companyName: name, status, createdAt,
  ...(domain === "linear.app" ? { contactId: logoContact.id } : { emailDbCompanyId: "logo-company-" + domain }),
}));
