
import api from "./api";

export interface Job {
  id: number;
  title: string;
  description: string;
  department: string | null;
  location: string | null;
  employmentType: string | null;
  salaryMin: number | string | null;
  salaryMax: number | string | null;
  status: string;
  recruiterId: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateJobData {
  title: string;
  description: string;
  department?: string;
  location?: string;
  employmentType?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  recruiterId: number;
}

export interface UpdateJobData {
  title?: string;
  description?: string;
  department?: string;
  location?: string;
  employmentType?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  status?: string;
}

export const getJobs = async () => {
  const response = await api.get("/jobs");
  return response.data;
};

export const getJobById = async (id: number) => {
  const response = await api.get(`/jobs/${id}`);
  return response.data;
};

export const createJob = async (data: CreateJobData) => {
  const response = await api.post("/jobs", data);
  return response.data;
};

export const updateJob = async (id: number, data: UpdateJobData) => {
  const response = await api.put(`/jobs/${id}`, data);
  return response.data;
};

export const deleteJob = async (id: number) => {
  const response = await api.delete(`/jobs/${id}`);
  return response.data;
};
