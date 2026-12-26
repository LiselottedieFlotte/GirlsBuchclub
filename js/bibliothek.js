import { db, collection, collectionGroup, query, where, onSnapshot, getDocs } from "./firebase.js";
import { esc, cover, avg, download, readLabel, parseMonth, icon } from "./util.js";
import { bookForm } from "./bookform.js";
import { fillInfo } from "./cover.js";

export function bibliothek(el, ctx) {
  let books = null, ratings = [], filling = false, left = false; // books === null: still loading
  el.innerHTML = `<div class="titlebar"><h1><em>Bibliothek</em></h1><span class="count" id="count"></span></div>
    <details class="add"><summary>${icon("plus")} Gelesenes Buch hinzufügen</summary><div id="form"></div></details>
    <label style="margin-top:1rem">Suchen<input type="search" id="q" placeholder="Titel oder Autor:in"></label>
    <div id="grid"></div>
    <p style="margin-top:2rem"><button class="link" id="backup">Backup herunterladen</button></p>`;
  const $grid = el.querySelector("#grid"), $q = el.querySelector("#q"), $count = el.querySelector("#count");
  $q.oninput = () => render();
  bookForm(el.querySelector("#form"), { ctx, status: "gelesen", withMonth: true });

  const fail = () => ($grid.innerHTML = `<div class="card">Die Bibliothek konnte nicht geladen werden. <button class="link" onclick="location.reload()">Neu laden</button></div>`);

  function render() {
    if (!books) return ($grid.innerHTML = `<p class="mute">Lade …</p>`);
    // newest reading month first; within a month the most recently added/finished first; books without a month last
    const sorted = [...books].sort((a, b) => parseMonth(b.readInMonth).localeCompare(parseMonth(a.readInMonth)) || (b.readAt || b.createdAt || 0) - (a.readAt || a.createdAt || 0));
    const q = $q.value.trim().toLowerCase();
    const shown = sorted.filter((b) => !q || `${b.title} ${b.author}`.toLowerCase().includes(q));
    $count.textContent = `${books.length} ${books.length === 1 ? "Buch" : "Bücher"}`;
    $grid.innerHTML = shown.length
      ? `<div class="grid">${shown.map((b) => {
          const a = avg(ratings.filter((x) => x.bookId === b.id).map((x) => x.stars));
          return `<a class="tile" href="#/buch/${b.id}"><div class="cw">${cover(b)}${a ? `<span class="badge">♥ ${a.toLocaleString("de-DE")}</span>` : ""}</div><b>${esc(b.title)}</b><span class="mute">${esc(readLabel(b)) || "ohne Datum"}${b.pages ? `<br>${b.pages} Seiten` : ""}</span></a>`;
        }).join("")}</div>`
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

  el.querySelector("#backup").onclick = async () => {
    const [b, r] = await Promise.all([getDocs(collection(db, "books")), getDocs(collectionGroup(db, "ratings"))]);
    download(`buchclub-backup-${new Date().toISOString().slice(0, 10)}.json`, "application/json", JSON.stringify({
      books: b.docs.map((d) => ({ id: d.id, ...d.data() })),
      ratings: r.docs.map((d) => ({ bookId: d.ref.parent.parent.id, uid: d.id, ...d.data() })),
    }, null, 2));
  };

  const subs = [
    onSnapshot(query(collection(db, "books"), where("status", "==", "gelesen")), (s) => { books = s.docs.map((d) => ({ id: d.id, ...d.data() })); render(); fillMissing(); }, fail),
    onSnapshot(collectionGroup(db, "ratings"), (s) => { ratings = s.docs.map((d) => ({ bookId: d.ref.parent.parent.id, ...d.data() })); render(); }, () => {}),
  ];
  render();
  return () => { left = true; subs.forEach((u) => u()); };
}
