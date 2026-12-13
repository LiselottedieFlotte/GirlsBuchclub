import { db, doc, collection, onSnapshot, setDoc, updateDoc, deleteDoc } from "./firebase.js";
import { esc, cover, avatar, stars, avg, monthLabel, icon } from "./util.js";
import { fileToCover } from "./cover.js";

export function buch(el, ctx, id) {
  let book = null, ratings = {}, filled = false;
  el.innerHTML = `<p style="margin-top:1rem"><a href="#/bibliothek">← Bibliothek</a></p><div id="head"></div>
    <h2>Bewertungen</h2><div id="ratings"></div>
    <h2>Deine Bewertung</h2>
    <form class="card" id="mine">
      <div class="row"><span class="stars xl" id="pv"></span><b id="val"></b></div>
      <label>Sterne (halbe Sterne sind möglich)<input type="range" name="stars" min="0.5" max="5" step="0.5" value="3"></label>
      <label>Review (optional)<textarea name="text" rows="4"></textarea></label>
      <div class="row wrap"><button>Bewertung speichern</button><button type="button" class="link" id="delRating" hidden>Meine Bewertung löschen</button></div><p class="msg" role="status"></p>
    </form>
    <details class="more"><summary>Buch bearbeiten</summary>
      <label>Gelesen im Monat<input type="month" id="month"></label>
      <label>Cover ändern<input type="file" accept="image/*" id="file"></label>
      <p><button type="button" class="ghost" id="delBook">${icon("trash")} Buch löschen</button></p></details>`;
  const $head = el.querySelector("#head"), $r = el.querySelector("#ratings"), f = el.querySelector("#mine"), val = el.querySelector("#val");
  const show = () => {
    const v = Number(f.elements.stars.value);
    val.textContent = v.toLocaleString("de-DE");
    el.querySelector("#pv").style.setProperty("--v", v);
  };
  f.elements.stars.oninput = show; show();

  function render() {
    if (!book) return;
    el.querySelector("#delRating").hidden = !ratings[ctx.me.uid];
    const all = Object.values(ratings).map((r) => r.stars);
    $head.innerHTML = `<section class="card hl row"><div>${cover(book, "xl")}</div><div class="grow"><h1 style="font-size:1.45rem;margin:0 0 .3rem">${esc(book.title)}</h1><p>${esc(book.author)}</p>
      <p class="mute">${book.readInMonth ? "gelesen im " + esc(monthLabel(book.readInMonth)) : "ohne Lesedatum"}</p><p>Ø ${stars(avg(all))}</p></div></section>`;
    $r.innerHTML = Object.entries(ctx.members()).map(([uid, m]) => {
      const r = ratings[uid];
      return `<div class="card"><div class="row">${avatar(m)}<b class="grow">${esc(m.name)}</b><span>${r ? stars(r.stars) : `<span class="mute">noch keine Bewertung</span>`}</span></div>${r?.text ? `<p>${esc(r.text)}</p>` : ""}</div>`;
    }).join("");
  }

  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, "books", id, "ratings", ctx.me.uid), { stars: Number(f.elements.stars.value), text: f.elements.text.value.trim(), updatedAt: Date.now() });
      f.querySelector(".msg").textContent = "Gespeichert ✓";
    } catch { f.querySelector(".msg").textContent = "Speichern hat nicht geklappt. Bist du online?"; }
  };

  el.querySelector("#delRating").onclick = async () => {
    if (!confirm("Deine Bewertung löschen?")) return;
    try {
      await deleteDoc(doc(db, "books", id, "ratings", ctx.me.uid));
      f.elements.stars.value = 3; f.elements.text.value = ""; show();
      f.querySelector(".msg").textContent = "Gelöscht ✓";
    } catch { f.querySelector(".msg").textContent = "Löschen hat nicht geklappt. Bist du online?"; }
  };

  el.querySelector("#delBook").onclick = async () => {
    if (!book || !confirm(`„${book.title}“ wirklich löschen? Das lässt sich nicht rückgängig machen.`)) return;
    try {
      // Rules only let you delete your own rating; the others' ratings stay behind invisibly.
      if (ratings[ctx.me.uid]) await deleteDoc(doc(db, "books", id, "ratings", ctx.me.uid));
      await deleteDoc(doc(db, "books", id));
      location.hash = "#/bibliothek";
    } catch { alert("Löschen hat nicht geklappt. Bist du online?"); }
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
