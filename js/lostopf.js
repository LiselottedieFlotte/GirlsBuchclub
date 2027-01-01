import { db, collection, doc, query, where, onSnapshot, writeBatch, addDoc, deleteDoc } from "./firebase.js";
import { esc, cover, dot, icon } from "./util.js";
import { bookForm } from "./bookform.js";

export const MAX_PER_PERSON = 5;

// Unbiased random integer in [0, n) via crypto (rejection sampling).
export function rand(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  let x;
  do x = crypto.getRandomValues(new Uint32Array(1))[0]; while (x >= limit);
  return x % n;
}

// Purely visual (the draw is already decided): covers fly into a pot, it shakes, the drawn book is spat out. Tap to skip.
// `after` runs when it has ended or was skipped, not when it is stopped from outside.
function spin(pool, pick, after) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { after(); return { stop() {} }; }
  const fly = [pick, ...pool.filter((b) => b.id !== pick.id).sort(() => Math.random() - 0.5)].slice(0, 8);
  const o = document.createElement("div");
  o.id = "spin";
  o.setAttribute("role", "status");
  o.innerHTML = `<div class="spin-stage">${fly.map((b, i) => `<div class="fly" style="--d:${i * 0.1}s;--sx:${(i % 2 ? 1 : -1) * (50 + (i * 37) % 110)}px;--r:${((i * 47) % 80) - 40}deg">${cover(b)}</div>`).join("")}` +
    `<div class="pot"><span>♥</span></div><div class="fly out">${cover(pick)}</div>` +
    `<p class="say"><span class="a">Es wird gezogen …</span><span class="b">Nicht geworden: <b>${esc(pick.title)}</b></span></p></div>`;
  const stop = () => { clearTimeout(t); o.remove(); };
  const end = () => { stop(); after(); };
  const t = setTimeout(end, 5400);
  o.onclick = end;
  document.body.append(o);
  return { stop };
}

export function lostopf(el, ctx) {
  let books = [], last = null;
  let shownAt; // last draw already animated on this device
  let wish = []; // my personal wish list (for the heart buttons)
  let spinner; // running draw animation
  let toast = null, toastTimer; // {at, text}: undo hint after my own draw
  let archOpen = false; // keeps the archive folded/unfolded across live updates
  el.innerHTML = `<div class="titlebar tools"><h1><em>Lostopf</em></h1><button class="ghost" id="add" aria-expanded="false" aria-controls="addbox" aria-label="Vorschlag einreichen" title="Vorschlag einreichen">${icon("plus")}</button></div>
    <div id="addbox" hidden><div id="form"></div><button type="button" class="ghost" id="closeform">Schließen</button></div>
    <div id="top"></div>
    <div id="list"></div><div id="toast" role="status"></div>`;
  const $top = el.querySelector("#top"), $list = el.querySelector("#list"), $toast = el.querySelector("#toast");
  const byId = (id) => books.find((b) => b.id === id);
  const ref = (id) => doc(db, "books", id);
  const key = (b) => `${b.title}|${b.author || ""}`.trim().toLowerCase();
  const heart = (b) => {
    const on = wish.some((w) => key(w) === key(b));
    return `<button class="x ${on ? "fav" : ""}" data-a="heart" data-id="${b.id}" aria-pressed="${on}" aria-label="${on ? "Von meiner Merkliste entfernen" : "Auf meine Merkliste setzen"}">${icon("heart", on ? "on" : "")}</button>`;
  };
  const poolOf = () => books.filter((b) => b.status === "pool");
  const row = (b, extra = "") => `<div class="item">${cover(b)}<div class="grow"><b>${esc(b.title)}</b><span class="mute">${esc(b.author)}</span><br><span class="mute">von ${dot(ctx.who(b.proposedBy))}</span></div>${extra}</div>`;

  bookForm(el.querySelector("#form"), {
    ctx, status: "pool",
    blocked: () => poolOf().filter((b) => b.proposedBy === ctx.me.uid).length >= MAX_PER_PERSON ? `Du hast schon ${MAX_PER_PERSON} Vorschläge im Topf.` : "",
  });
  const $box = el.querySelector("#addbox"), $add = el.querySelector("#add");
  $add.onclick = el.querySelector("#closeform").onclick = () => {
    $box.hidden = !$box.hidden;
    $add.setAttribute("aria-expanded", !$box.hidden);
    $add.innerHTML = icon($box.hidden ? "plus" : "close");
  };

  function render() {
    const pool = poolOf(), win = books.find((b) => b.status === "naechstes");
    const arch = books.filter((b) => b.status === "archiv").sort((a, b) => (b.drawnAt || 0) - (a.drawnAt || 0));
    const lastBook = !win && last && byId(last.bookId); // once a winner is set, the last loser simply sits in the archive

    const pop = last && last.at !== shownAt ? "pop" : "";
    shownAt = last?.at;
    $top.innerHTML =
      (win ? `<section class="card hl ${pop}"><span class="tag">Das neue Buch</span>${row(win, `<button class="x" data-a="back" data-id="${win.id}" aria-label="Zurück in den Lostopf" title="Zurück in den Lostopf">${icon("undo")}</button>`)}<button data-a="read">Als gelesen markieren</button></section>` : "") +
      (lastBook ? `<section class="card ${pop}"><span class="tag">Zuletzt gezogen</span>${row(lastBook)}<p class="mute">Nicht geworden – ab ins Archiv.</p></section>` : "") +
      (win ? "" : `<button class="draw" data-a="draw" ${pool.length < 2 ? "disabled" : ""}><span>${icon("dice")} Nächstes Buch ziehen</span><small>${pool.length} im Topf</small></button>`) +
      (win ? `<p class="mute">Die nächste Ziehung ist möglich, sobald dieses Buch gelesen ist.</p>`
        : pool.length < 2 ? `<p class="mute">Für eine Ziehung braucht es mindestens 2 Vorschläge.</p>` : "");
    if (toast && last?.at !== toast.at) hideToast(); // already undone, or somebody else drew again

    const counts = Object.entries(ctx.members()).map(([uid, m]) => `<span class="chip">${dot(m)} ${pool.filter((b) => b.proposedBy === uid).length}/${MAX_PER_PERSON}</span>`).join("");
    $list.innerHTML = `<h2>Im Lostopf (${pool.length})</h2><div class="chips">${counts}</div>` +
      (pool.map((b) => row(b, heart(b) + (b.proposedBy === ctx.me.uid ? `<button class="x" data-a="del" data-id="${b.id}" aria-label="Vorschlag löschen">${icon("trash")}</button>` : ""))).join("") || `<p class="mute">Noch leer.</p>`) +
      `<details class="more" id="arch" ${archOpen ? "open" : ""}><summary>Archiv (${arch.length})</summary>` +
      (arch.length ? (win ? "" : `<button class="ghost" data-a="refill">Alle zurück in den Lostopf</button>`) +
        arch.map((b) => row(b, `<button class="x" data-a="back" data-id="${b.id}" aria-label="Zurück in den Lostopf" title="Zurück in den Lostopf">${icon("undo")}</button>${heart(b)}<button class="x" data-a="del" data-id="${b.id}" aria-label="Buch löschen">${icon("trash")}</button>`)).join("")
        : `<p class="mute">Noch nichts im Archiv.</p>`) + `</details>`;
    $list.querySelector("#arch").ontoggle = (e) => (archOpen = e.target.open);
  }

  const hideToast = () => { clearTimeout(toastTimer); toast = null; $toast.innerHTML = ""; };
  const showToast = (at, text) => {
    if (last?.at !== at) return;
    toast = { at };
    $toast.innerHTML = `<div class="toast"><span class="grow">${esc(text)}</span><button data-a="undoNow">Rückgängig</button><button class="x" data-a="hideToast" aria-label="Hinweis schließen">${icon("close")}</button></div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 10000);
  };
  async function undoDraw() {
    const batch = writeBatch(db);
    batch.update(ref(last.bookId), { status: "pool" });
    if (last.winnerId) batch.update(ref(last.winnerId), { status: "pool" });
    batch.delete(doc(db, "meta", "lastDraw"));
    await batch.commit();
  }

  const actions = {
    async hideToast() { hideToast(); },
    async undoNow() {
      if (!toast || last?.at !== toast.at) return hideToast();
      const p = undoDraw();
      hideToast();
      await p;
    },
    async heart(id) {
      const b = byId(id), mine = collection(db, "members", ctx.me.uid, "wishlist"), ex = wish.find((w) => key(w) === key(b));
      if (ex) await deleteDoc(doc(db, "members", ctx.me.uid, "wishlist", ex.id));
      else await addDoc(mine, { title: b.title, author: b.author || "", coverUrl: b.coverUrl || "", createdAt: Date.now() });
    },
    async draw() {
      const pool = poolOf();
      if (pool.length < 2 || books.some((b) => b.status === "naechstes")) return;
      const pick = pool[rand(pool.length)], rest = pool.filter((b) => b.id !== pick.id);
      const winnerId = rest.length === 1 ? rest[0].id : null;
      const at = Date.now(), batch = writeBatch(db);
      batch.update(ref(pick.id), { status: "archiv", drawnAt: at });
      if (winnerId) batch.update(ref(winnerId), { status: "naechstes" });
      batch.set(doc(db, "meta", "lastDraw"), { bookId: pick.id, winnerId, by: ctx.me.uid, at });
      spinner?.stop();
      hideToast();
      const done = batch.commit(); // applied locally at once, so `last` is up to date when the toast appears
      spinner = spin(pool, pick, () => setTimeout(showToast, 50, at, winnerId ? `Das neue Buch: ${rest[0].title}` : `Nicht geworden: ${pick.title}`));
      try { await done; } catch (e) { spinner.stop(); throw e; }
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
      const b = byId(id);
      if (b?.status === "naechstes" && !confirm(`„${b.title}“ zurück in den Lostopf legen?`)) return;
      const batch = writeBatch(db);
      batch.update(ref(id), { status: "pool" });
      if (last && (last.bookId === id || last.winnerId === id)) batch.delete(doc(db, "meta", "lastDraw")); // keeps "undo" consistent
      await batch.commit();
    },
    async del(id) {
      const b = byId(id);
      if (!b || !confirm(`„${b.title}“ löschen?`)) return;
      const batch = writeBatch(db);
      batch.delete(ref(id));
      if (last && (last.bookId === id || last.winnerId === id)) batch.delete(doc(db, "meta", "lastDraw")); // keeps "undo" consistent
      await batch.commit();
    },
  };
  // Listen on the per-visit child nodes (not on the shared #view), so handlers never pile up across navigations.
  for (const box of [$top, $list, $toast]) box.addEventListener("click", (e) => {
    const t = e.target.closest("[data-a]");
    if (t) actions[t.dataset.a]?.(t.dataset.id).catch(() => alert("Das hat nicht geklappt. Bist du online?"));
  });

  const subs = [
    onSnapshot(query(collection(db, "books"), where("status", "in", ["pool", "archiv", "naechstes"])), (s) => { books = s.docs.map((d) => ({ id: d.id, ...d.data() })); render(); }),
    onSnapshot(collection(db, "members", ctx.me.uid, "wishlist"), (s) => { wish = s.docs.map((d) => ({ id: d.id, ...d.data() })); render(); }),
    onSnapshot(doc(db, "meta", "lastDraw"), (s) => { last = s.data() || null; render(); }),
  ];
  return () => { subs.forEach((u) => u()); spinner?.stop(); clearTimeout(toastTimer); };
}
