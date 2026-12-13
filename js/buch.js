import { db, doc, collection, onSnapshot, setDoc, updateDoc } from "./firebase.js";
import { esc, cover, dot, stars, avg, monthLabel } from "./util.js";
import { fileToCover } from "./cover.js";

export function buch(el, ctx, id) {
  let book = null, ratings = {}, filled = false;
  el.innerHTML = `<p><a href="#/bibliothek">← Bibliothek</a></p><div id="head"></div>
    <h2>Bewertungen</h2><div id="ratings"></div>
    <h2>Deine Bewertung</h2>
    <form class="card" id="mine">
      <label>Sterne: <b id="val"></b><input type="range" name="stars" min="0.5" max="5" step="0.5" value="3" aria-label="Sterne"></label>
      <label>Review (optional)<textarea name="text" rows="4"></textarea></label>
      <button>Speichern</button><p class="msg" role="status"></p>
    </form>
    <details><summary>Buch bearbeiten</summary>
      <label>Gelesen im Monat<input type="month" id="month"></label>
      <label>Cover ändern<input type="file" accept="image/*" id="file"></label></details>`;
  const $head = el.querySelector("#head"), $r = el.querySelector("#ratings"), f = el.querySelector("#mine"), val = el.querySelector("#val");
  const show = () => (val.textContent = Number(f.elements.stars.value).toLocaleString("de-DE"));
  f.elements.stars.oninput = show; show();

  function render() {
    if (!book) return;
    const all = Object.values(ratings).map((r) => r.stars);
    $head.innerHTML = `<div class="row">${cover(book, "l")}<div class="grow"><h1>${esc(book.title)}</h1>${esc(book.author)}
      <p class="mute">${book.readInMonth ? "gelesen " + esc(monthLabel(book.readInMonth)) + " · " : ""}Ø ${stars(avg(all))}</p></div></div>`;
    $r.innerHTML = Object.entries(ctx.members()).map(([uid, m]) => {
      const r = ratings[uid];
      return `<div class="card"><b>${dot(m)}</b> ${r ? stars(r.stars) : `<span class="mute">noch keine Bewertung</span>`}${r?.text ? `<p>${esc(r.text)}</p>` : ""}</div>`;
    }).join("");
  }

  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, "books", id, "ratings", ctx.me.uid), { stars: Number(f.elements.stars.value), text: f.elements.text.value.trim(), updatedAt: Date.now() });
      f.querySelector(".msg").textContent = "Gespeichert ✓";
    } catch { f.querySelector(".msg").textContent = "Speichern hat nicht geklappt. Bist du online?"; }
  };

  el.querySelector("#month").onchange = (e) =>
    updateDoc(doc(db, "books", id), { readInMonth: e.target.value }).catch(() => alert("Monat konnte nicht gespeichert werden."));

  el.querySelector("#file").onchange = async (e) => {
    if (e.target.files[0]) await updateDoc(doc(db, "books", id), { coverUrl: await fileToCover(e.target.files[0]) }).catch(() => alert("Cover konnte nicht gespeichert werden."));
  };

  const subs = [
    onSnapshot(doc(db, "books", id), (s) => { book = s.data() || null; if (book && document.activeElement !== el.querySelector("#month")) el.querySelector("#month").value = book.readInMonth || ""; if (!book) el.querySelector("#head").innerHTML = `<p class="mute">Buch nicht gefunden.</p>`; render(); }),
    onSnapshot(collection(db, "books", id, "ratings"), (s) => {
      ratings = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
      if (!filled) { // prefill the form once, so live updates never overwrite typing
        filled = true;
        const mine = ratings[ctx.me.uid];
        if (mine) { f.elements.stars.value = mine.stars; f.elements.text.value = mine.text || ""; show(); }
      }
      render();
    }),
  ];
  return () => subs.forEach((u) => u());
}
