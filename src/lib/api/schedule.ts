// src/lib/api/schedule.ts
import { apiFetch } from "@/lib/api-client";

export interface ScheduleResponse<TAgenda = unknown> {
  agendas?: TAgenda[];
  error?: string;
}

export interface CreateAgendaPayload {
  title: string;
  description: string;
  date: string;
  time: string;
  priority: "not_important" | "important" | "very_important";
}

export interface UpdateAgendaPayload {
  id: string;
  isCompleted: boolean;
}

export const scheduleApi = {
  list<TAgenda = unknown>() {
    return apiFetch<ScheduleResponse<TAgenda>>("/api/schedule");
  },

  create<TAgenda = unknown>(payload: CreateAgendaPayload) {
    return apiFetch<ScheduleResponse<TAgenda>>("/api/schedule", {
      method: "POST",
      json: payload,
    });
  },

  update<TAgenda = unknown>(payload: UpdateAgendaPayload) {
    return apiFetch<ScheduleResponse<TAgenda>>("/api/schedule", {
      method: "PATCH",
      json: payload,
    });
  },

  remove<TAgenda = unknown>(id: string) {
    return apiFetch<ScheduleResponse<TAgenda>>("/api/schedule", {
      method: "DELETE",
      query: { id },
    });
  },
};
