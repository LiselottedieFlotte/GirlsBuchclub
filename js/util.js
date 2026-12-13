export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICONS = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><g fill="currentColor" stroke="none"><circle cx="8.5" cy="8.5" r="1.4"/><circle cx="15.5" cy="8.5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="8.5" cy="15.5" r="1.4"/><circle cx="15.5" cy="15.5" r="1.4"/></g>',
  books: '<path d="M5 4h13a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1z"/><path d="M8 4v16M12 9h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
};
export const icon = (n) =>
  `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

export const monthLabel = (m) => (m ? new Date(m + "-01T12:00").toLocaleDateString("de-DE", { month: "long", year: "numeric" }) : "");

// Stars as a graphic (half stars exact, see .stars in the CSS) plus the number.
export const stars = (v, cls = "") =>
  v ? `<span class="stars ${cls}" style="--v:${v}" role="img" aria-label="${v} von 5 Sternen"></span> <b>${v.toLocaleString("de-DE")}</b>` : `<span class="mute">noch keine</span>`;

export const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);

export const cover = (b, cls = "") =>
  b.coverUrl
    ? `<img class="cover ${cls}" src="${esc(b.coverUrl)}" alt="Cover von ${esc(b.title)}" loading="lazy">`
    : `<div class="cover ph ${cls}" aria-hidden="true">📖</div>`;

export const dot = (m) => `<span class="dot" style="background:${esc(m?.color || "#999")}"></span>${esc(m?.name || "?")}`;
export const avatar = (m) => `<span class="av" style="background:${esc(m?.color || "#999")}" aria-hidden="true">${esc((m?.name || "?")[0].toUpperCase())}</span>`;

export function download(name, type, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
