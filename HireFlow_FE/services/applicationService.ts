
import api from "./api";

export interface Application {
  id: number;
  candidateId: number;
  jobId: number;
  status: string;
  notes: string | null;
  appliedAt: string;
  updatedAt: string;
  candidate: {
    id: number;
    fullName: string;
    email: string | null;
    phone: string | null;
  };
  job: {
    id: number;
    title: string;
    department: string | null;
    location: string | null;
    status: string;
  };
}

export interface CreateApplicationData {
  candidateId: number;
  jobId: number;
  notes?: string;
}

export interface UpdateApplicationData {
  status?: string;
  notes?: string | null;
}

export const getApplications = async () => {
  const response = await api.get("/applications");
  return response.data;
};

export const getApplicationById = async (id: number) => {
  const response = await api.get(`/applications/${id}`);
  return response.data;
};

export const createApplication = async (
  data: CreateApplicationData
) => {
  const response = await api.post("/applications", data);
  return response.data;
};

export const updateApplication = async (
  id: number,
  data: UpdateApplicationData
) => {
  const response = await api.put(`/applications/${id}`, data);
  return response.data;
};

export const deleteApplication = async (id: number) => {
  const response = await api.delete(`/applications/${id}`);
  return response.data;
};
