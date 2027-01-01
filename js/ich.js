// Personal area: my wish list (private) and my ratings.
import { db, collection, collectionGroup, doc, query, where, onSnapshot, writeBatch, deleteDoc, getDocs } from "./firebase.js";
import { esc, cover, stars, icon, readLabel, download } from "./util.js";
import { bookForm } from "./bookform.js";
import { MAX_PER_PERSON } from "./lostopf.js";

export function ich(el, ctx) {
  const wishPath = ["members", ctx.me.uid, "wishlist"];
  let wish = [], mine = {}, read = {}, poolMine = 0, ratingsOpen = false;
  el.innerHTML = `<h1><em>Mein Bereich</em></h1>
    <h2>Meine Merkliste</h2>
    <details class="add"><summary>${icon("plus")} Buch merken</summary><div id="form"></div></details>
    <div id="wish"></div>
    <details class="more" id="rated" style="margin-top:1.5rem"><summary></summary><div id="ratings"></div></details>
    <p style="margin-top:2rem"><button class="link" id="backup">Backup herunterladen</button></p>`;
  const $wish = el.querySelector("#wish"), $rated = el.querySelector("#rated"), $ratings = el.querySelector("#ratings");
  bookForm(el.querySelector("#form"), { ctx, path: wishPath });
  $rated.ontoggle = () => (ratingsOpen = $rated.open);
  $rated.open = ratingsOpen;

  function render() {
    $wish.innerHTML = wish.length
      ? wish.map((w) => `<div class="item wrapit">${cover(w)}<div class="grow"><b>${esc(w.title)}</b><span class="mute">${esc(w.author)}</span></div>
          <div class="acts"><button class="ghost" data-a="toPool" data-id="${w.id}">${icon("dice")} In den Lostopf</button>
          <button class="x" data-a="del" data-id="${w.id}" aria-label="Von der Merkliste löschen">${icon("trash")}</button></div></div>`).join("")
      : `<section class="card empty"><img src="assets/logo-mark.png" alt=""><p><b>Deine Merkliste ist leer.</b></p><p class="mute">Füge Bücher hinzu oder tippe im Lostopf auf das Herz.</p></section>`;

    const rows = Object.entries(mine).filter(([bid]) => read[bid]).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
    $rated.querySelector("summary").textContent = `Meine Bewertungen (${rows.length})`;
    $ratings.innerHTML = rows.length
      ? rows.map(([bid, r]) => `<a class="item" href="#/buch/${bid}" style="text-decoration:none;color:inherit;font-weight:400">${cover(read[bid])}<div class="grow"><b>${esc(read[bid].title)}</b><span class="mute">${esc(readLabel(read[bid]))}</span><br>${stars(r.stars)}${r.text ? `<p>${esc(r.text)}</p>` : ""}</div></a>`).join("")
      : `<p class="mute">Du hast noch kein Buch bewertet.</p>`;
  }

  const actions = {
    async toPool(id) {
      const w = wish.find((x) => x.id === id);
      if (poolMine >= MAX_PER_PERSON) return alert(`Du hast schon ${MAX_PER_PERSON} Vorschläge im Lostopf.`);
      const batch = writeBatch(db);
      batch.set(doc(collection(db, "books")), { title: w.title, author: w.author || "", coverUrl: w.coverUrl || "", status: "pool", proposedBy: ctx.me.uid, createdAt: Date.now() });
      batch.delete(doc(db, ...wishPath, id));
      await batch.commit();
    },
    async del(id) {
      const w = wish.find((x) => x.id === id);
      if (w && confirm(`„${w.title}“ von der Merkliste löschen?`)) await deleteDoc(doc(db, ...wishPath, id));
    },
  };
  $wish.addEventListener("click", (e) => {
    const t = e.target.closest("[data-a]");
    if (t) actions[t.dataset.a](t.dataset.id).catch(() => alert("Das hat nicht geklappt. Bist du online?"));
  });

  el.querySelector("#backup").onclick = async () => {
    try {
      const [b, r] = await Promise.all([getDocs(collection(db, "books")), getDocs(collectionGroup(db, "ratings"))]);
      download(`buchclub-backup-${new Date().toISOString().slice(0, 10)}.json`, "application/json", JSON.stringify({
        books: b.docs.map((d) => ({ id: d.id, ...d.data() })),
        ratings: r.docs.map((d) => ({ bookId: d.ref.parent.parent.id, uid: d.id, ...d.data() })),
      }, null, 2));
    } catch { alert("Das hat nicht geklappt. Bist du online?"); }
  };

  const subs = [
    onSnapshot(collection(db, ...wishPath), (s) => { wish = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); render(); }),
    // Ratings live under books/{id}/ratings/{uid}; the collection group gives all of them, I keep mine.
    onSnapshot(collectionGroup(db, "ratings"), (s) => {
      mine = Object.fromEntries(s.docs.filter((d) => d.id === ctx.me.uid).map((d) => [d.ref.parent.parent.id, d.data()]));
      render();
    }, () => {}),
    onSnapshot(query(collection(db, "books"), where("status", "==", "gelesen")), (s) => { read = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); render(); }),
    onSnapshot(query(collection(db, "books"), where("status", "==", "pool")), (s) => { poolMine = s.docs.filter((d) => d.data().proposedBy === ctx.me.uid).length; }),
  ];
  return () => subs.forEach((u) => u());
}
