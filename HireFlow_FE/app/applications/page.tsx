
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  RefreshCw,
  Search,
  Pencil,
  Trash2,
  X,
  BriefcaseBusiness,
  Users,
  FileText,
} from "lucide-react";

import ProtectedRoute from "../../components/providers/protectedRoute";
import Sidebar from "../../components/layout/sidebar";
import { getErrorMessage } from "../../lib/getErrorMessage";

import {
  Application,
  getApplications,
  createApplication,
  updateApplication,
  deleteApplication,
} from "../../services/applicationService";

import { getCandidates, Candidate } from "../../services/candidateService";
import { getJobs, Job } from "../../services/jobService";

const STATUSES = [
  "applied",
  "screening",
  "shortlisted",
  "interview",
  "offered",
  "hired",
  "rejected",
];

// The API may return the list directly in `data` or nested under a key
// (e.g. `data.jobs`), so accept both shapes and always return an array.
function toList<T>(response: unknown, key: string): T[] {
  const res = response as Record<string, unknown> | undefined;
  const data = res?.data as Record<string, unknown> | unknown[] | undefined;

  const list =
    (data && !Array.isArray(data) ? data[key] : undefined) ??
    data ??
    res?.[key] ??
    [];

  return Array.isArray(list) ? (list as T[]) : [];
}

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [error, setError] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingApplication, setEditingApplication] =
    useState<Application | null>(null);

  const [candidateId, setCandidateId] = useState("");
  const [jobId, setJobId] = useState("");
  const [status, setStatus] = useState("applied");
  const [notes, setNotes] = useState("");

  // State is only set inside the promise callbacks (never synchronously),
  // so this is safe to call from useEffect.
  const loadData = useCallback(
    () =>
      Promise.all([getApplications(), getCandidates(), getJobs()])
        .then(([applicationResponse, candidateResponse, jobResponse]) => {
          setApplications(toList<Application>(applicationResponse, "applications"));
          setCandidates(toList<Candidate>(candidateResponse, "candidates"));
          setJobs(toList<Job>(jobResponse, "jobs"));
        })
        .catch((err: unknown) => {
          console.error("Error loading applications:", err);
          setError(getErrorMessage(err, "Unable to load application data."));
        })
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Reload on demand. The first load doesn't need this: loading starts as true.
  const refreshData = async () => {
    setLoading(true);
    setError("");
    await loadData();
  };

  const resetForm = () => {
    setCandidateId("");
    setJobId("");
    setStatus("applied");
    setNotes("");
    setEditingApplication(null);
    setError("");
  };

  const openAddModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (application: Application) => {
    setEditingApplication(application);
    setCandidateId(String(application.candidateId));
    setJobId(String(application.jobId));
    setStatus(application.status);
    setNotes(application.notes || "");
    setError("");
    setShowModal(true);
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      setSaving(true);
      setError("");

      if (editingApplication) {
        await updateApplication(editingApplication.id, {
          status,
          notes: notes.trim() || null,
        });
      } else {
        if (!candidateId || !jobId) {
          setError("Please select a candidate and a job.");
          return;
        }

        await createApplication({
          candidateId: Number(candidateId),
          jobId: Number(jobId),
          notes: notes.trim() || undefined,
        });
      }

      setShowModal(false);
      resetForm();
      await refreshData();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Unable to save application."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this application?"
    );

    if (!confirmed) return;

    try {
      setError("");
      await deleteApplication(id);
      await refreshData();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Unable to delete application."));
    }
  };

  const filteredApplications = applications.filter((application) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      application.candidate?.fullName?.toLowerCase().includes(searchText) ||
      application.job?.title?.toLowerCase().includes(searchText) ||
      String(application.id).includes(searchText);

    const matchesStatus =
      statusFilter === "all" ||
      application.status.toLowerCase() === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const getStatusStyle = (value: string) => {
    switch (value.toLowerCase()) {
      case "hired":
        return "bg-green-100 text-green-700";
      case "rejected":
        return "bg-red-100 text-red-700";
      case "interview":
        return "bg-purple-100 text-purple-700";
      case "shortlisted":
        return "bg-blue-100 text-blue-700";
      case "offered":
        return "bg-emerald-100 text-emerald-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const totalApplications = applications.length;
  const hiredApplications = applications.filter(
    (item) => item.status.toLowerCase() === "hired"
  ).length;
  const activeApplications = applications.filter(
    (item) =>
      !["hired", "rejected"].includes(item.status.toLowerCase())
  ).length;

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar />

        <main className="min-w-0 flex-1 p-6 lg:p-8">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Application Management
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Track and manage candidate applications.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={refreshData}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              >
                <RefreshCw size={16} />
                Refresh
              </button>

              <button
                onClick={openAddModal}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Plus size={18} />
                Add Application
              </button>
            </div>
          </div>

          {error && !showModal && (
            <div className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">Total Applications</p>
                <FileText className="text-blue-600" size={22} />
              </div>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {totalApplications}
              </p>
            </div>

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">Active Applications</p>
                <BriefcaseBusiness className="text-orange-500" size={22} />
              </div>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {activeApplications}
              </p>
            </div>

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">Hired</p>
                <Users className="text-green-600" size={22} />
              </div>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {hiredApplications}
              </p>
            </div>
          </div>

          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search candidate, job or application ID..."
                className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-blue-500"
            >
              <option value="all">All statuses</option>
              {STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item.charAt(0).toUpperCase() + item.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
            {loading ? (
              <div className="p-10 text-center text-sm text-gray-500">
                Loading applications...
              </div>
            ) : filteredApplications.length === 0 ? (
              <div className="p-10 text-center">
                <FileText className="mx-auto mb-3 text-gray-400" size={35} />
                <p className="font-medium text-gray-700">
                  No applications found
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  Add an application to get started.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-5 py-4">ID</th>
                      <th className="px-5 py-4">Candidate</th>
                      <th className="px-5 py-4">Job</th>
                      <th className="px-5 py-4">Applied Date</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4">Notes</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {filteredApplications.map((application) => (
                      <tr key={application.id} className="hover:bg-gray-50">
                        <td className="px-5 py-4 font-medium text-gray-700">
                          #{application.id}
                        </td>

                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">
                            {application.candidate?.fullName || "Unknown"}
                          </p>
                          <p className="text-xs text-gray-500">
                            {application.candidate?.email || "No email"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">
                            {application.job?.title || "Unknown"}
                          </p>
                          <p className="text-xs text-gray-500">
                            {application.job?.location || "Location not specified"}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                          {new Date(application.appliedAt).toLocaleDateString()}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${getStatusStyle(application.status)}`}
                          >
                            {application.status}
                          </span>
                        </td>

                        <td className="max-w-48 truncate px-5 py-4 text-gray-600">
                          {application.notes || "-"}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEditModal(application)}
                              title="Edit application"
                              className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() => handleDelete(application.id)}
                              title="Delete application"
                              className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {showModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
                <div className="mb-6 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-gray-900">
                    {editingApplication
                      ? "Edit Application"
                      : "Add Application"}
                  </h2>

                  <button
                    onClick={() => {
                      setShowModal(false);
                      resetForm();
                    }}
                    className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                  >
                    <X size={20} />
                  </button>
                </div>

                {error && (
                  <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {!editingApplication && (
                    <>
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-gray-700">
                          Candidate *
                        </label>
                        <select
                          required
                          value={candidateId}
                          onChange={(e) => setCandidateId(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                        >
                          <option value="">Select candidate</option>
                          {candidates.map((candidate) => (
                            <option
                              key={candidate.id}
                              value={candidate.id}
                            >
                              {candidate.fullName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-gray-700">
                          Job *
                        </label>
                        <select
                          required
                          value={jobId}
                          onChange={(e) => setJobId(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                        >
                          <option value="">Select open job</option>
                          {jobs
                            .filter((job) => job.status.toLowerCase() === "open")
                            .map((job) => (
                              <option key={job.id} value={job.id}>
                                {job.title}
                              </option>
                            ))}
                        </select>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                      Application Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                    >
                      {STATUSES.map((item) => (
                        <option key={item} value={item}>
                          {item.charAt(0).toUpperCase() + item.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                      Notes
                    </label>
                    <textarea
                      rows={4}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Add application notes..."
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowModal(false);
                        resetForm();
                      }}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {saving
                        ? "Saving..."
                        : editingApplication
                          ? "Save Changes"
                          : "Create Application"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}
