import { api } from "@/lib/axios";
import type { LoginInput } from "@/schemas/auth.schema";
import type { ResponseSuccess } from "@/types/response.type";
import type { LoginResponse, MeResponse, RefreshResponse } from "@/features/auth/auth.types";

export async function login(input: LoginInput) {
  const res = await api.post<ResponseSuccess<LoginResponse>>("/auth/login", input);
  return res.data.data;
}

export async function refreshToken() {
  const res = await api.post<ResponseSuccess<RefreshResponse>>("/auth/refresh-token");
  return res.data.data;
}

export async function getMe() {
  const res = await api.get<ResponseSuccess<MeResponse>>("/auth/me");
  return res.data.data;
}
