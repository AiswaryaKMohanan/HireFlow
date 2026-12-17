
import api from "./api";

export interface Candidate {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  passportNo: string | null;
  jobProfile: string | null;
  stage: string;
  recruiterId: number | null;
  createdAt: string;
}

export interface CreateCandidateData {
  fullName: string;
  email?: string;
  phone?: string;
  passportNo?: string;
  jobProfile?: string;
}

export interface UpdateCandidateData {
  fullName?: string;
  email?: string;
  phone?: string;
  passportNo?: string;
  jobProfile?: string;
  stage?: string;
}

export const getCandidates = async () => {
  const response = await api.get("/candidates");
  return response.data;
};

export const getCandidateById = async (id: number) => {
  const response = await api.get(`/candidates/${id}`);
  return response.data;
};

export const createCandidate = async (data: CreateCandidateData) => {
  const response = await api.post("/candidates", data);
  return response.data;
};

export const updateCandidate = async (
  id: number,
  data: UpdateCandidateData
) => {
  const response = await api.put(`/candidates/${id}`, data);
  return response.data;
};

export const deleteCandidate = async (id: number) => {
  const response = await api.delete(`/candidates/${id}`);
  return response.data;
};
