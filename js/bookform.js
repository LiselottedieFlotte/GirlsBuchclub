// Shared "add a book" form: Lostopf proposals (status "pool"), already-read books (status "gelesen",
// with a month) or, with `path`, a plain entry in a personal wish list.
import { db, collection, addDoc } from "./firebase.js";
import { esc, cover, normalizeMonth } from "./util.js";
import { searchBooks, fileToCover } from "./cover.js";

export function bookForm(el, { ctx, status, path = null, withMonth = false, blocked = () => "" }) {
  el.innerHTML = `<form class="panel">
    <label>Titel<input name="title" required></label>
    <button type="button" class="ghost" data-find>🔍 Autor &amp; Cover suchen</button>
    <ul class="hits" style="list-style:none;padding:0"></ul>
    <label>Autor:in<input name="author"></label>
    ${withMonth ? `<label>Gelesen im (z. B. Oktober 2025)<input name="month" required></label>` : ""}
    ${status === "pool" ? "" : `<label>Eigenes Cover (optional)<input type="file" accept="image/*" name="file"></label>`}
    <div class="pv"></div>
    <button>Hinzufügen</button>
    <p class="msg" role="status"></p>
  </form>`;
  const f = el.querySelector("form"), hits = el.querySelector(".hits"), pv = el.querySelector(".pv"), msg = el.querySelector(".msg");
  const fe = f.elements;
  let coverUrl = "";
  const preview = () => (pv.innerHTML = coverUrl ? cover({ coverUrl, title: fe.title.value }) : "");

  f.querySelector("[data-find]").onclick = async () => {
    if (!fe.title.value.trim()) return;
    msg.textContent = "Suche …";
    try {
      const found = await searchBooks(fe.title.value.trim());
      msg.textContent = found.length ? "" : "Nichts gefunden – du kannst alles auch von Hand eintragen.";
      hits.innerHTML = found.map((h, i) => `<li><button type="button" class="ghost" style="width:100%;justify-content:flex-start;text-align:left;border-radius:14px;margin:.3rem 0" data-i="${i}">${cover(h)}<span>${esc(h.title)}<br><span class="mute">${esc(h.author)}</span></span></button></li>`).join("");
      hits.onclick = (e) => {
        const b = e.target.closest("[data-i]");
        if (!b) return;
        const h = found[b.dataset.i];
        fe.title.value = h.title; fe.author.value = h.author; coverUrl = h.coverUrl;
        hits.innerHTML = ""; preview();
      };
    } catch { msg.textContent = "Suche gerade nicht erreichbar – bitte von Hand eintragen."; }
  };

  if (fe.file) fe.file.onchange = async () => {
    if (!fe.file.files[0]) return;
    try { coverUrl = await fileToCover(fe.file.files[0]); preview(); } catch { msg.textContent = "Das Bild konnte nicht gelesen werden."; }
  };

  f.onsubmit = async (e) => {
    e.preventDefault();
    const why = blocked();
    if (why) { msg.textContent = why; return; }
    const data = { title: fe.title.value.trim(), author: fe.author.value.trim(), coverUrl, createdAt: Date.now() };
    if (!path) Object.assign(data, { status, proposedBy: ctx.me.uid });
    if (withMonth && fe.month.value) data.readInMonth = normalizeMonth(fe.month.value);
    try {
      await addDoc(collection(db, ...(path || ["books"])), data);
      f.reset(); coverUrl = ""; preview(); hits.innerHTML = "";
      msg.textContent = "Hinzugefügt ✓";
    } catch { msg.textContent = "Speichern hat nicht geklappt. Bist du online?"; }
  };
}
