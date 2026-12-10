
"use client";

import Sidebar from "../../components/layout/sidebar";



import ProtectedRoute from "../../components/providers/protectedRoute";
import { useAuth } from "../../context/authContext";

import {
  Users,
  BriefcaseBusiness,
  FileText,
  UserPlus,
  Plus,
  ArrowUpRight,
} from "lucide-react";

const stats = [
  {
    title: "Total Candidates",
    value: "0",
    description: "Registered candidates",
    icon: Users,
    color: "bg-blue-100 text-blue-600",
  },
  {
    title: "Active Jobs",
    value: "0",
    description: "Currently open positions",
    icon: BriefcaseBusiness,
    color: "bg-green-100 text-green-600",
  },
  {
    title: "Applications",
    value: "0",
    description: "Total applications received",
    icon: FileText,
    color: "bg-purple-100 text-purple-600",
  },
  {
    title: "Recruiters",
    value: "0",
    description: "Active team members",
    icon: UserPlus,
    color: "bg-orange-100 text-orange-600",
  },
];

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-gray-50">

        {/* Sidebar */}
        <Sidebar />

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-8">

          {/* Header */}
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

            <div className="rounded-lg border bg-white px-4 py-2">
              <p className="text-sm font-medium text-gray-700">
                {user?.role?.toUpperCase()}
              </p>
            </div>
          </div>

          {/* Statistics Cards */}
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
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
                        {stat.value}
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

          {/* Quick Actions */}
          <div className="mt-8">
            <h2 className="mb-4 text-lg font-semibold text-gray-900">
              Quick Actions
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

              <a
                href="/candidates"
                className="flex items-center justify-between rounded-xl border bg-white p-5 transition hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-blue-100 p-3 text-blue-600">
                    <Users size={20} />
                  </div>

                  <div>
                    <p className="font-semibold text-gray-900">
                      Manage Candidates
                    </p>
                    <p className="text-xs text-gray-500">
                      View candidate profiles
                    </p>
                  </div>
                </div>

                <ArrowUpRight size={18} className="text-gray-400" />
              </a>

              <a
                href="/jobs"
                className="flex items-center justify-between rounded-xl border bg-white p-5 transition hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-green-100 p-3 text-green-600">
                    <BriefcaseBusiness size={20} />
                  </div>

                  <div>
                    <p className="font-semibold text-gray-900">
                      Manage Jobs
                    </p>
                    <p className="text-xs text-gray-500">
                      Create and manage jobs
                    </p>
                  </div>
                </div>

                <ArrowUpRight size={18} className="text-gray-400" />
              </a>

              <a
                href="/applications"
                className="flex items-center justify-between rounded-xl border bg-white p-5 transition hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-purple-100 p-3 text-purple-600">
                    <FileText size={20} />
                  </div>

                  <div>
                    <p className="font-semibold text-gray-900">
                      View Applications
                    </p>
                    <p className="text-xs text-gray-500">
                      Track candidate applications
                    </p>
                  </div>
                </div>

                <ArrowUpRight size={18} className="text-gray-400" />
              </a>

            </div>
          </div>

          {/* Recent Activity */}
          <div className="mt-8 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">
                Recent Activity
              </h2>

              <button className="flex items-center gap-2 text-sm font-medium text-blue-600">
                <Plus size={16} />
                Activity
              </button>
            </div>

            <div className="py-12 text-center">
              <FileText
                size={36}
                className="mx-auto text-gray-300"
              />

              <p className="mt-3 font-medium text-gray-700">
                No recent activity
              </p>

              <p className="mt-1 text-sm text-gray-500">
                Your recruitment activities will appear here.
              </p>
            </div>
          </div>

        </main>
      </div>
    </ProtectedRoute>
  );
}
