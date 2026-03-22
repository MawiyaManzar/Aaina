import axios from "axios";

// services/apiClient.ts
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

// Don't crash the whole frontend if the backend URL isn't configured;
// log a clear error instead so the UI can still render.
if (!API_BASE_URL) {
  console.error(
    "VITE_API_BASE_URL is not set. Backend API calls may fail; please add VITE_API_BASE_URL to your .env file."
  );
}

export const api = axios.create({
  baseURL: API_BASE_URL || "",
  headers: {
    "Content-Type": "application/json",
    },
});

// Attach token automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    // Axios' type here is a bit strict; cast to a simple indexable object for the header mutation.
    (config.headers as Record<string, string> | undefined) ??= {};
    (config.headers as Record<string, string>).Authorization = `Bearer ${token}`;
    }
  return config;
});

// Global 401 handler
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      localStorage.removeItem("access_token");
        }
    return Promise.reject(error);
    }
);