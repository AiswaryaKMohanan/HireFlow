
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  RefreshCw,
  Search,
  Users,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

import ProtectedRoute from "../../components/providers/protectedRoute";
import Sidebar from "../../components/layout/sidebar";
import { getErrorMessage } from "../../lib/getErrorMessage";

import {
  getCandidates,
  createCandidate,
  updateCandidate,
  deleteCandidate,
  type Candidate,
  type CreateCandidateData,
  type UpdateCandidateData,
} from "../../services/candidateService";

const STAGES = [
  "registered",
  "screening",
  "shortlisted",
  "interview",
  "selected",
  "rejected",
];

const emptyForm = {
  fullName: "",
  email: "",
  phone: "",
  passportNo: "",
  jobProfile: "",
};

type CandidateFormValues = typeof emptyForm;

// Declared outside CandidatesPage so React keeps the same component between
// renders (otherwise inputs remount and lose focus on every keystroke).
function CandidateFormFields({
  values,
  onChange,
}: {
  values: CandidateFormValues;
  onChange: (field: keyof CandidateFormValues, value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Full Name *
        </label>
        <input
          required
          value={values.fullName}
          onChange={(e) =>
            onChange("fullName", e.target.value)
          }
          placeholder="Enter full name"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Email
        </label>
        <input
          type="email"
          value={values.email}
          onChange={(e) =>
            onChange("email", e.target.value)
          }
          placeholder="candidate@example.com"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Phone
        </label>
        <input
          value={values.phone}
          onChange={(e) =>
            onChange("phone", e.target.value)
          }
          placeholder="Enter phone number"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Passport Number
        </label>
        <input
          value={values.passportNo}
          onChange={(e) =>
            onChange("passportNo", e.target.value)
          }
          placeholder="Enter passport number"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Job Profile
        </label>
        <input
          value={values.jobProfile}
          onChange={(e) =>
            onChange("jobProfile", e.target.value)
          }
          placeholder="e.g. Frontend Developer"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>
    </div>
  );
}

async function fetchCandidateList(): Promise<Candidate[]> {
  const response = await getCandidates();

  const list =
    response?.data?.candidates ??
    response?.data ??
    response?.candidates ??
    [];

  return Array.isArray(list) ? list : [];
}

function CandidatesPage() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const [editingCandidate, setEditingCandidate] =
    useState<Candidate | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingId, setDeletingId] = useState<number | null>(null);

  // State is only set in callbacks, after the request finishes,
  // so this is safe to call from useEffect.
  const loadCandidates = useCallback(
    () =>
      fetchCandidateList()
        .then(setCandidates)
        .catch((err: unknown) => {
          setError(getErrorMessage(err, "Failed to load candidates."));
        })
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  // Reload on demand. The first load doesn't need this: loading starts as true.
  const refreshCandidates = async () => {
    setLoading(true);
    setError("");
    await loadCandidates();
  };

  const filteredCandidates = useMemo(() => {
    const query = search.toLowerCase().trim();

    if (!query) return candidates;

    return candidates.filter((candidate) =>
      [
        candidate.fullName,
        candidate.email,
        candidate.phone,
        candidate.jobProfile,
        candidate.stage,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [candidates, search]);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      setCreating(true);
      setError("");

      const payload: CreateCandidateData = {
        fullName: form.fullName.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        passportNo: form.passportNo.trim() || undefined,
        jobProfile: form.jobProfile.trim() || undefined,
      };

      await createCandidate(payload);

      setSuccess("Candidate created successfully.");
      setForm(emptyForm);
      setShowCreate(false);

      await refreshCandidates();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to create candidate."));
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (candidate: Candidate) => {
    setEditingCandidate(candidate);

    setEditForm({
      fullName: candidate.fullName || "",
      email: candidate.email || "",
      phone: candidate.phone || "",
      passportNo: candidate.passportNo || "",
      jobProfile: candidate.jobProfile || "",
    });
  };

  const handleEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!editingCandidate) return;

    try {
      setSavingEdit(true);
      setError("");

      const payload: UpdateCandidateData = {
        fullName: editForm.fullName.trim(),
        email: editForm.email.trim() || undefined,
        phone: editForm.phone.trim() || undefined,
        passportNo: editForm.passportNo.trim() || undefined,
        jobProfile: editForm.jobProfile.trim() || undefined,
      };

      await updateCandidate(editingCandidate.id, payload);

      setSuccess("Candidate updated successfully.");
      setEditingCandidate(null);

      await refreshCandidates();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to update candidate."));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStageChange = async (
    candidate: Candidate,
    stage: string
  ) => {
    try {
      setError("");

      await updateCandidate(candidate.id, { stage });

      setSuccess("Candidate stage updated.");
      await refreshCandidates();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to update stage."));
    }
  };

  const handleDelete = async (id: number) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this candidate?"
    );

    if (!confirmed) return;

    try {
      setDeletingId(id);
      setError("");

      await deleteCandidate(id);

      setSuccess("Candidate deleted successfully.");
      await refreshCandidates();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to delete candidate."));
    } finally {
      setDeletingId(null);
    }
  };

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

  useEffect(() => {
    if (!success) return;

    const timeout = window.setTimeout(() => setSuccess(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [success]);

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar />

        <main className="min-w-0 flex-1 p-6 lg:p-8">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Candidates
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage your recruitment candidates.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => void refreshCandidates()}
                className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-100"
              >
                <RefreshCw size={16} />
                Refresh
              </button>

              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Add Candidate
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

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">
                    Total Candidates
                  </p>
                  <p className="mt-2 text-2xl font-bold text-gray-900">
                    {candidates.length}
                  </p>
                </div>
                <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
                  <Users size={22} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">
                Registered Candidates
              </p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {candidates.filter((c) => c.stage === "registered").length}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white">
            <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
              <h2 className="font-semibold text-gray-900">
                Candidate List
              </h2>

              <div className="relative w-full sm:w-72">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search candidates..."
                  className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {loading ? (
              <div className="p-10 text-center text-sm text-gray-500">
                Loading candidates...
              </div>
            ) : filteredCandidates.length === 0 ? (
              <div className="p-10 text-center">
                <Users className="mx-auto mb-3 text-gray-300" size={36} />
                <p className="font-medium text-gray-900">
                  No candidates found
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  Add a candidate to get started.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-5 py-3">Candidate</th>
                      <th className="px-5 py-3">Phone</th>
                      <th className="px-5 py-3">Job Profile</th>
                      <th className="px-5 py-3">Stage</th>
                      <th className="px-5 py-3">Created</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {filteredCandidates.map((candidate) => (
                      <tr key={candidate.id} className="hover:bg-gray-50">
                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">
                            {candidate.fullName}
                          </p>
                          <p className="text-xs text-gray-500">
                            {candidate.email || "No email"}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {candidate.phone || "—"}
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {candidate.jobProfile || "—"}
                        </td>

                        <td className="px-5 py-4">
                          <select
                            value={candidate.stage}
                            onChange={(e) =>
                              handleStageChange(candidate, e.target.value)
                            }
                            className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs capitalize text-gray-900 outline-none"
                          >
                            {!STAGES.includes(candidate.stage) && (
                              <option value={candidate.stage}>
                                {candidate.stage}
                              </option>
                            )}
                            {STAGES.map((stage) => (
                              <option key={stage} value={stage}>
                                {stage}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-5 py-4 text-gray-500">
                          {candidate.createdAt
                            ? new Date(candidate.createdAt).toLocaleDateString()
                            : "—"}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEdit(candidate)}
                              title="Edit candidate"
                              className="rounded-md p-2 text-blue-600 hover:bg-blue-50"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              onClick={() => handleDelete(candidate.id)}
                              disabled={deletingId === candidate.id}
                              title="Delete candidate"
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
            <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">
                  Add Candidate
                </h2>
                <button onClick={() => setShowCreate(false)}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreate}>
                <CandidateFormFields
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
                    {creating ? "Saving..." : "Create Candidate"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {editingCandidate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">
                  Edit Candidate
                </h2>
                <button onClick={() => setEditingCandidate(null)}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleEdit}>
                <CandidateFormFields
                  values={editForm}
                  onChange={(field, value) => updateFormField(field, value, true)}
                />

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingCandidate(null)}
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

export default CandidatesPage;
