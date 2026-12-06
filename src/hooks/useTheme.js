import { useState, useEffect } from "react";

export function useTheme() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    // Check localStorage or system preference, mirroring index.html logic
    try {
      const cached = localStorage.getItem("darkMode");
      if (cached !== null) {
        return cached === "true";
      }
    } catch {
      // Ignore storage errors
    }
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    );
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      try {
        localStorage.setItem("darkMode", "true");
      } catch {
        /* ignore storage errors */
      }
    } else {
      document.documentElement.classList.remove("dark");
      try {
        localStorage.setItem("darkMode", "false");
      } catch {
        /* ignore storage errors */
      }
    }
  }, [isDarkMode]);

  return [isDarkMode, setIsDarkMode];
}
