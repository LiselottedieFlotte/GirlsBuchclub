import { db, doc, setDoc, updateDoc, onSnapshot, collection, query, where } from "./firebase.js";
import { esc, cover, dot, download, icon } from "./util.js";
import { ics, googleUrl } from "./ics.js";
import { fillInfo } from "./cover.js";

// One calendar button: Android opens Google Calendar, everything else gets the .ics file.
const ANDROID = /Android/i.test(navigator.userAgent);
const day = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const soon = (d) => {
  const n = Math.round((day(d) - day(new Date())) / 864e5);
  return n < 0 ? "" : n === 0 ? "Heute!" : n === 1 ? "Morgen" : `in ${n} Tagen`;
};

// "last updated" in the reading race
const ago = (t) => {
  if (!t) return "";
  if (Date.now() - t < 36e5) return "gerade eben";
  const n = Math.round((day(new Date()) - day(t)) / 864e5);
  return n <= 0 ? "heute" : n === 1 ? "gestern" : `vor ${n} Tagen`;
};
// Faces from the group chat picture, matched by member name; anybody else gets their initial.
const FACES = ["alicia", "lisa", "theresa"];
const face = (name) => {
  const n = name.trim().toLowerCase().split(/\s/)[0];
  return FACES.includes(n) ? `<img src="assets/face-${n}.jpg" alt="">` : esc(name.slice(0, 1).toUpperCase());
};

export function start(el, ctx) {
  let meeting = null, current = null, editing = false, people = [];
  let pend = null, timer; // my new page {bookId, page, at} until it is saved
  const shown = {}; // uid -> last drawn position, so runners move on from there
  el.innerHTML = `<h1>Hallo <em>${esc(ctx.me.name)}</em></h1><div id="book"></div><div id="meet"></div>`;
  const $book = el.querySelector("#book"), $meet = el.querySelector("#meet");

  const drawBook = () => {
    const total = current?.pages || 0;
    $book.innerHTML = current
      ? `<section class="card hl"><a class="row now" href="#/buch/${current.id}">${cover(current)}<div class="grow"><span class="tag">Das lesen wir gerade</span><h3>${esc(current.title)}</h3><p class="mute">${esc(current.author)}${total ? `, ${total} Seiten` : ""}</p><p class="mute">vorgeschlagen von ${dot(ctx.who(current.proposedBy))}</p></div></a>
          <ol class="race"></ol>
          ${total ? "" : `<p class="mute">Die Seitenzahl fehlt noch. <a href="#/buch/${current.id}">Im Buch ergänzen</a></p>`}
          <div class="prog"><div class="row"><label class="grow" for="page">Ich bin auf Seite</label><b id="saved" role="status"></b></div>
            <div class="steps"><button class="ghost" data-step="-10">−10</button><input type="number" id="page" name="page" min="0" max="${total || 5000}" step="1" inputmode="numeric"><button data-step="10">+10</button><button data-step="25">+25</button></div>
            ${total ? `<button class="ghost" data-step="${total}">Fertig gelesen</button>` : ""}</div></section>`
      : `<section class="card empty"><img src="assets/logo-mark.png" alt=""><p><b>Noch kein Buch gezogen.</b></p><a class="btn" href="#/lostopf">${icon("dice")} Zum Lostopf</a></section>`;
    if (!current) return;
    $book.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => setPage(myPage() + Number(b.dataset.step))));
    $book.querySelector("#page").onchange = (e) => setPage(Number(e.target.value));
    drawRace();
  };

  // Reading race: everyone's current page in the current book, furthest on top. Progress is stored on the member document
  // as {bookId, page, at}, so it resets by itself when a new book is drawn.
  const progressOf = (p) => {
    const g = p.uid === ctx.me.uid && pend ? pend : p.progress;
    return g?.bookId === current.id ? g : null;
  };
  const myPage = () => progressOf(people.find((p) => p.uid === ctx.me.uid) || { uid: ctx.me.uid })?.page || 0;
  const drawRace = () => {
    const total = current.pages || 0;
    const rows = people.map((p) => ({ ...p, page: progressOf(p)?.page || 0, at: progressOf(p)?.at }))
      .sort((a, b) => b.page - a.page || a.name.localeCompare(b.name, "de"));
    // without a page count the leader sets the scale, so the race still shows who is ahead
    const scale = total || Math.max(100, (rows[0]?.page || 0) * 1.25);
    $book.querySelector(".race").innerHTML = rows.map((p, i) => {
      const f = Math.min(1, p.page / scale), from = shown[p.uid] ?? 0;
      shown[p.uid] = f;
      return `<li class="lane ${p.uid === ctx.me.uid ? "me" : ""}"><div class="who"><b>${esc(p.name)}</b>${i === 0 && p.page > 0 ? `<span class="tag">vorn</span>` : ""}<span class="mute">${ago(p.at)}</span></div>
        <div class="run"><div class="track" style="--pn:${f};--from:${from}"><span class="fill"></span><span class="runner" aria-hidden="true">${face(p.name)}</span></div><span class="pg">S. ${p.page}${total ? ` / ${total}` : ""}</span></div></li>`;
    }).join("");
    const input = $book.querySelector("#page");
    if (document.activeElement !== input) input.value = myPage(); // never reset the page I am typing
  };

  const status = (t) => { const s = $book.querySelector("#saved"); if (s) s.textContent = t; };
  // Several quick taps become one write.
  function setPage(n) {
    const page = Math.max(0, Math.min(current.pages || 5000, Math.floor(n) || 0));
    pend = { bookId: current.id, page, at: Date.now() };
    $book.querySelector("#page").value = page;
    drawRace();
    status("Speichert …");
    clearTimeout(timer);
    timer = setTimeout(save, 700);
  }
  async function save() {
    clearTimeout(timer);
    timer = null;
    const mine = pend;
    if (!mine) return;
    try {
      await updateDoc(doc(db, "members", ctx.me.uid), { progress: mine });
      if (pend !== mine) return; // tapped again meanwhile
      const me = people.find((p) => p.uid === ctx.me.uid);
      if (me) me.progress = mine;
      pend = null;
      status("Gespeichert");
    } catch {
      if (pend !== mine) return;
      pend = null;
      if (current) drawRace();
      status("Nicht gespeichert. Bist du online?");
    }
  }

  const drawMeet = () => {
    $meet.innerHTML = editing ? form() : meetingCard(meeting && new Date(meeting.date) < new Date());
    wire();
  };

  const meetingCard = (past) => {
    if (!meeting) return `<section class="card empty"><img src="assets/logo-mark.png" alt=""><p><b>Noch kein Termin eingetragen.</b></p><button data-edit>${icon("calendar")} Termin eintragen</button></section>`;
    const d = new Date(meeting.date);
    const left = soon(meeting.date);
    return `<section class="card">
      <div class="row">
        <div class="datetile"><span>${esc(d.toLocaleDateString("de-DE", { month: "short" }).replace(".", ""))}</span><b>${d.getDate()}</b></div>
        <div class="grow"><p class="mute">${past ? "Letztes Treffen" : `Nächstes Treffen${left ? `, ${left}` : ""}`}</p>
          <h3>${esc(d.toLocaleDateString("de-DE", { weekday: "long" }))}, ${esc(d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }))} Uhr</h3>
          <p class="where">${icon("pin")} ${esc(meeting.location || "Ort noch offen")}</p></div>
      </div>
      ${meeting.notes ? `<p class="mute">${esc(meeting.notes)}</p>` : ""}
      <div class="row" style="margin-top:.8rem">${past ? "" : ANDROID
        ? `<a class="btn grow" href="${esc(googleUrl(meeting))}" target="_blank" rel="noopener">${icon("calendar")} Zum Kalender</a>`
        : `<button class="grow" data-ics>${icon("calendar")} Zum Kalender</button>`}<button class="ghost" data-edit>${past ? "Neuen Termin eintragen" : "Ändern"}</button></div>
    </section>`;
  };

  const form = () => `<form class="card">
      <label>Datum &amp; Uhrzeit<input type="datetime-local" name="date" required value="${esc(meeting?.date || "")}"></label>
      <label>Ort (optional)<input name="location" value="${esc(meeting?.location || "")}"></label>
      <label>Notiz (optional)<input name="notes" value="${esc(meeting?.notes || "")}"></label>
      <div class="row wrap"><button>Speichern</button><button type="button" class="ghost" data-cancel>Abbrechen</button></div>
      <p class="msg" role="status"></p></form>`;

  function wire() {
    $meet.querySelector("[data-edit]")?.addEventListener("click", () => { editing = true; drawMeet(); });
    $meet.querySelector("[data-cancel]")?.addEventListener("click", () => { editing = false; drawMeet(); });
    $meet.querySelector("[data-ics]")?.addEventListener("click", () => download("buchclub-treffen.ics", "text/calendar", ics(meeting)));
    const f = $meet.querySelector("form");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const fe = f.elements;
      try {
        await setDoc(doc(db, "meeting", "next"), { date: fe.date.value, location: fe.location.value.trim(), notes: fe.notes.value.trim(), updatedBy: ctx.me.uid });
        editing = false;
        drawMeet();
      } catch { f.querySelector(".msg").textContent = "Speichern hat nicht geklappt. Bist du online?"; }
    };
  }

  const subs = [
    onSnapshot(doc(db, "meeting", "next"), (s) => { meeting = s.data() || null; if (!editing) drawMeet(); }),
    onSnapshot(query(collection(db, "books"), where("status", "==", "naechstes")), (s) => { current = s.docs[0] ? { id: s.docs[0].id, ...s.docs[0].data() } : null; if (current) fillInfo(current.id, current).catch(() => {}); drawBook(); }),
    onSnapshot(collection(db, "members"), (s) => { people = s.docs.map((d) => ({ uid: d.id, name: d.data().name || "?", progress: d.data().progress })); if (current) drawRace(); }),
  ];
  return () => { subs.forEach((u) => u()); if (timer) save(); }; // do not lose a tap made just before leaving
}
