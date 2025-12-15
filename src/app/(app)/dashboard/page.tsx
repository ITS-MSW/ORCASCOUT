"use client";

import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  IconBriefcase,
  IconCheck,
  IconClock,
  IconSend,
  IconX,
  IconPlus,
  IconArrowRight,
} from "@tabler/icons-react";
import Link from "next/link";
import { motion } from "framer-motion";

const statusConfig: Record<
  string,
  { label: string; color: string; bgColor: string }
> = {
  saved: {
    label: "Saved",
    color: "text-slate-600 dark:text-slate-400",
    bgColor: "bg-slate-100 dark:bg-slate-800",
  },
  applied: {
    label: "Applied",
    color: "text-blue-600 dark:text-blue-400",
    bgColor: "bg-blue-100 dark:bg-blue-900/30",
  },
  interview: {
    label: "Interview",
    color: "text-amber-600 dark:text-amber-400",
    bgColor: "bg-amber-100 dark:bg-amber-900/30",
  },
  offer: {
    label: "Offer",
    color: "text-green-600 dark:text-green-400",
    bgColor: "bg-green-100 dark:bg-green-900/30",
  },
  rejected: {
    label: "Rejected",
    color: "text-red-600 dark:text-red-400",
    bgColor: "bg-red-100 dark:bg-red-900/30",
  },
  ghosted: {
    label: "Ghosted",
    color: "text-gray-600 dark:text-gray-400",
    bgColor: "bg-gray-100 dark:bg-gray-800",
  },
};

function StatCard({
  title,
  value,
  icon: Icon,
  color,
  delay,
}: {
  title: string;
  value: number;
  icon: React.ElementType;
  color: string;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
    >
      <Card className="relative overflow-hidden border-none bg-linear-to-br from-background to-muted/30 p-6 backdrop-blur-sm">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="mt-2 text-3xl font-bold">{value}</p>
          </div>
          <div className={`rounded-xl p-3 ${color}`}>
            <Icon className="h-6 w-6" />
          </div>
        </div>
        {/* Decorative gradient */}
        <div
          className={`absolute -bottom-4 -right-4 h-24 w-24 rounded-full opacity-10 blur-2xl ${color}`}
        />
      </Card>
    </motion.div>
  );
}

function RecentJobCard({
  job,
  delay,
}: {
  job: {
    _id: string;
    title: string;
    companyName: string;
    status: string;
    updatedAt: number;
  };
  delay: number;
}) {
  const config = statusConfig[job.status] || statusConfig.saved;
  const timeAgo = getTimeAgo(job.updatedAt);

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay }}
    >
      <Link href="/jobs">
        <Card className="group flex cursor-pointer items-center justify-between border-none bg-background/50 p-4 transition-all hover:bg-muted/50 hover:shadow-md">
          <div className="flex items-center gap-4">
            <div className={`rounded-lg p-2 ${config.bgColor}`}>
              <IconBriefcase className={`h-5 w-5 ${config.color}`} />
            </div>
            <div>
              <p className="font-medium">{job.title}</p>
              <p className="text-sm text-muted-foreground">{job.companyName}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className={config.bgColor}>
              <span className={config.color}>{config.label}</span>
            </Badge>
            <span className="text-xs text-muted-foreground">{timeAgo}</span>
            <IconArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </div>
        </Card>
      </Link>
    </motion.div>
  );
}

function getTimeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export default function DashboardPage() {
  const stats = useQuery(api.jobs.getStats);
  const recentJobs = useQuery(api.jobs.getRecent);
  const user = useQuery(api.users.getViewer);

  if (stats === undefined || recentJobs === undefined || user === undefined) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-6xl space-y-8 p-6 md:p-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
      >
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}! 👋
          </h1>
          <p className="mt-1 text-muted-foreground">
            Here's an overview of your job hunt progress.
          </p>
        </div>
        <Link href="/jobs">
          <Button size="lg" className="gap-2">
            <IconPlus className="h-5 w-5" />
            Add Job
          </Button>
        </Link>
      </motion.div>

      {/* Stats Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Jobs"
          value={stats.total}
          icon={IconBriefcase}
          color="bg-primary/10 text-primary"
          delay={0}
        />
        <StatCard
          title="Applied"
          value={stats.applied}
          icon={IconSend}
          color="bg-blue-500/10 text-blue-500"
          delay={0.1}
        />
        <StatCard
          title="Interviews"
          value={stats.interview}
          icon={IconClock}
          color="bg-amber-500/10 text-amber-500"
          delay={0.2}
        />
        <StatCard
          title="Offers"
          value={stats.offer}
          icon={IconCheck}
          color="bg-green-500/10 text-green-500"
          delay={0.3}
        />
      </div>

      {/* Recent Activity */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Recent Activity</h2>
          <Link
            href="/jobs"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            View all →
          </Link>
        </div>

        {recentJobs.length === 0 ? (
          <Card className="flex flex-col items-center justify-center border-dashed p-12 text-center">
            <IconBriefcase className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-medium">No jobs yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Start tracking your applications to see them here.
            </p>
            <Link href="/jobs" className="mt-4">
              <Button>
                <IconPlus className="mr-2 h-4 w-4" />
                Add Your First Job
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-3">
            {recentJobs.map((job, index) => (
              <RecentJobCard
                key={job._id}
                job={job}
                delay={0.1 + index * 0.05}
              />
            ))}
          </div>
        )}
      </div>

      {/* Quick Stats Summary */}
      {stats.total > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          <Card className="border-none bg-linear-to-r from-primary/5 via-primary/10 to-primary/5 p-6">
            <div className="flex flex-wrap items-center justify-center gap-6 text-center">
              <div>
                <p className="text-2xl font-bold text-primary">
                  {stats.total > 0
                    ? Math.round((stats.applied / stats.total) * 100)
                    : 0}
                  %
                </p>
                <p className="text-sm text-muted-foreground">Applied Rate</p>
              </div>
              <div className="h-8 w-px bg-border" />
              <div>
                <p className="text-2xl font-bold text-amber-500">
                  {stats.applied > 0
                    ? Math.round((stats.interview / stats.applied) * 100)
                    : 0}
                  %
                </p>
                <p className="text-sm text-muted-foreground">Interview Rate</p>
              </div>
              <div className="h-8 w-px bg-border" />
              <div>
                <p className="text-2xl font-bold text-green-500">
                  {stats.interview > 0
                    ? Math.round((stats.offer / stats.interview) * 100)
                    : 0}
                  %
                </p>
                <p className="text-sm text-muted-foreground">Offer Rate</p>
              </div>
            </div>
          </Card>
        </motion.div>
      )}
    </div>
  );
}
