export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const monthLabel = (m) => (m ? new Date(m + "-01T12:00").toLocaleDateString("de-DE", { month: "long", year: "numeric" }) : "");

export const stars = (v) => (v ? "★ " + v.toLocaleString("de-DE") : "–");

export const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);

export const cover = (b, cls = "") =>
  b.coverUrl
    ? `<img class="cover ${cls}" src="${esc(b.coverUrl)}" alt="Cover von ${esc(b.title)}" loading="lazy">`
    : `<div class="cover ph ${cls}" aria-hidden="true">📖</div>`;

export const dot = (m) => `<span class="dot" style="background:${esc(m?.color || "#999")}"></span>${esc(m?.name || "?")}`;

export function download(name, type, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
