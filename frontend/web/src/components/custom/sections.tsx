import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight } from "@keyline-icons/react/duotone";
import { jobsOptions } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { PageHeading } from "./page-heading";
import { AccountActions } from "./account-actions";

export function Profile() {
  const w = useWorkspace();
  return (
    <>
      <PageHeading title="Profile" />
      <section className="panel">
        <h2>
          {w.accountName ??
            (w.store.scope === "local" ? "Local demo" : "Account")}
        </h2>
        <p>
          {w.store.scope === "local"
            ? "Demo applications are stored in this browser, separately from your account."
            : w.accountName
              ? "Your personal application workspace."
              : w.authMessage}
        </p>
        <AccountActions />
      </section>
    </>
  );
}
export function Dashboard() {
  const w = useWorkspace();
  const { data } = useSuspenseQuery(jobsOptions(w.store));
  return (
    <>
      <PageHeading
        title="Dashboard"
        description="Your application pipeline at a glance."
      />
      <section className="panel">
        <h2>Pipeline overview</h2>
        {w.store.scope === "guest" ? (
          <>
            <p>Choose a workspace to see your application totals.</p>
            <AccountActions />
          </>
        ) : (
          <dl className="stats">
            {["Total", "Applied", "Interview", "Offer"].map((label) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {label === "Total"
                    ? data.length
                    : data.filter((j) => j.status === label.toLowerCase())
                        .length}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <Link to="/jobs" className="text-link">
          View job board <ArrowRight size={16} />
        </Link>
      </section>
    </>
  );
}
export function DeferredSection({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <>
      <PageHeading title={title} />
      <section className="panel">
        <h2>{title} is coming to this workspace</h2>
        <p>{description}</p>
        <Link className="text-link" to="/jobs">
          Open job board <ArrowRight size={16} />
        </Link>
      </section>
    </>
  );
}
