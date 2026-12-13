import { db, doc, setDoc, onSnapshot, collection, query, where } from "./firebase.js";
import { esc, cover, dot, download } from "./util.js";
import { ics, googleUrl } from "./ics.js";

const when = (d) =>
  new Date(d).toLocaleString("de-DE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) + " Uhr";

export function start(el, ctx) {
  let meeting = null, current = null, editing = false;

  const draw = () => {
    const past = meeting && new Date(meeting.date) < new Date();
    el.innerHTML = `<h1>Hallo ${esc(ctx.me.name)} 👋</h1>
      <h2>${past ? "Letztes Treffen" : "Nächstes Treffen"}</h2>
      ${editing ? form() : meetingCard(past)}
      <h2>Unser aktuelles Buch</h2>
      ${current ? `<div class="card hl row">${cover(current, "l")}<div class="grow"><b>${esc(current.title)}</b><br>${esc(current.author)}<p class="mute">vorgeschlagen von ${dot(ctx.who(current.proposedBy))}</p></div></div>`
        : `<div class="card mute">Noch kein Buch gezogen. Im <a href="#/lostopf">Lostopf</a> geht's los.</div>`}`;
    wire();
  };

  const meetingCard = (past) => !meeting
    ? `<div class="card"><p class="mute">Noch kein Termin eingetragen.</p><button data-edit>Termin eintragen</button></div>`
    : `<div class="card ${past ? "" : "hl"}">
        <b>${esc(when(meeting.date))}</b>
        <p>📍 ${esc(meeting.location || "Ort noch offen")}</p>
        ${meeting.notes ? `<p class="mute">${esc(meeting.notes)}</p>` : ""}
        ${past ? "" : `<div class="row"><button data-ics>In Kalender speichern</button><a href="${esc(googleUrl(meeting))}" target="_blank" rel="noopener">Google Kalender</a></div>`}
        <p><button class="link" data-edit>Bearbeiten</button></p>
      </div>`;

  const form = () => `<form class="card">
      <label>Datum &amp; Uhrzeit<input type="datetime-local" name="date" required value="${esc(meeting?.date || "")}"></label>
      <label>Ort (optional)<input name="location" value="${esc(meeting?.location || "")}"></label>
      <label>Notiz (optional)<input name="notes" value="${esc(meeting?.notes || "")}"></label>
      <div class="row"><button>Speichern</button><button type="button" class="ghost" data-cancel>Abbrechen</button></div>
      <p class="msg" role="status"></p></form>`;

  function wire() {
    el.querySelector("[data-edit]")?.addEventListener("click", () => { editing = true; draw(); });
    el.querySelector("[data-cancel]")?.addEventListener("click", () => { editing = false; draw(); });
    el.querySelector("[data-ics]")?.addEventListener("click", () => download("buchclub-treffen.ics", "text/calendar", ics(meeting)));
    const f = el.querySelector("form");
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
    onSnapshot(query(collection(db, "books"), where("status", "==", "naechstes")), (s) => { current = s.docs[0] ? { id: s.docs[0].id, ...s.docs[0].data() } : null; if (!editing) draw(); }),
  ];
  draw();
  return () => subs.forEach((u) => u());
}
