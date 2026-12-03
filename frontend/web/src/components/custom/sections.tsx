import { ApplicationOverview } from "../devl/money";
import NumberFlow from "@number-flow/react";
import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight } from "@keyline-icons/react/duotone";
import { jobsOptions, stageName } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { buttonVariants } from "../ui/button";
import { PageHeading } from "./page-heading";

export function Dashboard() {
  const { store } = useWorkspace();
  const { data: jobs } = useSuspenseQuery(jobsOptions(store));
  const recentJobs = [...jobs]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5);
  const count = (status: string) =>
    jobs.filter((job) => job.status === status).length;
  const applied = count("applied"),
    interview = count("interview"),
    offers = count("offer");
  const percent = (n: number, d: number) =>
    (d ? Math.round((n / d) * 100) : 0) + "%";
  const totals = [
    ["Total jobs", jobs.length],
    ["Applied", applied],
    ["Interviews", interview],
    ["Offers", offers],
  ] as const;
  const rates = [
    ["Applied rate", applied, jobs.length, "Applied / total jobs"],
    ["Interview rate", interview, applied, "Interviews / applied"],
    ["Offer rate", offers, interview, "Offers / interviews"],
  ] as const;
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
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals.map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-border bg-background-secondary-default p-5"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-2 text-3xl font-semibold tabular-nums">
              <NumberFlow value={value} />
            </dd>
          </div>
        ))}
      </dl>
      <ApplicationOverview jobs={jobs} />
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,1fr)]">
        <section className="rounded-2xl border border-border bg-background-secondary-default p-5">
          <h2 className="mb-4 text-lg font-semibold">Recent applications</h2>
          {jobs.length ? (
            <ul className="grid gap-1">
              {recentJobs.map((job) => (
                <li key={job.id}>
                  <Link
                    to="/jobs"
                    search={{ selected: job.id }}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <strong className="block wrap-anywhere">
                        {job.title}
                      </strong>
                      <span className="text-sm text-muted-foreground">
                        {job.companyName}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm">
                      {stageName(job.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>No applications yet.</p>
          )}
        </section>
        <section className="rounded-2xl border border-border bg-background-secondary-default p-5">
          <h2 className="text-lg font-semibold">Application rates</h2>
          <dl className="mt-4 grid gap-4">
            {rates.map(([label, n, d, formula]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-2"
              >
                <dt>
                  {label}
                  <span className="block text-xs text-muted-foreground">
                    {formula}
                  </span>
                </dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {percent(n, d)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
