import { db, doc, setDoc, updateDoc, onSnapshot, collection, query, where } from "./firebase.js";
import { esc, cover, dot, download, icon } from "./util.js";
import { ics, googleUrl } from "./ics.js";
import { fillInfo } from "./cover.js";

const day = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const soon = (d) => {
  const n = Math.round((day(d) - day(new Date())) / 864e5);
  return n < 0 ? "" : n === 0 ? "Heute!" : n === 1 ? "Morgen" : `in ${n} Tagen`;
};

export function start(el, ctx) {
  let meeting = null, current = null, editing = false, people = [];

  const draw = () => {
    const past = meeting && new Date(meeting.date) < new Date();
    el.innerHTML = `<h1>Hallo <em>${esc(ctx.me.name)}</em></h1>
      <h2>${past ? "Letztes Treffen" : "Nächstes Treffen"}</h2>
      ${editing ? form() : meetingCard(past)}
      <h2>Unser aktuelles Buch</h2>
      ${current
        ? `<section class="card hl row"><div>${cover(current, "xl")}</div><div class="grow"><span class="tag">Aktuelles Buch</span><h3>${esc(current.title)}</h3><p>${esc(current.author)}</p><p class="mute">vorgeschlagen von ${dot(ctx.who(current.proposedBy))}</p></div></section>${race()}`
        : `<section class="card empty"><img src="assets/logo-mark.png" alt=""><p><b>Noch kein Buch gezogen.</b></p><a class="btn" href="#/lostopf">${icon("dice")} Zum Lostopf</a></section>`}`;
    wire();
  };

  // Reading race: everyone's current page in the current book, furthest on top. Progress is stored on the member document
  // as {bookId, page}, so it resets by itself when a new book is drawn.
  const race = () => {
    const total = current.pages || 0;
    const rows = people.map((p) => ({ ...p, page: p.progress?.bookId === current.id ? p.progress.page || 0 : 0 }))
      .sort((a, b) => b.page - a.page || a.name.localeCompare(b.name, "de"));
    const mine = rows.find((p) => p.uid === ctx.me.uid)?.page || 0;
    return `<section class="card"><h3>Lesefortschritt</h3>
      ${total ? "" : `<p class="mute">Die Seitenzahl fehlt noch. <a href="#/buch/${current.id}">Im Buch ergänzen</a></p>`}
      <ol class="race">${rows.map((p, i) => {
        const f = total ? Math.min(1, p.page / total) : 0;
        return `<li class="lane ${p.uid === ctx.me.uid ? "me" : ""}"><div class="who"><b>${esc(p.name)}</b>${i === 0 && p.page > 0 ? ` <span class="tag">vorn</span>` : ""}<span class="mute">Seite ${p.page}${total ? ` von ${total} · ${Math.round(f * 100)} %` : ""}</span></div>
          <div class="track" style="--pn:${f}"><span class="fill"></span><span class="runner">♥</span></div></li>`;
      }).join("")}</ol>
      <form class="row wrap" data-prog><label>Ich bin auf Seite<input type="number" name="page" min="0" max="${total || 5000}" step="1" inputmode="numeric" required value="${mine}"></label><button>Speichern</button></form>
      <p class="msg" role="status"></p></section>`;
  };

  const meetingCard = (past) => {
    if (!meeting) return `<section class="card empty"><img src="assets/logo-mark.png" alt=""><p><b>Noch kein Termin eingetragen.</b></p><button data-edit>${icon("calendar")} Termin eintragen</button></section>`;
    const d = new Date(meeting.date);
    return `<section class="card ${past ? "" : "hl"}">
      <div class="row">
        <div class="datetile"><span>${esc(d.toLocaleDateString("de-DE", { month: "short" }).replace(".", ""))}</span><b>${d.getDate()}</b></div>
        <div class="grow"><h3 class="when">${esc(d.toLocaleDateString("de-DE", { weekday: "long" }))}</h3>
          <p>${esc(d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }))} Uhr</p>
          <p class="where">${icon("pin")} ${esc(meeting.location || "Ort noch offen")}</p></div>
        ${past ? "" : `<span class="soon">${soon(meeting.date)}</span>`}
      </div>
      ${meeting.notes ? `<p class="mute">${esc(meeting.notes)}</p>` : ""}
      ${past ? "" : `<div class="row wrap" style="margin-top:.8rem"><button data-ics>${icon("calendar")} In Kalender speichern</button><a class="btn ghost" href="${esc(googleUrl(meeting))}" target="_blank" rel="noopener">Google Kalender</a></div>`}
      <p><button class="link" data-edit>Termin bearbeiten</button></p>
    </section>`;
  };

  const form = () => `<form class="card">
      <label>Datum &amp; Uhrzeit<input type="datetime-local" name="date" required value="${esc(meeting?.date || "")}"></label>
      <label>Ort (optional)<input name="location" value="${esc(meeting?.location || "")}"></label>
      <label>Notiz (optional)<input name="notes" value="${esc(meeting?.notes || "")}"></label>
      <div class="row wrap"><button>Speichern</button><button type="button" class="ghost" data-cancel>Abbrechen</button></div>
      <p class="msg" role="status"></p></form>`;

  function wire() {
    el.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => { editing = true; draw(); }));
    el.querySelector("[data-cancel]")?.addEventListener("click", () => { editing = false; draw(); });
    el.querySelector("[data-ics]")?.addEventListener("click", () => download("buchclub-treffen.ics", "text/calendar", ics(meeting)));
    const pf = el.querySelector("form[data-prog]");
    if (pf) pf.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await updateDoc(doc(db, "members", ctx.me.uid), { progress: { bookId: current.id, page: Math.floor(Number(pf.elements.page.value)) } });
      } catch { pf.parentElement.querySelector(".msg").textContent = "Speichern hat nicht geklappt. Bist du online?"; }
    };
    const f = el.querySelector("form:not([data-prog])");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const fe = f.elements;
      try {
        await setDoc(doc(db, "meeting", "next"), { date: fe.date.value, location: fe.location.value.trim(), notes: fe.notes.value.trim(), updatedBy: ctx.me.uid });
        editing = false;
        draw();
      } catch { f.querySelector(".msg").textContent = "Speichern hat nicht geklappt. Bist du online?"; }
    };
  }

  const subs = [
    onSnapshot(doc(db, "meeting", "next"), (s) => { meeting = s.data() || null; if (!editing) draw(); }),
    onSnapshot(query(collection(db, "books"), where("status", "==", "naechstes")), (s) => { current = s.docs[0] ? { id: s.docs[0].id, ...s.docs[0].data() } : null; if (current) fillInfo(current.id, current).catch(() => {}); if (!editing) draw(); }),
    // someone else's update must not reset the page I am typing
    onSnapshot(collection(db, "members"), (s) => { people = s.docs.map((d) => ({ uid: d.id, name: d.data().name || "?", progress: d.data().progress })); if (!editing && document.activeElement?.name !== "page") draw(); }),
  ];
  draw();
  return () => subs.forEach((u) => u());
}
