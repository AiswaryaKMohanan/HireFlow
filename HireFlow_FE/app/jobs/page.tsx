
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  RefreshCw,
  Search,
  BriefcaseBusiness,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

import ProtectedRoute from "../../components/providers/protectedRoute";
import Sidebar from "../../components/layout/sidebar";
import { getErrorMessage } from "../../lib/getErrorMessage";
import { useAuth } from "../../context/authContext";

import {
  getJobs,
  createJob,
  updateJob,
  deleteJob,
  type Job,
  type CreateJobData,
  type UpdateJobData,
} from "../../services/jobService";

const STATUSES = ["open", "closed", "on_hold"];

const EMPLOYMENT_TYPES = [
  "Full-time",
  "Part-time",
  "Contract",
  "Temporary",
  "Internship",
];

const emptyForm = {
  title: "",
  description: "",
  department: "",
  location: "",
  employmentType: "",
  salaryMin: "",
  salaryMax: "",
};

type JobFormValues = typeof emptyForm;

// Declared outside JobsPage so React keeps the same component between
// renders (otherwise inputs remount and lose focus on every keystroke).
function JobFormFields({
  values,
  onChange,
}: {
  values: JobFormValues;
  onChange: (field: keyof JobFormValues, value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Job Title *
        </label>
        <input
          required
          value={values.title}
          onChange={(e) => onChange("title", e.target.value)}
          placeholder="e.g. Frontend Developer"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Description *
        </label>
        <textarea
          required
          rows={4}
          value={values.description}
          onChange={(e) =>
            onChange("description", e.target.value)
          }
          placeholder="Describe the job responsibilities and requirements"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Department
        </label>
        <input
          value={values.department}
          onChange={(e) =>
            onChange("department", e.target.value)
          }
          placeholder="e.g. Engineering"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Location
        </label>
        <input
          value={values.location}
          onChange={(e) =>
            onChange("location", e.target.value)
          }
          placeholder="e.g. Dubai, UAE"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Employment Type
        </label>
        <select
          value={values.employmentType}
          onChange={(e) =>
            onChange("employmentType", e.target.value)
          }
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        >
          <option value="">Select type</option>
          {EMPLOYMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Minimum Salary
        </label>
        <input
          type="number"
          min="0"
          step="0.01"
          value={values.salaryMin}
          onChange={(e) =>
            onChange("salaryMin", e.target.value)
          }
          placeholder="e.g. 5000"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Maximum Salary
        </label>
        <input
          type="number"
          min="0"
          step="0.01"
          value={values.salaryMax}
          onChange={(e) =>
            onChange("salaryMax", e.target.value)
          }
          placeholder="e.g. 10000"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
      </div>
    </div>
  );
}

async function fetchJobList(): Promise<Job[]> {
  const response = await getJobs();

  const list =
    response?.data?.jobs ??
    response?.data ??
    response?.jobs ??
    [];

  return Array.isArray(list) ? list : [];
}

function JobsPage() {
  const { user } = useAuth();

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingId, setDeletingId] = useState<number | null>(null);

  // State is only set in callbacks, after the request finishes,
  // so this is safe to call from useEffect.
  const loadJobs = useCallback(
    () =>
      fetchJobList()
        .then(setJobs)
        .catch((err: unknown) => {
          setError(getErrorMessage(err, "Failed to load jobs."));
        })
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  // Reload on demand. The first load doesn't need this: loading starts as true.
  const refreshJobs = async () => {
    setLoading(true);
    setError("");
    await loadJobs();
  };

  useEffect(() => {
    if (!success) return;

    const timeout = window.setTimeout(() => setSuccess(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [success]);

  const filteredJobs = useMemo(() => {
    const query = search.toLowerCase().trim();

    return jobs.filter((job) => {
      const matchesSearch =
        !query ||
        [
          job.title,
          job.description,
          job.department,
          job.location,
          job.employmentType,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));

      const matchesStatus =
        statusFilter === "all" || job.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [jobs, search, statusFilter]);

  const updateFormField = (
    field: keyof typeof emptyForm,
    value: string,
    isEdit = false
  ) => {
    if (isEdit) {
      setEditForm((prev) => ({ ...prev, [field]: value }));
    } else {
      setForm((prev) => ({ ...prev, [field]: value }));
    }
  };

  const preparePayload = (
    values: typeof emptyForm
  ): Omit<CreateJobData, "recruiterId"> => ({
    title: values.title.trim(),
    description: values.description.trim(),
    department: values.department.trim() || undefined,
    location: values.location.trim() || undefined,
    employmentType: values.employmentType || undefined,
    salaryMin: values.salaryMin === "" ? null : Number(values.salaryMin),
    salaryMax: values.salaryMax === "" ? null : Number(values.salaryMax),
  });

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!user?.id) {
      setError("Unable to identify the logged-in recruiter.");
      return;
    }

    if (
      form.salaryMin !== "" &&
      form.salaryMax !== "" &&
      Number(form.salaryMin) > Number(form.salaryMax)
    ) {
      setError("Minimum salary cannot exceed maximum salary.");
      return;
    }

    try {
      setCreating(true);
      setError("");

      const payload: CreateJobData = {
        ...preparePayload(form),
        recruiterId: user.id,
      };

      await createJob(payload);

      setSuccess("Job created successfully.");
      setForm(emptyForm);
      setShowCreate(false);

      await refreshJobs();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to create job."));
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (job: Job) => {
    setEditingJob(job);

    setEditForm({
      title: job.title || "",
      description: job.description || "",
      department: job.department || "",
      location: job.location || "",
      employmentType: job.employmentType || "",
      salaryMin: job.salaryMin?.toString() ?? "",
      salaryMax: job.salaryMax?.toString() ?? "",
    });
  };

  const handleEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!editingJob) return;

    if (
      editForm.salaryMin !== "" &&
      editForm.salaryMax !== "" &&
      Number(editForm.salaryMin) > Number(editForm.salaryMax)
    ) {
      setError("Minimum salary cannot exceed maximum salary.");
      return;
    }

    try {
      setSavingEdit(true);
      setError("");

      const payload: UpdateJobData = preparePayload(editForm);

      await updateJob(editingJob.id, payload);

      setSuccess("Job updated successfully.");
      setEditingJob(null);

      await refreshJobs();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to update job."));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStatusChange = async (job: Job, status: string) => {
    try {
      setError("");

      await updateJob(job.id, { status });

      setSuccess("Job status updated.");
      await refreshJobs();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to update status."));
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Are you sure you want to delete this job?")) {
      return;
    }

    try {
      setDeletingId(id);
      setError("");

      await deleteJob(id);

      setSuccess("Job deleted successfully.");
      await refreshJobs();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to delete job."));
    } finally {
      setDeletingId(null);
    }
  };

  const statusLabel = (status: string) =>
    status.replace("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());

  const formatSalary = (value: Job["salaryMin"]) => {
    if (value === null || value === undefined) return null;

    return Number(value).toLocaleString();
  };

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar />

        <main className="min-w-0 flex-1 p-6 lg:p-8">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Jobs</h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage your recruitment job openings.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => void refreshJobs()}
                className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              >
                <RefreshCw size={16} />
                Refresh
              </button>

              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Add Job
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
              {success}
            </div>
          )}

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">Total Jobs</p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {jobs.length}
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">Open Jobs</p>
              <p className="mt-2 text-2xl font-bold text-green-600">
                {jobs.filter((job) => job.status === "open").length}
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">Closed Jobs</p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {jobs.filter((job) => job.status === "closed").length}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white">
            <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-5 lg:flex-row lg:items-center">
              <h2 className="font-semibold text-gray-900">Job List</h2>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search jobs..."
                    className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm text-gray-900 outline-none focus:border-blue-500 sm:w-64"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="all">All statuses</option>
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel(status)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-10 text-center text-sm text-gray-500">
                Loading jobs...
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="p-10 text-center">
                <BriefcaseBusiness
                  className="mx-auto mb-3 text-gray-300"
                  size={36}
                />
                <p className="font-medium text-gray-700">No jobs found</p>
                <p className="mt-1 text-sm text-gray-500">
                  Add a job to get started.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-5 py-3">Job</th>
                      <th className="px-5 py-3">Location</th>
                      <th className="px-5 py-3">Employment</th>
                      <th className="px-5 py-3">Salary Range</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {filteredJobs.map((job) => (
                      <tr key={job.id} className="hover:bg-gray-50">
                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">
                            {job.title}
                          </p>
                          <p className="text-xs text-gray-500">
                            {job.department || "No department"}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {job.location || "—"}
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {job.employmentType || "—"}
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {formatSalary(job.salaryMin) ||
                          formatSalary(job.salaryMax)
                            ? `AED ${formatSalary(job.salaryMin) ?? "—"} – ${formatSalary(job.salaryMax) ?? "—"}`
                            : "Not specified"}
                        </td>

                        <td className="px-5 py-4">
                          <select
                            value={job.status}
                            onChange={(e) =>
                              handleStatusChange(job, e.target.value)
                            }
                            className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs capitalize text-gray-900 outline-none"
                          >
                            {!STATUSES.includes(job.status) && (
                              <option value={job.status}>
                                {statusLabel(job.status)}
                              </option>
                            )}
                            {STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {statusLabel(status)}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEdit(job)}
                              title="Edit job"
                              className="rounded-md p-2 text-blue-600 hover:bg-blue-50"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              onClick={() => handleDelete(job.id)}
                              disabled={deletingId === job.id}
                              title="Delete job"
                              className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 size={16} />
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
        </main>

        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">
                  Add Job
                </h2>
                <button onClick={() => setShowCreate(false)}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreate}>
                <JobFormFields
                  values={form}
                  onChange={(field, value) => updateFormField(field, value)}
                />

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {creating ? "Saving..." : "Create Job"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {editingJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">
                  Edit Job
                </h2>
                <button onClick={() => setEditingJob(null)}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleEdit}>
                <JobFormFields
                  values={editForm}
                  onChange={(field, value) => updateFormField(field, value, true)}
                />

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingJob(null)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingEdit ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

export default JobsPage;
