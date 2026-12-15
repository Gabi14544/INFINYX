try {
  document.documentElement.classList.toggle("dark", localStorage.getItem("infinyx-theme") !== "light");
} catch {
  // Keep the initial theme when storage is unavailable.
}
if (location.pathname === "/") {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (!event.target.closest?.('a.brand[href="/"]')) return;
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  });
}
