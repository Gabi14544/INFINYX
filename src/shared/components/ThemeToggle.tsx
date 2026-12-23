import { Moon, Sun } from "lucide-react";
import { useThemeStore } from "../stores/useThemeStore";

interface ThemeToggleProps {
  className?: string;
}

export default function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className={`theme-toggle inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--edge)] bg-[var(--surface)] p-0 text-[var(--primary)] transition hover:border-[var(--primary)] hover:bg-[var(--tint)] ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 shrink-0 transition-transform duration-200 hover:rotate-45" />
      ) : (
        <Moon className="h-4 w-4 shrink-0 transition-transform duration-200 hover:-rotate-12" />
      )}
    </button>
  );
}
