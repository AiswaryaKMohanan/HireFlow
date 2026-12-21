
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  RefreshCw,
  UserRound,
  Users,
  X,
  Pencil,
} from "lucide-react";

import ProtectedRoute from "../../components/providers/protectedRoute";
import Sidebar from "../../components/layout/sidebar";
import { useAuth } from "../../context/authContext";

import {
  getUsers,
  createUser,
  updateUser,
  activateUser,
  deactivateUser,
  type User,
  type CreateUserData,
  type UpdateUserData,
} from "../../services/userService";

async function loadUserList(): Promise<User[]> {
  const response = await getUsers();

  const userList =
    response?.data?.users ??
    response?.data ??
    response?.users ??
    response;

  if (!Array.isArray(userList)) {
    throw new Error("Unexpected users API response.");
  }

  return userList;
}

export default function UsersPage() {
  const { user } = useAuth();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // Create user form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [formData, setFormData] = useState<CreateUserData>({
    name: "",
    email: "",
    password: "",
    role: "recruiter",
  });

  // Edit user form state
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editData, setEditData] = useState<UpdateUserData>({
    name: "",
    email: "",
    role: "recruiter",
  });
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Fetch users
  const fetchUsers = useCallback(
    () =>
      loadUserList()
        .then(setUsers)
        .catch((err: unknown) => {
          console.error("Failed to fetch users:", err);
          setError("Unable to load users. Please try again.");
        })
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  // Refresh users
  const refreshUsers = async () => {
    setLoading(true);
    setError("");
    await fetchUsers();
  };

  // Activate / Deactivate user
  const handleStatusChange = async (selectedUser: User) => {
    try {
      setUpdatingId(selectedUser.id);
      setError("");

      if (selectedUser.active) {
        await deactivateUser(selectedUser.id);
      } else {
        await activateUser(selectedUser.id);
      }

      await refreshUsers();
    } catch (err: unknown) {
      console.error("Failed to update user:", err);
      setError("Unable to update user status. Please try again.");
    } finally {
      setUpdatingId(null);
    }
  };

  // Create user form handlers
  const handleFormChange = (
    field: keyof CreateUserData,
    value: string
  ) => {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleCreateUser = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setFormError("");
    setSuccessMessage("");

    if (formData.password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }

    try {
      setCreating(true);

      await createUser({
        ...formData,
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
      });

      setSuccessMessage("User created successfully!");

      setFormData({
        name: "",
        email: "",
        password: "",
        role: "recruiter",
      });

      setShowCreateForm(false);
      await refreshUsers();
    } catch (err: unknown) {
      console.error("Failed to create user:", err);

      const message =
        typeof err === "object" &&
        err !== null &&
        "response" in err
          ? (err as { response?: { data?: { message?: string } } })
              .response?.data?.message
          : undefined;

      setFormError(
        message || "Unable to create user. Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  const closeCreateForm = () => {
    if (creating) return;

    setShowCreateForm(false);
    setFormError("");

    setFormData({
      name: "",
      email: "",
      password: "",
      role: "recruiter",
    });
  };

  // Edit user form handlers
  const openEditForm = (selectedUser: User) => {
    setEditingUser(selectedUser);

    setEditData({
      name: selectedUser.name,
      email: selectedUser.email,
      role: selectedUser.role,
    });

    setEditError("");
    setSuccessMessage("");
  };

  const closeEditForm = () => {
    if (savingEdit) return;

    setEditingUser(null);
    setEditError("");
  };

  const handleEditUser = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!editingUser) return;

    if (!editData.name?.trim() || !editData.email?.trim()) {
      setEditError("Name and email are required.");
      return;
    }

    try {
      setSavingEdit(true);
      setEditError("");
      setSuccessMessage("");

      await updateUser(editingUser.id, {
        name: editData.name.trim(),
        email: editData.email.trim().toLowerCase(),
        role: editData.role,
      });

      setEditingUser(null);
      setSuccessMessage("User updated successfully!");

      await refreshUsers();
    } catch (err: unknown) {
      console.error("Failed to update user:", err);

      const message =
        typeof err === "object" &&
        err !== null &&
        "response" in err
          ? (err as { response?: { data?: { message?: string } } })
              .response?.data?.message
          : undefined;

      setEditError(
        message || "Unable to update user. Please try again."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar />

        <main className="min-w-0 flex-1 p-8">
          {/* Header */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                User Management
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage recruiters and system users.
              </p>
            </div>

            <button
              onClick={() => {
                setFormError("");
                setSuccessMessage("");
                setShowCreateForm(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus size={18} />
              Create User
            </button>
          </div>

          {/* Success message */}
          {successMessage && (
            <div className="mb-5 rounded-lg bg-green-50 p-3 text-sm text-green-700">
              {successMessage}
            </div>
          )}

          {/* Summary cards */}
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-blue-100 p-3 text-blue-600">
                  <Users size={22} />
                </div>

                <div>
                  <p className="text-sm text-gray-500">Total Users</p>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {users.length}
                  </h2>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-100 p-3 text-green-600">
                  <UserRound size={22} />
                </div>

                <div>
                  <p className="text-sm text-gray-500">Active Users</p>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {users.filter((item) => item.active).length}
                  </h2>
                </div>
              </div>
            </div>
          </div>

          {/* Users table */}
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900">
                All Users
              </h2>

              <button
                onClick={() => void refreshUsers()}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>

            {error && (
              <div className="m-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {loading ? (
              <div className="p-10 text-center text-gray-500">
                Loading users...
              </div>
            ) : users.length === 0 ? (
              <div className="p-10 text-center text-gray-500">
                No users found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-gray-500">
                    <tr>
                      <th className="px-6 py-4 font-medium">User</th>
                      <th className="px-6 py-4 font-medium">Role</th>
                      <th className="px-6 py-4 font-medium">Status</th>
                      <th className="px-6 py-4 text-right font-medium">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {users.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4">
                          <p className="font-medium text-gray-900">
                            {item.name}
                          </p>
                          <p className="mt-1 text-gray-500">
                            {item.email}
                          </p>
                        </td>

                        <td className="px-6 py-4">
                          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium capitalize text-blue-700">
                            {item.role}
                          </span>
                        </td>

                        <td className="px-6 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${
                              item.active
                                ? "bg-green-50 text-green-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {item.active ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openEditForm(item)}
                              className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <Pencil size={14} />
                              Edit
                            </button>

                            <button
                              onClick={() =>
                                void handleStatusChange(item)
                              }
                              disabled={
                                updatingId === item.id ||
                                item.id === user?.id
                              }
                              className={`rounded-lg px-3 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                                item.active
                                  ? "bg-red-50 text-red-600 hover:bg-red-100"
                                  : "bg-green-50 text-green-700 hover:bg-green-100"
                              }`}
                            >
                              {updatingId === item.id
                                ? "Updating..."
                                : item.active
                                  ? "Deactivate"
                                  : "Activate"}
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

        {/* Create User Modal */}
        {showCreateForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-200 p-5">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Create New User
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Add a recruiter or administrator.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeCreateForm}
                  disabled={creating}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                  aria-label="Close"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-4 p-5">
                {formError && (
                  <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-900">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(event) =>
                      handleFormChange("name", event.target.value)
                    }
                    placeholder="Enter full name"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-900">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(event) =>
                      handleFormChange("email", event.target.value)
                    }
                    placeholder="Enter email address"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-900">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={formData.password}
                    onChange={(event) =>
                      handleFormChange("password", event.target.value)
                    }
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-900">
                    User Role
                  </label>
                  <select
                    value={formData.role}
                    onChange={(event) =>
                      handleFormChange(
                        "role",
                        event.target.value as CreateUserData["role"]
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="recruiter">Recruiter</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>

                <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                  <button
                    type="button"
                    onClick={closeCreateForm}
                    disabled={creating}
                    className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {creating ? "Creating..." : "Create User"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {editingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-200 p-5">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Edit User
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Update user information and role.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeEditForm}
                  disabled={savingEdit}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                  aria-label="Close"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleEditUser} className="space-y-4 p-5">
                {editError && (
                  <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {editError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-900">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editData.name ?? ""}
                    onChange={(event) =>
                      setEditData((previous) => ({
                        ...previous,
                        name: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-900">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={editData.email ?? ""}
                    onChange={(event) =>
                      setEditData((previous) => ({
                        ...previous,
                        email: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-900">
                    User Role
                  </label>
                  <select
                    value={editData.role ?? "recruiter"}
                    onChange={(event) =>
                      setEditData((previous) => ({
                        ...previous,
                        role: event.target.value as User["role"],
                      }))
                    }
                    disabled={editingUser.id === user?.id}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                  >
                    <option value="recruiter">Recruiter</option>
                    <option value="admin">Administrator</option>
                  </select>

                  {editingUser.id === user?.id && (
                    <p className="mt-1 text-xs text-gray-500">
                      You cannot change your own role.
                    </p>
                  )}
                </div>

                <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                  <button
                    type="button"
                    onClick={closeEditForm}
                    disabled={savingEdit}
                    className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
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
