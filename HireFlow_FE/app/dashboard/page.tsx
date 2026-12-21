
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import Sidebar from "../../components/layout/sidebar";
import ProtectedRoute from "../../components/providers/protectedRoute";
import { useAuth } from "../../context/authContext";
import { getErrorMessage } from "../../lib/getErrorMessage";
import { toList } from "../../lib/toList";

import {
  Users,
  BriefcaseBusiness,
  FileText,
  UserPlus,
  ArrowUpRight,
  RefreshCw,
} from "lucide-react";

import { getCandidates, type Candidate } from "../../services/candidateService";
import { getJobs, type Job } from "../../services/jobService";
import { getApplications } from "../../services/applicationService";
import { getUsers, type User } from "../../services/userService";

interface DashboardStats {
  totalCandidates: number;
  activeJobs: number;
  totalApplications: number;
  activeRecruiters: number;
}

interface RecentApplication {
  id: number;
  status: string;
  appliedAt: string;
  candidate?: {
    fullName: string;
  };
  job?: {
    title: string;
  };
}

export default function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [stats, setStats] = useState<DashboardStats>({
    totalCandidates: 0,
    activeJobs: 0,
    totalApplications: 0,
    activeRecruiters: 0,
  });

  const [recentApplications, setRecentApplications] = useState<
    RecentApplication[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // State is only set inside the promise callbacks (never synchronously),
  // so this is safe to call from useEffect.
  const loadDashboard = useCallback(
    () =>
      Promise.all([
        getCandidates(),
        getJobs(),
        getApplications(),
        isAdmin ? getUsers() : Promise.resolve(null),
      ])
        .then(
          ([candidateResponse, jobResponse, applicationResponse, userResponse]) => {
            setError("");

            const candidates = toList<Candidate>(
              candidateResponse,
              "candidates"
            );

            const jobs = toList<Job>(jobResponse, "jobs");

            const applications = toList<RecentApplication>(
              applicationResponse,
              "applications"
            );

            const users = userResponse
              ? toList<User>(userResponse, "users")
              : [];

            setStats({
              totalCandidates: candidates.length,
              activeJobs: jobs.filter(
                (job) => job.status?.toLowerCase() === "open"
              ).length,
              totalApplications: applications.length,
              activeRecruiters: users.filter(
                (item) => item.role === "recruiter" && item.active === true
              ).length,
            });

            setRecentApplications(
              [...applications]
                .sort(
                  (a, b) =>
                    new Date(b.appliedAt).getTime() -
                    new Date(a.appliedAt).getTime()
                )
                .slice(0, 5)
            );
          }
        )
        .catch((err: unknown) => {
          console.error("Dashboard loading error:", err);
          setError(
            getErrorMessage(err, "Unable to load dashboard statistics.")
          );
        })
        .finally(() => setLoading(false)),
    [isAdmin]
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const refreshDashboard = async () => {
    setLoading(true);
    setError("");
    await loadDashboard();
  };

  const statCards = [
    {
      title: "Total Candidates",
      value: stats.totalCandidates,
      description: "Registered candidates",
      icon: Users,
      color: "bg-blue-100 text-blue-600",
    },
    {
      title: "Active Jobs",
      value: stats.activeJobs,
      description: "Currently open positions",
      icon: BriefcaseBusiness,
      color: "bg-green-100 text-green-600",
    },
    {
      title: "Applications",
      value: stats.totalApplications,
      description: "Total applications received",
      icon: FileText,
      color: "bg-purple-100 text-purple-600",
    },
    ...(isAdmin
      ? [
          {
            title: "Recruiters",
            value: stats.activeRecruiters,
            description: "Active team members",
            icon: UserPlus,
            color: "bg-orange-100 text-orange-600",
          },
        ]
      : []),
  ];

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar />

        <main className="min-w-0 flex-1 p-6 lg:p-8">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Dashboard
              </h1>

              <p className="mt-1 text-sm text-gray-500">
                Welcome back, {user?.name || "User"}!
                Here is your recruitment overview.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={refreshDashboard}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>

              <div className="rounded-lg border bg-white px-4 py-2">
                <p className="text-sm font-medium text-gray-900">
                  {user?.role?.toUpperCase()}
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((stat) => {
              const Icon = stat.icon;

              return (
                <div
                  key={stat.title}
                  className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-500">
                        {stat.title}
                      </p>

                      <h2 className="mt-3 text-3xl font-bold text-gray-900">
                        {loading ? "..." : stat.value}
                      </h2>
                    </div>

                    <div className={`rounded-xl p-3 ${stat.color}`}>
                      <Icon size={24} />
                    </div>
                  </div>

                  <p className="mt-4 text-xs text-gray-500">
                    {stat.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-8">
            <h2 className="mb-4 text-lg font-semibold text-gray-900">
              Quick Actions
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  href: "/candidates",
                  title: "Manage Candidates",
                  description: "View candidate profiles",
                  icon: Users,
                  color: "bg-blue-100 text-blue-600",
                },
                {
                  href: "/jobs",
                  title: "Manage Jobs",
                  description: "Create and manage jobs",
                  icon: BriefcaseBusiness,
                  color: "bg-green-100 text-green-600",
                },
                {
                  href: "/applications",
                  title: "View Applications",
                  description: "Track candidate applications",
                  icon: FileText,
                  color: "bg-purple-100 text-purple-600",
                },
              ].map((action) => {
                const Icon = action.icon;

                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    className="flex items-center justify-between rounded-xl border bg-white p-5 transition hover:shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`rounded-lg p-3 ${action.color}`}>
                        <Icon size={20} />
                      </div>

                      <div>
                        <p className="font-semibold text-gray-900">
                          {action.title}
                        </p>
                        <p className="text-xs text-gray-500">
                          {action.description}
                        </p>
                      </div>
                    </div>

                    <ArrowUpRight size={18} className="text-gray-400" />
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-8 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Recent Applications
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Latest candidate applications.
                </p>
              </div>

              <Link
                href="/applications"
                className="text-sm font-medium text-blue-600 hover:text-blue-700"
              >
                View all
              </Link>
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-gray-500">
                Loading recent applications...
              </p>
            ) : recentApplications.length === 0 ? (
              <div className="py-10 text-center">
                <FileText
                  size={36}
                  className="mx-auto text-gray-300"
                />

                <p className="mt-3 font-medium text-gray-900">
                  No applications yet
                </p>

                <p className="mt-1 text-sm text-gray-500">
                  Applications will appear here when created.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {recentApplications.map((application) => (
                  <div
                    key={application.id}
                    className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-medium text-gray-900">
                        {application.candidate?.fullName ||
                          "Unknown candidate"}
                      </p>

                      <p className="mt-1 text-sm text-gray-500">
                        {application.job?.title || "Unknown job"}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium capitalize text-blue-700">
                        {application.status}
                      </span>

                      <span className="text-xs text-gray-500">
                        {new Date(
                          application.appliedAt
                        ).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}
