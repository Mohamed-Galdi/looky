import type { Metadata } from "next";
import { AppNavbar } from "@/components/app-navbar";

export const metadata: Metadata = {
  title: {
    default: "looky",
    template: "looky | %s",
  },
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <AppNavbar />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-4">{children}</main>
    </div>
  );
}
