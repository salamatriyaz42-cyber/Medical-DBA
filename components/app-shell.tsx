"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppContext, type DemoUser } from "@/components/app-context";

const navigation = [
  { href: "/", label: "Overview", icon: "◫" },
  { href: "/inventory", label: "Inventory & batches", icon: "▤" },
  { href: "/dispense", label: "Dispense medicine", icon: "↗" },
  { href: "/logs", label: "Audit logs & DBA", icon: "⌁" }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [users, setUsers] = useState<DemoUser[]>([]);
  const [userId, setUserId] = useState(1);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const storedId = Number(window.localStorage.getItem("clinic-demo-user-id") ?? "1");
    if (Number.isInteger(storedId) && storedId > 0) setUserId(storedId);
    setReady(true);
    fetch("/api/users")
      .then((response) => response.json())
      .then((data: { users: DemoUser[] }) => setUsers(data.users))
      .catch(() => setUsers([]));
  }, []);

  const user = users.find((entry) => entry.id === userId) ?? {
    id: userId,
    name: userId === 2 ? "Sara" : "Dr. Ali",
    email: "",
    role: userId === 2 ? "STAFF" as const : "ADMIN" as const
  };
  const updateUser = (id: number) => {
    setUserId(id);
    window.localStorage.setItem("clinic-demo-user-id", String(id));
  };
  const request = useCallback((input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("X-User-Id", String(userId));
    return fetch(input, { ...init, headers });
  }, [userId]);

  const contextValue = useMemo(() => ({ user, users, setUserId: updateUser, request }), [user, users, request]);
  const currentPage = navigation.find((item) => item.href === pathname)?.label ?? "Clinic workspace";

  return (
    <AppContext.Provider value={contextValue}>
      <div className="min-h-screen bg-canvas">
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-[252px] border-r border-line bg-white px-5 py-6 lg:flex lg:flex-col">
          <Link href="/" className="mb-9 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-xl font-bold text-white">+</span>
            <span>
              <span className="block text-sm font-bold tracking-tight text-ink">Smart Clinic</span>
              <span className="mt-0.5 block text-[11px] text-muted">Stock & Expiry Guard</span>
            </span>
          </Link>
          <div className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace</div>
          <nav className="space-y-1">
            {navigation.map((item) => {
              const active = pathname === item.href;
              return (
                <Link key={item.href} href={item.href} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition ${active ? "bg-emerald-50 text-brand-dark" : "text-slate-600 hover:bg-slate-50 hover:text-ink"}`}>
                  <span className={`w-5 text-center text-lg ${active ? "text-brand" : "text-slate-400"}`}>{item.icon}</span>
                  {item.label}
                  {item.href === "/logs" && <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">DBA</span>}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-emerald-900"><span className="h-2 w-2 rounded-full bg-brand" /> Local database</div>
            <p className="text-[11px] leading-relaxed text-emerald-800/80">SQLite is running locally. Stock and audit changes are stored on this device.</p>
          </div>
        </aside>

        <div className="lg:pl-[252px]">
          <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
            <div className="flex min-h-[72px] items-center justify-between gap-4 px-5 sm:px-8">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Clinic operations</div>
                <h1 className="mt-1 truncate text-base font-bold text-ink">{currentPage}</h1>
              </div>
              <div className="flex items-center gap-3">
                <div className="hidden text-right sm:block">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Demo role switcher</div>
                  <div className="mt-1 text-xs font-semibold text-slate-600">Switch account to test permissions</div>
                </div>
                <label className="relative">
                  <span className="sr-only">Active demo user</span>
                  <select
                    value={userId}
                    onChange={(event) => updateUser(Number(event.target.value))}
                    className="max-w-[170px] appearance-none rounded-xl border border-line bg-white py-2.5 pl-3 pr-9 text-xs font-bold text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-emerald-100"
                  >
                    {users.length > 0 ? users.map((entry) => (
                      <option key={entry.id} value={entry.id}>{entry.role === "ADMIN" ? "Admin" : "Staff"}: {entry.name}</option>
                    )) : <><option value={1}>Admin: Dr. Ali</option><option value={2}>Staff: Sara</option></>}
                  </select>
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">⌄</span>
                </label>
              </div>
            </div>
            <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 lg:hidden">
              {navigation.map((item) => (
                <Link key={item.href} href={item.href} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${pathname === item.href ? "bg-emerald-50 text-brand-dark" : "text-slate-500"}`}>
                  {item.icon} <span className="ml-1">{item.label}</span>
                </Link>
              ))}
            </nav>
          </header>
          <main className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9">{ready ? children : <div className="h-40 animate-pulse rounded-2xl bg-white" />}</main>
        </div>
      </div>
    </AppContext.Provider>
  );
}
