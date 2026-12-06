"use client";

import { createContext, useContext } from "react";

export type DemoUser = { id: number; name: string; email: string; role: "ADMIN" | "STAFF" };

type AppContextValue = {
  user: DemoUser;
  users: DemoUser[];
  setUserId: (id: number) => void;
  request: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppShell.");
  return context;
}
