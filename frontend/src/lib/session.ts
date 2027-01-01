"use client";

import { api, ApiError } from "./api";
import type { Me } from "./types";

/** The first page for this person. */
export function homeOf(me: Me): string {
  if (me.access === "PENDING") return "/pending";
  if (me.access === "SUSPENDED") return "/suspended";
  return me.role === "ADMIN" ? "/admin" : "/bank/cases";
}

/** Where an error sends the person, or null if they stay. */
export function redirectFor(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 401) return "/login";
  if (error.code === "PENDING") return "/pending";
  if (error.code === "SUSPENDED") return "/suspended";
  return null;
}

/** A full page load, so that nothing one person loaded stays in memory for the next. */
export function startAgainAt(path: string): void {
  window.location.assign(path);
}

export async function signOut(): Promise<void> {
  await api("/auth/logout", { method: "POST" });
  startAgainAt("/login");
}
