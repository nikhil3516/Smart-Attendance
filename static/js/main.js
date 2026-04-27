// main.js — shared utilities

function toggleMobileNav() {
  document.getElementById("mobileNav")?.classList.toggle("open");
}

// Generic API helpers
async function apiFetch(url, opts = {}) {
  const res  = await fetch(url, { headers: { "Content-Type": "application/json" }, ...opts });
  return res.json();
}

function setStatus(elId, msg, type = "inf") {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent  = msg;
  el.className    = `status-msg ${type}`;
}
