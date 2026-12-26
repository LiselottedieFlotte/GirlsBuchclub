import { db, doc, collection, onSnapshot, setDoc, updateDoc, deleteDoc } from "./firebase.js";
import { esc, cover, stars, avg, readLabel, normalizeMonth, icon } from "./util.js";
import { fileToCover, fillInfo } from "./cover.js";

export function buch(el, ctx, id) {
  let book = null, ratings = {}, newCover = "";
  el.innerHTML = `<p style="margin-top:1rem"><a href="#/bibliothek">← Bibliothek</a></p>
    <div id="head"></div>
    <form class="card" id="edit" hidden>
      <h3>Buch bearbeiten</h3>
      <label>Titel<input name="title" required></label>
      <label>Autor:in<input name="author"></label>
      <label>Gelesen im (z. B. Oktober 2025)<input name="month"></label>
      <label>Seitenzahl<input type="number" name="pages" min="1" max="5000" inputmode="numeric"></label>
      <label>Kurzbeschreibung<textarea name="summary" rows="4"></textarea></label>
      <label>Cover ändern<input type="file" accept="image/*" name="file"></label>
      <div class="row wrap"><button>Speichern</button><button type="button" class="ghost" data-x>Abbrechen</button></div>
      <p><button type="button" class="link" id="delBook">${icon("trash")} Buch löschen</button></p>
      <p class="msg" role="status"></p>
    </form>
    <h2>Bewertungen</h2><div id="ratings"></div>
    <form class="card" id="rate" hidden>
      <h3>Deine Bewertung</h3>
      <div class="row"><span class="hearts xl" id="pv"><i></i></span><b id="val"></b></div>
      <label>Herzen (halbe Herzen sind möglich)<input type="range" name="stars" min="0.5" max="5" step="0.5" value="3"></label>
      <label>Review (optional)<textarea name="text" rows="4"></textarea></label>
      <div class="row wrap"><button>Speichern</button><button type="button" class="ghost" data-x>Abbrechen</button></div>
      <p class="msg" role="status"></p>
    </form>`;
  const $head = el.querySelector("#head"), $r = el.querySelector("#ratings"), $edit = el.querySelector("#edit"), $rate = el.querySelector("#rate");
  const val = el.querySelector("#val"), pv = el.querySelector("#pv");
  const show = () => {
    const v = Number($rate.elements.stars.value);
    val.textContent = v.toLocaleString("de-DE");
    pv.style.setProperty("--v", v);
  };
  $rate.elements.stars.oninput = show;
  const reveal = (form) => { form.hidden = false; form.scrollIntoView({ behavior: "smooth", block: "center" }); };

  function render() {
    if (!book) return;
    const all = Object.values(ratings).map((r) => r.stars);
    $head.innerHTML = `<section class="card hl row rel"><div>${cover(book, "xl")}</div>
      <div class="grow"><h1 style="font-size:1.45rem;margin:0 0 .3rem;padding-right:2.4rem">${esc(book.title)}</h1><p>${esc(book.author)}</p>
      <p class="mute">${readLabel(book) ? "gelesen im " + esc(readLabel(book)) : "ohne Lesedatum"}</p>${book.pages ? `<p class="mute">${book.pages} Seiten</p>` : ""}<p>Ø ${stars(avg(all))}</p></div>
      ${book.summary ? `<p class="sum">${esc(book.summary)}</p>` : ""}
      <button class="icon-btn edit-btn" data-a="editBook" aria-label="Buch bearbeiten">${icon("pencil")}</button></section>`;
    const rated = Object.entries(ctx.members()).filter(([uid]) => ratings[uid]);
    $r.innerHTML = (rated.length ? rated.map(([uid, m]) => {
      const r = ratings[uid];
      const tools = uid !== ctx.me.uid ? ""
        : `<button class="x" data-a="editRating" aria-label="Bewertung bearbeiten">${icon("pencil")}</button><button class="x" data-a="delRating" aria-label="Bewertung löschen">${icon("trash")}</button>`;
      return `<div class="card"><div class="row wrap"><b class="grow" style="min-width:4.5rem">${esc(m.name)}</b><span class="nowrap">${stars(r.stars)}</span>${tools ? `<span class="nowrap" style="margin-left:auto">${tools}</span>` : ""}</div>${r.text ? `<p>${esc(r.text)}</p>` : ""}</div>`;
    }).join("") : `<p class="mute">Noch keine Bewertungen.</p>`)
      + (ratings[ctx.me.uid] ? "" : `<p><button class="ghost" data-a="editRating">${icon("plus")} Bewertung abgeben</button></p>`);
  }

  const actions = {
    editBook() {
      const fe = $edit.elements;
      fe.title.value = book.title; fe.author.value = book.author || ""; fe.month.value = readLabel(book); fe.summary.value = book.summary || ""; fe.pages.value = book.pages || ""; fe.file.value = ""; newCover = "";
      $edit.querySelector(".msg").textContent = "";
      reveal($edit);
    },
    editRating() {
      const mine = ratings[ctx.me.uid];
      $rate.elements.stars.value = mine?.stars ?? 3;
      $rate.elements.text.value = mine?.text || "";
      $rate.querySelector(".msg").textContent = "";
      show(); reveal($rate);
    },
    async delRating() {
      if (!confirm("Deine Bewertung löschen?")) return;
      await deleteDoc(doc(db, "books", id, "ratings", ctx.me.uid));
    },
  };
  for (const box of [$head, $r]) box.addEventListener("click", (e) => {
    const t = e.target.closest("[data-a]");
    if (t) Promise.resolve(actions[t.dataset.a]()).catch(() => alert("Das hat nicht geklappt. Bist du online?"));
  });
  for (const f of [$edit, $rate]) f.querySelector("[data-x]").onclick = () => (f.hidden = true);

  $edit.elements.file.onchange = async (e) => {
    try { newCover = e.target.files[0] ? await fileToCover(e.target.files[0]) : ""; }
    catch { $edit.querySelector(".msg").textContent = "Das Bild konnte nicht gelesen werden."; }
  };

  $edit.onsubmit = async (e) => {
    e.preventDefault();
    const fe = $edit.elements, data = { title: fe.title.value.trim(), author: fe.author.value.trim(), readInMonth: normalizeMonth(fe.month.value), summary: fe.summary.value.trim(), pages: fe.pages.value ? Number(fe.pages.value) : null };
    if (newCover) data.coverUrl = newCover;
    try { await updateDoc(doc(db, "books", id), data); $edit.hidden = true; }
    catch { $edit.querySelector(".msg").textContent = "Speichern hat nicht geklappt. Bist du online?"; }
  };

  el.querySelector("#delBook").onclick = async () => {
    if (!book || !confirm(`„${book.title}“ wirklich löschen? Das lässt sich nicht rückgängig machen.`)) return;
    try {
      // Rules only let you delete your own rating; the others' ratings stay behind invisibly.
      if (ratings[ctx.me.uid]) await deleteDoc(doc(db, "books", id, "ratings", ctx.me.uid));
      await deleteDoc(doc(db, "books", id));
      location.hash = "#/bibliothek";
    } catch { $edit.querySelector(".msg").textContent = "Löschen hat nicht geklappt. Bist du online?"; }
  };

  $rate.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, "books", id, "ratings", ctx.me.uid), { stars: Number($rate.elements.stars.value), text: $rate.elements.text.value.trim(), updatedAt: Date.now() });
      $rate.hidden = true;
    } catch { $rate.querySelector(".msg").textContent = "Speichern hat nicht geklappt. Bist du online?"; }
  };

  const subs = [
    onSnapshot(doc(db, "books", id), (s) => {
      book = s.data() || null;
      if (!book) $head.innerHTML = `<section class="card empty"><p><b>Buch nicht gefunden.</b></p></section>`;
      render();
      // Summary, page count and cover are filled in once from the catalogue (never overwrites anything edited).
      if (book && ["gelesen", "naechstes"].includes(book.status)) fillInfo(id, book).catch(() => {});
    }),
    onSnapshot(collection(db, "books", id, "ratings"), (s) => { ratings = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); render(); }),
  ];
  return () => subs.forEach((u) => u());
}
