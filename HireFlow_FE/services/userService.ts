
import api from "./api";

export interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "recruiter";
  active: boolean;
  createdAt?: string;
}

export interface CreateUserData {
  name: string;
  email: string;
  password: string;
  role: "admin" | "recruiter";
}

export interface UpdateUserData {
  name?: string;
  email?: string;
  role?: "admin" | "recruiter";
  active?: boolean;
}

export const getUsers = async () => {
  const response = await api.get("/users");
  return response.data;
};

export const getUserById = async (id: number) => {
  const response = await api.get(`/users/${id}`);
  return response.data;
};

export const createUser = async (data: CreateUserData) => {
  const response = await api.post("/users", data);
  return response.data;
};

export const updateUser = async (
  id: number,
  data: UpdateUserData
) => {
  const response = await api.put(`/users/${id}`, data);
  return response.data;
};

export const activateUser = async (id: number) => {
  const response = await api.patch(`/users/${id}/activate`);
  return response.data;
};

export const deactivateUser = async (id: number) => {
  const response = await api.patch(`/users/${id}/deactivate`);
  return response.data;
};
