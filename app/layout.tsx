import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { prisma } from "@/lib/db/prisma";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Looky",
  description: "Personal freelance job-discovery assistant",
};

// Renders the .dark class server-side from Settings.darkMode so there's no
// flash of the wrong theme on load; the client-side toggle keeps it in sync.
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const dark = settings?.darkMode ?? false;

  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${dark ? "dark" : ""}`}
    >
      <body className="antialiased">{children}</body>
    </html>
  );
}
