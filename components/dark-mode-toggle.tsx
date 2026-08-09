"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

// Dark mode toggle for the sidebar footer. Initializes from the class the root
// layout renders server-side, then flips the <html> class instantly and
// persists the choice to Settings.darkMode.
export function DarkModeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  async function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ darkMode: next }),
      });
    } catch {
      // Non-fatal — the class still flips for this session.
    }
  }

  return (
    <Button variant="ghost" className="w-full justify-start" onClick={toggle}>
      {dark ? <Sun /> : <Moon />}
      {dark ? "Light mode" : "Dark mode"}
    </Button>
  );
}
