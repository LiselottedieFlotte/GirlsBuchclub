import { db, collection, doc, query, where, onSnapshot, writeBatch, deleteDoc } from "./firebase.js";
import { esc, cover, dot } from "./util.js";
import { bookForm } from "./bookform.js";

const MAX_PER_PERSON = 5;

// Unbiased random integer in [0, n) via crypto (rejection sampling).
export function rand(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  let x;
  do x = crypto.getRandomValues(new Uint32Array(1))[0]; while (x >= limit);
  return x % n;
}

export function lostopf(el, ctx) {
  let books = [], last = null;
  el.innerHTML = `<h1>Lostopf</h1><div id="top"></div><h2>Vorschlag einreichen</h2><div id="form"></div><div id="list"></div>`;
  const $top = el.querySelector("#top"), $list = el.querySelector("#list");
  const byId = (id) => books.find((b) => b.id === id);
  const ref = (id) => doc(db, "books", id);
  const poolOf = () => books.filter((b) => b.status === "pool");
  const row = (b, extra = "") => `<div class="card row">${cover(b)}<div class="grow"><b>${esc(b.title)}</b><br><span class="mute">${esc(b.author)}</span><br><span class="mute">${dot(ctx.who(b.proposedBy))}</span></div>${extra}</div>`;

  bookForm(el.querySelector("#form"), {
    ctx, status: "pool",
    blocked: () => poolOf().filter((b) => b.proposedBy === ctx.me.uid).length >= MAX_PER_PERSON ? `Du hast schon ${MAX_PER_PERSON} Vorschläge im Topf.` : "",
  });

  function render() {
    const pool = poolOf(), win = books.find((b) => b.status === "naechstes");
    const arch = books.filter((b) => b.status === "archiv").sort((a, b) => (b.drawnAt || 0) - (a.drawnAt || 0));
    const lastBook = last && byId(last.bookId), lastWin = last?.winnerId && byId(last.winnerId);

    $top.innerHTML =
      (win ? `<div class="card hl"><b>🎉 Das neue Buch</b>${row(win)}<div class="row"><button class="ghost" data-a="read">Als gelesen markieren</button><button class="link" data-a="back" data-id="${win.id}">Zurück in den Lostopf</button></div></div>` : "") +
      (lastBook ? `<div class="card"><b>Zuletzt gezogen</b>${row(lastBook)}<p class="mute">Nicht geworden – ab ins Archiv.</p></div>` : "") +
      (win ? "" : `<button class="big" data-a="draw" ${pool.length < 2 ? "disabled" : ""}>🎲 Nächstes Buch ziehen (${pool.length} im Topf)</button>`) +
      (pool.length < 2 && !win ? `<p class="mute">Für eine Ziehung braucht es mindestens 2 Vorschläge.</p>` : "") +
      (last ? `<button class="link" data-a="undo">Letzte Ziehung rückgängig</button>` : "");

    const counts = Object.entries(ctx.members()).map(([uid, m]) => `${dot(m)}: ${pool.filter((b) => b.proposedBy === uid).length}/${MAX_PER_PERSON}`).join(" &nbsp; ");
    $list.innerHTML = `<h2>Im Lostopf (${pool.length})</h2><p class="mute">${counts}</p>` +
      (pool.map((b) => row(b, b.proposedBy === ctx.me.uid ? `<button class="x" data-a="del" data-id="${b.id}" aria-label="Vorschlag löschen">×</button>` : "")).join("") || `<p class="mute">Noch leer.</p>`) +
      `<h2>Archiv (${arch.length})</h2>` +
      (arch.length && !win ? `<button class="ghost" data-a="refill">Alle zurück in den Lostopf</button>` : "") +
      arch.map((b) => row(b, `<button class="ghost" data-a="back" data-id="${b.id}">↩ Zurück</button>`)).join("");
  }

  const actions = {
    async draw() {
      const pool = poolOf();
      if (pool.length < 2 || books.some((b) => b.status === "naechstes")) return;
      if (!confirm("Jetzt zufällig ein Buch ziehen?")) return;
      const pick = pool[rand(pool.length)], rest = pool.filter((b) => b.id !== pick.id);
      const winnerId = rest.length === 1 ? rest[0].id : null;
      const batch = writeBatch(db);
      batch.update(ref(pick.id), { status: "archiv", drawnAt: Date.now() });
      if (winnerId) batch.update(ref(winnerId), { status: "naechstes" });
      batch.set(doc(db, "meta", "lastDraw"), { bookId: pick.id, winnerId, by: ctx.me.uid, at: Date.now() });
      await batch.commit();
    },
    async undo() {
      if (!last || !confirm("Letzte Ziehung rückgängig machen?")) return;
      const batch = writeBatch(db);
      batch.update(ref(last.bookId), { status: "pool" });
      if (last.winnerId) batch.update(ref(last.winnerId), { status: "pool" });
      batch.delete(doc(db, "meta", "lastDraw"));
      await batch.commit();
    },
    async read() {
      const win = books.find((b) => b.status === "naechstes");
      if (!win || !confirm(`„${win.title}“ als gelesen markieren?`)) return;
      const batch = writeBatch(db);
      batch.update(ref(win.id), { status: "gelesen", readInMonth: new Date().toISOString().slice(0, 7), readAt: Date.now() });
      batch.delete(doc(db, "meta", "lastDraw"));
      await batch.commit();
    },
    async refill() {
      if (!confirm("Alle Bücher aus dem Archiv wieder in den Lostopf legen?")) return;
      const batch = writeBatch(db);
      books.filter((b) => b.status === "archiv").forEach((b) => batch.update(ref(b.id), { status: "pool" }));
      batch.delete(doc(db, "meta", "lastDraw"));
      await batch.commit();
    },
    async back(id) {
      const batch = writeBatch(db);
      batch.update(ref(id), { status: "pool" });
      if (last && (last.bookId === id || last.winnerId === id)) batch.delete(doc(db, "meta", "lastDraw")); // keeps "undo" consistent
      await batch.commit();
    },
    async del(id) {
      if (confirm("Vorschlag löschen?")) await deleteDoc(ref(id));
    },
  };
  // Listen on the per-visit child nodes (not on the shared #view), so handlers never pile up across navigations.
  for (const box of [$top, $list]) box.addEventListener("click", (e) => {
    const t = e.target.closest("[data-a]");
    if (t) actions[t.dataset.a]?.(t.dataset.id).catch(() => alert("Das hat nicht geklappt. Bist du online?"));
  });

  const subs = [
    onSnapshot(query(collection(db, "books"), where("status", "in", ["pool", "archiv", "naechstes"])), (s) => { books = s.docs.map((d) => ({ id: d.id, ...d.data() })); render(); }),
    onSnapshot(doc(db, "meta", "lastDraw"), (s) => { last = s.data() || null; render(); }),
  ];
  return () => subs.forEach((u) => u());
}
