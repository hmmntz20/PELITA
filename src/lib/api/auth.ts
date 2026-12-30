// src/lib/api/auth.ts
import { apiFetch } from "@/lib/api-client";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResponse {
  redirectTo?: string;
  devVerifyUrl?: string;
  error?: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  message?: string;
  devVerifyUrl?: string;
  error?: string;
}

export interface ForgotPasswordPayload {
  email: string;
  newPassword?: string;
}

export interface ForgotPasswordResponse {
  message?: string;
  error?: string;
}

export const authApi = {
  login(payload: LoginPayload) {
    return apiFetch<LoginResponse>("/api/auth/login", {
      method: "POST",
      json: payload,
    });
  },

  register(payload: RegisterPayload) {
    return apiFetch<RegisterResponse>("/api/auth/register", {
      method: "POST",
      json: payload,
    });
  },

  logout() {
    return apiFetch<void>("/api/auth/logout", {
      method: "POST",
    });
  },

  forgotPassword(payload: ForgotPasswordPayload) {
    return apiFetch<ForgotPasswordResponse>("/api/auth/forgot-password", {
      method: "POST",
      json: payload,
    });
  },
};
