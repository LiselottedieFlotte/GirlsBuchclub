// Calendar export. Times are "floating" local times, so the event lands at the same
// wall-clock time on the phone that imports it (the club always meets in one timezone).
const p = (n) => String(n).padStart(2, "0");
const fmt = (d) => `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
const esc = (s) => String(s || "").replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const TITLE = "Buchclub-Treffen";

const span = (date) => {
  const s = new Date(date);
  return [s, new Date(+s + 2 * 3600e3)]; // default length: 2 hours
};

export function ics({ date, location, notes }) {
  const [s, e] = span(date);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Buchclub//DE", "BEGIN:VEVENT",
    `UID:${fmt(s)}@buchclub`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART:${fmt(s)}`, `DTEND:${fmt(e)}`,
    `SUMMARY:${TITLE}`, `LOCATION:${esc(location)}`, `DESCRIPTION:${esc(notes)}`,
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}

export function googleUrl({ date, location, notes }) {
  const [s, e] = span(date);
  const q = new URLSearchParams({ action: "TEMPLATE", text: TITLE, dates: `${fmt(s)}/${fmt(e)}`, location: location || "", details: notes || "" });
  return "https://calendar.google.com/calendar/render?" + q;
}
