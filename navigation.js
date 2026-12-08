/* AI assistance: OpenAI Codex helped make the page navigation collapsible. */
(() => {
  const nav = document.querySelector(".site-nav");
  if (!nav) return;

  const toggle = nav.querySelector(".site-nav-toggle");
  const links = nav.querySelector(".site-nav-links");
  const storageKey = "csc4693-page-navigation-collapsed";
  let collapsed = false;

  try {
    collapsed = localStorage.getItem(storageKey) === "true";
  } catch (_) {
    // Navigation still works when browser storage is unavailable.
  }

  function setCollapsed(value) {
    document.body.classList.toggle("site-nav-collapsed", value);
    links.hidden = value;
    toggle.setAttribute("aria-expanded", String(!value));
    const label = value ? "Expand page navigation" : "Collapse page navigation";
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
  }

  toggle.addEventListener("click", () => {
    collapsed = !collapsed;
    setCollapsed(collapsed);
    try {
      localStorage.setItem(storageKey, String(collapsed));
    } catch (_) {
      // The toggle remains usable without saving the preference.
    }
  });

  setCollapsed(collapsed);
})();
