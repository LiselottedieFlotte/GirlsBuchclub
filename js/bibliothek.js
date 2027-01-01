import { db, collection, collectionGroup, query, where, onSnapshot } from "./firebase.js";
import { esc, cover, avg, readLabel, parseMonth, icon } from "./util.js";
import { bookForm } from "./bookform.js";
import { fillInfo } from "./cover.js";

// Sort key "YYYY-MM"; free text that only contains a year still lands in that year.
const when = (b) => parseMonth(b.readInMonth) || String(b.readInMonth ?? "").match(/\b20\d\d\b/)?.[0] || "";
const year = (b) => when(b).slice(0, 4);

export function bibliothek(el, ctx) {
  let books = null, ratings = [], filling = false, left = false, byRating = false; // books === null: still loading
  el.innerHTML = `<div class="titlebar"><h1><em>Bibliothek</em></h1><span class="count" id="count"></span></div>
    <div class="row tools"><input type="search" id="q" placeholder="Titel oder Autor:in suchen" aria-label="Suchen"><button class="ghost" id="add" aria-expanded="false" aria-controls="form" aria-label="Gelesenes Buch hinzufügen" title="Gelesenes Buch hinzufügen">${icon("plus")}</button></div>
    <div id="form" hidden></div>
    <div class="seg" role="group" aria-label="Sortieren"><button data-s="" aria-pressed="true">Neueste</button><button data-s="1" aria-pressed="false">Beste Bewertung</button></div>
    <div id="grid"></div>`;
  const $grid = el.querySelector("#grid"), $q = el.querySelector("#q"), $count = el.querySelector("#count");
  $q.oninput = () => render();
  const $form = el.querySelector("#form"), $add = el.querySelector("#add"), $seg = el.querySelector(".seg");
  $add.onclick = () => { $form.hidden = !$form.hidden; $add.setAttribute("aria-expanded", !$form.hidden); $add.innerHTML = icon($form.hidden ? "plus" : "close"); };
  $seg.onclick = (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    byRating = !!t.dataset.s;
    $seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === t));
    render();
  };
  bookForm($form, { ctx, status: "gelesen", withMonth: true });

  const fail = () => ($grid.innerHTML = `<div class="card">Die Bibliothek konnte nicht geladen werden. <button class="link" onclick="location.reload()">Neu laden</button></div>`);

  function render() {
    if (!books) return ($grid.innerHTML = `<p class="mute">Lade …</p>`);
    // newest reading month first; within a month the most recently added/finished first; books without a month last
    const score = Object.fromEntries(books.map((b) => [b.id, avg(ratings.filter((x) => x.bookId === b.id).map((x) => x.stars)) || 0]));
    const sorted = [...books].sort((a, b) => (byRating && score[b.id] - score[a.id]) || when(b).localeCompare(when(a)) || (b.readAt || b.createdAt || 0) - (a.readAt || a.createdAt || 0));
    const q = $q.value.trim().toLowerCase();
    const shown = sorted.filter((b) => !q || `${b.title} ${b.author}`.toLowerCase().includes(q));
    $count.textContent = `${books.length} ${books.length === 1 ? "Buch" : "Bücher"}`;
    const tile = (b) => {
      const a = score[b.id];
      return `<a class="tile" href="#/buch/${b.id}"><div class="cw">${cover(b)}${a ? `<span class="badge">♥ ${a.toLocaleString("de-DE")}</span>` : ""}</div><b>${esc(b.title)}</b><span class="mute">${esc(readLabel(b)) || "ohne Datum"}${b.pages ? `<br>${b.pages} Seiten` : ""}</span></a>`;
    };
    const grid = (list) => `<div class="grid">${list.map(tile).join("")}</div>`;
    const years = [...new Set(shown.map(year))]; // already in display order
    $grid.innerHTML = shown.length
      ? byRating ? grid(shown) : years.map((y) => `<h2>${y || "Ohne Datum"}</h2>${grid(shown.filter((b) => year(b) === y))}`).join("")
      : `<section class="card empty"><img src="assets/logo-mark.png" alt=""><p><b>${q ? "Nichts gefunden." : "Noch keine gelesenen Bücher."}</b></p></section>`;
  }

  // Books without info yet are filled in one after the other, gently, while the library is open.
  async function fillMissing() {
    if (filling) return;
    filling = true;
    for (const b of books.filter((x) => !x.infoTried)) {
      if (left) break;
      await fillInfo(b.id, b).catch(() => {});
      await new Promise((r) => setTimeout(r, 300));
    }
    filling = false;
  }

  const subs = [
    onSnapshot(query(collection(db, "books"), where("status", "==", "gelesen")), (s) => { books = s.docs.map((d) => ({ id: d.id, ...d.data() })); render(); fillMissing(); }, fail),
    onSnapshot(collectionGroup(db, "ratings"), (s) => { ratings = s.docs.map((d) => ({ bookId: d.ref.parent.parent.id, ...d.data() })); render(); }, () => {}),
  ];
  render();
  return () => { left = true; subs.forEach((u) => u()); };
}
