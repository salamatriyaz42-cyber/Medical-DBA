import type { Metadata } from "next";
import "@/lib/db";
import "./globals.css";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = {
  title: "Smart Clinic | Stock & Expiry Guard",
  description: "Clinic inventory, expiry prevention, and database administration demo."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
