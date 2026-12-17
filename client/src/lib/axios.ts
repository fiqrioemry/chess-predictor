import axios, { AxiosError } from "axios";
import { useAuthStore } from "@/stores/auth.store";
import type { ResponseError } from "@/types/response.type";

// Consistent error for every failed request, so callers never poke at AxiosError.
export class ApiError extends Error {
  status: number;
  code: string;
  errors?: Record<string, string>;

  constructor(message: string, status: number, code: string, errors?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  // The session is an httpOnly cookie set by the server: nothing to store or attach in JS.
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ResponseError>) => {
    const status = error.response?.status ?? 0;
    const body = error.response?.data;

    // A 401 from the login request just means wrong credentials. Anywhere else it means the
    // session is gone; clearing auth makes the route guards send the user to the login page.
    if (status === 401 && !error.config?.url?.endsWith("/auth/login")) {
      useAuthStore.getState().clearAuth();
    }

    return Promise.reject(
      new ApiError(
        body?.message ?? (error.response ? error.message : "Cannot reach the server"),
        status,
        body?.code ?? (error.response ? "UNKNOWN" : "NETWORK_ERROR"),
        body?.errors,
      ),
    );
  },
);
