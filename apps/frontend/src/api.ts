import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000"
});

export function setAuthToken(token: string) {
  api.defaults.headers.common.Authorization = `Bearer ${token}`;
}

export async function getConfig() {
  const { data } = await api.get("/config");
  return data;
}

export async function login(email: string, password: string) {
  const { data } = await api.post("/auth/login", { email, password });
  return data;
}

export async function register(email: string, password: string) {
  const { data } = await api.post("/auth/register", { email, password });
  return data;
}

export async function listEntities(entity: string) {
  const { data } = await api.get(`/api/${entity}`);
  return data.data as any[];
}

export async function createEntity(entity: string, payload: Record<string, unknown>) {
  const { data } = await api.post(`/api/${entity}`, payload);
  return data.data;
}

export async function deleteEntity(entity: string, id: number) {
  const { data } = await api.delete(`/api/${entity}/${id}`);
  return data;
}
