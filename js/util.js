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
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  heart: '<path d="M12 21s-8-5.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 11-8 11z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
};
export const icon = (n, cls = "") =>
  `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

export const monthLabel = (m) => {
  const d = new Date(m + "-01T12:00");
  return m && !isNaN(d) ? d.toLocaleDateString("de-DE", { month: "long", year: "numeric" }) : "";
};

// Reading date: whatever people type is stored and shown exactly as typed. "YYYY-MM" (set automatically
// when a book is marked as read) is shown as "Oktober 2025". parseMonth() only derives a sort key.
const MON = { jan: 1, feb: 2, mar: 3, "mär": 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dez: 12 };
const ym = (y, m) => (+m >= 1 && +m <= 12 ? `${y}-${String(+m).padStart(2, "0")}` : "");
export function parseMonth(t) {
  t = String(t ?? "").trim().toLowerCase();
  let m;
  if ((m = t.match(/^(\d{4})-(\d{1,2})(-\d{1,2})?$/))) return ym(m[1], m[2]);
  if ((m = t.match(/^(\d{1,2})[./\s-]+(\d{4})$/))) return ym(m[2], m[1]);
  if ((m = t.match(/^\d{1,2}\.\s*(\d{1,2})\.\s*(\d{4})$/))) return ym(m[2], m[1]);
  if ((m = t.match(/^([a-zäöü]+)\.?\s+(\d{4})$/)) && MON[m[1].slice(0, 3)]) return ym(m[2], MON[m[1].slice(0, 3)]);
  return "";
}
export const normalizeMonth = (t) => String(t ?? "").trim();
export const readLabel = (b) => {
  const t = String(b.readInMonth ?? "").trim();
  return /^\d{4}-\d{2}$/.test(t) ? monthLabel(t) : t;
};

// Rating as five hearts (half hearts exact, see .hearts in the CSS) plus the number.
// The stored field is still called "stars" so existing ratings keep working.
export const stars = (v, cls = "") =>
  v ? `<span class="hearts ${cls}" style="--v:${v}" role="img" aria-label="${v} von 5 Herzen"><i></i></span> <b>${v.toLocaleString("de-DE")}</b>` : `<span class="mute">noch keine</span>`;

export const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);

export const noCover = (cls = "") => `<div class="cover ph ${cls}" aria-hidden="true">${icon("books")}</div>`;
export const cover = (b, cls = "") =>
  b.coverUrl
    ? `<img class="cover ${cls}" src="${esc(b.coverUrl)}" alt="Cover von ${esc(b.title)}" loading="lazy">`
    : noCover(cls);

export const dot = (m) => esc(m?.name || "?"); // just the name; no colored marker

export function download(name, type, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
