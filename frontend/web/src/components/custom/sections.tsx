import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "@keyline-icons/react/duotone";
import { logoDirectoryOptions } from "../../data/directory";
import {
  jobsOptions,
  stageName,
  stages,
  type BoardStore,
  type Job,
} from "../../data/jobs";
import { cn } from "../../lib/utils";
import { useWorkspace } from "../../lib/workspace";
import { stageAppearance } from "../devl/jobs-pipeline";
import { ApplicationOverview } from "../devl/money";
import { buttonVariants } from "../ui/button";
import { CompanyAvatar } from "./company-avatar";
import { PageHeading } from "./page-heading";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const percentFormat = new Intl.NumberFormat(undefined, { style: "percent" });
const stageCovers: Record<string, string> = {
  saved: "bg-accent",
  applied: "bg-info/15",
  interview: "bg-warning/15",
  offer: "bg-success/15",
  rejected: "bg-destructive/10",
  ghosted: "bg-chart-2/15",
  archived: "bg-muted",
};

function Pipeline({ jobs }: { jobs: Job[] }) {
  const counts = new Map<string, number>(stages.map((stage) => [stage, 0]));
  for (const job of jobs)
    counts.set(job.status, (counts.get(job.status) ?? 0) + 1);

  const applied = counts.get("applied") ?? 0;
  const interviews = counts.get("interview") ?? 0;
  const offers = counts.get("offer") ?? 0;
  const ratios = [
    ["Applied / total jobs", applied, jobs.length],
    ["Interviews / applied", interviews, applied],
    ["Offers / interviews", offers, interviews],
  ] as const;

  return (
    <section
      aria-labelledby="pipeline-title"
      className="flex min-w-0 flex-col rounded-3xl border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="pipeline-title"
          className="text-lg font-semibold tracking-tight"
        >
          Current pipeline
        </h2>
        <span className="text-sm text-muted-foreground">
          <strong className="text-foreground tabular-nums">
            {jobs.length}
          </strong>{" "}
          total jobs
        </span>
      </div>
      <dl className="mt-4 grid flex-1 content-between gap-2.5">
        {Array.from(counts, ([stage, count]) => {
          const { icon: Icon, tone } = stageAppearance(stage);
          return (
            <div
              key={stage}
              className="grid grid-cols-[minmax(6rem,1fr)_minmax(3rem,1.3fr)_minmax(2ch,auto)] items-center gap-3 text-sm"
            >
              <dt className="flex min-w-0 items-center gap-2">
                <Icon className={cn("size-4 shrink-0", tone)} aria-hidden />
                <span className="wrap-anywhere">{stageName(stage)}</span>
              </dt>
              <dd className="col-span-2 grid grid-cols-subgrid items-center">
                <svg
                  aria-hidden
                  viewBox="0 0 100 6"
                  preserveAspectRatio="none"
                  className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                >
                  <rect
                    width={jobs.length ? (count / jobs.length) * 100 : 0}
                    height="6"
                    fill="currentColor"
                    className={tone}
                  />
                </svg>
                <span className="text-end font-medium tabular-nums">
                  {count}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <details className="mt-4 border-t pt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Current-stage ratios
        </summary>
        <dl className="mt-3 grid gap-2">
          {ratios.map(([label, numerator, denominator]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-3"
            >
              <dt>{label}</dt>
              <dd className="text-end font-medium tabular-nums">
                {denominator
                  ? percentFormat.format(numerator / denominator)
                  : "Not available"}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}

function RecentApplications({
  jobs,
  store,
}: {
  jobs: Job[];
  store: BoardStore;
}) {
  const recent = [...jobs]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5);
  const { data: directory } = useQuery({
    ...logoDirectoryOptions(store),
    enabled: recent.some((job) => job.emailDbCompanyId || job.contactId),
  });

  return (
    <section aria-labelledby="recent-title" className="min-w-0">
      <h2
        id="recent-title"
        className="mb-3 text-lg font-semibold tracking-tight"
      >
        Recent applications
      </h2>
      {recent.length === 0 ? (
        <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
          No applications yet.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {recent.map((job) => {
            const companyId =
              job.emailDbCompanyId ??
              (job.contactId &&
                directory?.contacts.find(
                  (contact) => contact.id === job.contactId,
                )?.companyId);
            const website = companyId
              ? directory?.companies.find((company) => company.id === companyId)
                  ?.website
              : undefined;
            const { icon: StageIcon, tone } = stageAppearance(job.status);
            return (
              <li key={job.id} className="min-w-0">
                <Link
                  to="/jobs"
                  search={{ selected: job.id }}
                  className="flex h-full flex-col rounded-3xl border bg-card p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring hover:border-foreground/30"
                >
                  <div
                    className={cn(
                      "flex flex-1 flex-col gap-5 rounded-[1.125rem] p-3.5 sm:p-4",
                      stageCovers[job.status] ?? "bg-muted",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CompanyAvatar
                        name={job.companyName}
                        website={website}
                        className="size-10 rounded-xl border border-border/60 text-sm"
                      />
                      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-card/85 px-2 py-1 text-xs font-medium">
                        <StageIcon
                          className={cn("size-3.5 shrink-0", tone)}
                          aria-hidden
                        />
                        <span className="wrap-anywhere">
                          {stageName(job.status)}
                        </span>
                      </span>
                    </div>
                    <div className="mt-auto grid gap-1">
                      <h3 className="text-base leading-snug font-semibold wrap-anywhere">
                        {job.title}
                      </h3>
                      <p className="text-sm wrap-anywhere">{job.companyName}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-muted-foreground">
                    <span>
                      Added{" "}
                      <time dateTime={new Date(job.createdAt).toISOString()}>
                        {dateFormat.format(job.createdAt)}
                      </time>
                    </span>
                    <ArrowUpRight
                      aria-hidden
                      className="size-4 shrink-0 text-foreground"
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function Dashboard() {
  const { store } = useWorkspace();
  const { data: jobs } = useSuspenseQuery(jobsOptions(store));
  return (
    <>
      <PageHeading
        title="Dashboard"
        action={
          <Link
            to="/jobs"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            View job board <ArrowRight size={16} aria-hidden />
          </Link>
        }
      />
      <div className="grid min-w-0 gap-5">
        <div className="grid min-w-0 gap-3 has-[details[open]]:items-start lg:grid-cols-[minmax(0,1.65fr)_minmax(18rem,1fr)]">
          <ApplicationOverview jobs={jobs} />
          <Pipeline jobs={jobs} />
        </div>
        <RecentApplications jobs={jobs} store={store} />
      </div>
    </>
  );
}
