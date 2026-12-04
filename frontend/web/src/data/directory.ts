import { beforeBrowserRead } from "../lib/browser-workspace";
import { queryOptions } from "@tanstack/react-query";
import { api } from "@orcascout/backend/api";
import { normalizeCompanyWebsite } from "@orcascout/backend/company-website";
import type { Doc, Id } from "@orcascout/backend/dataModel";
import {
  accountClient,
  browserId,
  readBrowserData,
  writeBrowserData,
} from "./library-account";
import { unlinkLocalDirectoryEntry, type BoardStore, type Job } from "./jobs";

export type ContactDraft = Pick<
  Doc<"contacts">,
  "name" | "email" | "phone" | "linkedIn" | "position" | "notes" | "tags"
> & { companyId?: string };
export type CompanyDraft = Pick<
  Doc<"companies">,
  "name" | "website" | "emails" | "linkedInProfiles" | "notes" | "tags"
>;
export type Contact = ContactDraft & {
  kind: "contact";
  id: string;
  lastContact?: number;
  createdAt: number;
};
export type Company = CompanyDraft & {
  kind: "company";
  id: string;
  createdAt: number;
};
export type DirectoryEntry = Contact | Company;
export type Directory = { contacts: Contact[]; companies: Company[] };
export type LogoDirectory = {
  companies: Pick<Company, "id" | "website">[];
  contacts: Pick<Contact, "id" | "companyId">[];
};

const storageKey = "local-directory.v1";
function emptyDirectory(): Directory {
  return { contacts: [], companies: [] };
}
export function localDirectory(): Directory {
  const data = readBrowserData<Directory>(storageKey, emptyDirectory());
  if (!Array.isArray(data?.contacts) || !Array.isArray(data.companies)) {
    throw new Error("Could not read the address book.");
  }
  return data;
}
function persist(data: Directory) {
  writeBrowserData(storageKey, data);
}

export function companyWebsites(directory: LogoDirectory) {
  const byCompany = new Map(directory.companies.map((c) => [c.id, c.website]));
  const byContact = new Map(
    directory.contacts.map((c) => [
      c.id,
      c.companyId && byCompany.get(c.companyId),
    ]),
  );
  return { byCompany, byContact };
}

export function needsDirectoryLogo(job: Job) {
  return !job.companyWebsite && Boolean(job.emailDbCompanyId || job.contactId);
}

export function jobLogoWebsite(job: Job, directory?: ReturnType<typeof companyWebsites>) {
  return job.companyWebsite || (job.emailDbCompanyId
    ? directory?.byCompany.get(job.emailDbCompanyId)
    : job.contactId && directory?.byContact.get(job.contactId));
}

export const logoDirectoryOptions = (store: BoardStore) => queryOptions({
  queryKey: ["directory", store.scope, "logos"],
  queryFn: async (): Promise<LogoDirectory> => {
    if (store.scope === "guest") return emptyDirectory();
    if (store.scope === "local") {
      await beforeBrowserRead();
      return localDirectory();
    }
    return (await accountClient(store)).query(api.companies.logoDirectory, {});
  },
  staleTime: 20_000,
  retry: false,
});
export const directoryOptions = (store: BoardStore) =>
  queryOptions({
    queryKey: ["directory", store.scope],
    queryFn: async (): Promise<Directory> => {
      if (store.scope === "guest") return emptyDirectory();
      if (store.scope === "local") {
      await beforeBrowserRead();
      return localDirectory();
    }
      const client = await accountClient(store);
      const [contacts, companies] = await Promise.all([
        client.query(api.contacts.getAll, {}),
        client.query(api.companies.getAll, {}),
      ]);
      return {
        contacts: contacts.map((row) => ({
          ...row,
          kind: "contact",
          id: row._id,
        })),
        companies: companies.map((row) => ({
          ...row,
          kind: "company",
          id: row._id,
        })),
      };
    },
    staleTime: 20_000,
    retry: false,
  });

export async function saveContact(
  store: BoardStore,
  draft: ContactDraft,
  id?: string,
): Promise<string> {
  if (store.scope === "local") {
    const directory = localDirectory();
    if (
      draft.companyId &&
      !directory.companies.some((c) => c.id === draft.companyId)
    )
      throw new Error("Company unavailable.");
    if (id) {
      const contact = directory.contacts.find((c) => c.id === id);
      if (!contact) throw new Error("Contact unavailable.");
      Object.assign(contact, draft);
    } else {
      id = browserId();
      directory.contacts.push({
        ...draft,
        kind: "contact",
        id,
        createdAt: Date.now(),
      });
    }
    persist(directory);
    return id;
  }
  const client = await accountClient(store);
  const { companyId, ...fields } = draft;
  const company = companyId as Id<"companies"> | undefined;
  if (id) {
    await client.mutation(api.contacts.update, {
      ...fields,
      companyId: company ?? null,
      contactId: id as Id<"contacts">,
    });
    return id;
  }
  return client.mutation(api.contacts.create, {
    ...fields,
    companyId: company,
  });
}

export async function saveCompany(
  store: BoardStore,
  draft: CompanyDraft,
  id?: string,
): Promise<string> {
  if (store.scope === "local") {
    if (draft.website !== undefined) {
      draft = { ...draft, website: normalizeCompanyWebsite(draft.website) };
    }
    const directory = localDirectory();
    if (id) {
      const company = directory.companies.find((c) => c.id === id);
      if (!company) throw new Error("Company unavailable.");
      Object.assign(company, draft);
    } else {
      id = browserId();
      directory.companies.push({
        ...draft,
        kind: "company",
        id,
        createdAt: Date.now(),
      });
    }
    persist(directory);
    return id;
  }
  const client = await accountClient(store);
  if (id) {
    await client.mutation(api.companies.update, {
      ...draft,
      companyId: id as Id<"companies">,
    });
    return id;
  }
  return client.mutation(api.companies.create, draft);
}

export async function logContact(store: BoardStore, id: string) {
  if (store.scope === "local") {
    const directory = localDirectory();
    const contact = directory.contacts.find((c) => c.id === id);
    if (!contact) throw new Error("Contact unavailable.");
    contact.lastContact = Date.now();
    persist(directory);
    return;
  }
  await (
    await accountClient(store)
  ).mutation(api.contacts.updateLastContact, {
    contactId: id as Id<"contacts">,
  });
}

export async function removeEntry(store: BoardStore, entry: DirectoryEntry) {
  if (store.scope === "local") {
    const directory = localDirectory();
    unlinkLocalDirectoryEntry(entry.kind, entry.id);
    if (entry.kind === "company") {
      directory.companies = directory.companies.filter(
        (c) => c.id !== entry.id,
      );
      for (const contact of directory.contacts) {
        if (contact.companyId === entry.id) delete contact.companyId;
      }
    } else {
      directory.contacts = directory.contacts.filter((c) => c.id !== entry.id);
    }
    persist(directory);
    return;
  }
  const client = await accountClient(store);
  if (entry.kind === "company") {
    await client.mutation(api.companies.remove, {
      companyId: entry.id as Id<"companies">,
    });
  } else {
    await client.mutation(api.contacts.remove, {
      contactId: entry.id as Id<"contacts">,
    });
  }
}

export function matchingEntries(directory: Directory, value: string) {
  const term = value.trim().toLowerCase();
  const names = new Map(directory.companies.map((c) => [c.id, c.name]));
  const matches = (fields: (string | undefined)[]) =>
    fields.some((field) => field?.toLowerCase().includes(term));
  return {
    companies: directory.companies
      .filter((c) => matches([c.name, ...c.emails, ...(c.tags ?? [])]))
      .sort((a, b) => a.name.localeCompare(b.name)),
    contacts: directory.contacts
      .filter((c) =>
        matches([
          c.name,
          c.email,
          c.position,
          names.get(c.companyId ?? ""),
          ...(c.tags ?? []),
        ]),
      )
      .sort(
        (a, b) =>
          (b.lastContact ?? 0) - (a.lastContact ?? 0) ||
          a.name.localeCompare(b.name),
      ),
  };
}
