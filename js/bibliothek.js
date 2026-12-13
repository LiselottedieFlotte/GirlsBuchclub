import { db, collection, collectionGroup, query, where, onSnapshot, getDocs } from "./firebase.js";
import { esc, cover, avg, stars, download } from "./util.js";
import { bookForm } from "./bookform.js";

export function bibliothek(el, ctx) {
  let books = [], ratings = [];
  el.innerHTML = `<h1>Bibliothek</h1><div id="grid"></div>
    <details><summary>Gelesenes Buch hinzufügen</summary><div id="form"></div></details>
    <p><button class="link" id="backup">Backup herunterladen</button></p>`;
  const $grid = el.querySelector("#grid");
  bookForm(el.querySelector("#form"), { ctx, status: "gelesen", withMonth: true });

  function render() {
    const sorted = [...books].sort((a, b) => (b.readInMonth || "").localeCompare(a.readInMonth || ""));
    $grid.innerHTML = sorted.length
      ? `<div class="grid">${sorted.map((b) => {
          const r = ratings.filter((x) => x.bookId === b.id).map((x) => x.stars);
          return `<a class="tile" href="#/buch/${b.id}">${cover(b)}<b>${esc(b.title)}</b><span class="mute">${stars(avg(r))} (${r.length}/${Object.keys(ctx.members()).length || 3})</span></a>`;
        }).join("")}</div>`
      : `<div class="card mute">Noch keine gelesenen Bücher.</div>`;
  }

  el.querySelector("#backup").onclick = async () => {
    const [b, r] = await Promise.all([getDocs(collection(db, "books")), getDocs(collectionGroup(db, "ratings"))]);
    download(`buchclub-backup-${new Date().toISOString().slice(0, 10)}.json`, "application/json", JSON.stringify({
      books: b.docs.map((d) => ({ id: d.id, ...d.data() })),
      ratings: r.docs.map((d) => ({ bookId: d.ref.parent.parent.id, uid: d.id, ...d.data() })),
    }, null, 2));
  };

  const subs = [
    onSnapshot(query(collection(db, "books"), where("status", "==", "gelesen")), (s) => { books = s.docs.map((d) => ({ id: d.id, ...d.data() })); render(); }),
    onSnapshot(collectionGroup(db, "ratings"), (s) => { ratings = s.docs.map((d) => ({ bookId: d.ref.parent.parent.id, ...d.data() })); render(); }),
  ];
  return () => subs.forEach((u) => u());
}
