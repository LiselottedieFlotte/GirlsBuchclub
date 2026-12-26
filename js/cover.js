// Book search and book info. Sources, merged and de-duplicated:
//  - Google Books (German, best results) - only with your own API key in firebase-config.js, because the
//    keyless shared quota is regularly used up ("429 Quota exceeded") and then returns nothing.
//  - Open Library (no key): once as title search, once as broad search.
// One source failing is fine. Uploads are shrunk in the browser and stored as a small data URL inside the
// book document, because Firebase Storage is not free for new projects.
import { firebaseConfig } from "./firebase-config.js";
import { db, doc, updateDoc } from "./firebase.js";

// Text helpers: HTML -> plain text, then max ~350 characters, cut at a sentence or word boundary.
const plain = (html) => (new DOMParser().parseFromString((html || "").replace(/<\/p>|<br\s*\/?>/gi, " "), "text/html").body.textContent || "").replace(/\s+/g, " ").trim();
function shorten(t) {
  if (t.length <= 350) return t;
  const cut = t.slice(0, 350), dot = cut.lastIndexOf(". ");
  return dot > 150 ? cut.slice(0, dot + 1) : cut.slice(0, cut.lastIndexOf(" ")) + " …";
}
const norm = (x) => (x || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "");

// Primary source: catalogue of the German National Library (SRU, no key, German titles). Gives page count, ISBN and the
// publisher blurb ("Inhaltstext"). Throws if the service is unreachable; returns {} if the book is not found.
const MARC = "http://www.loc.gov/MARC21/slim";
async function dnb(title, author) {
  const t = title.split(/:| - /)[0].replace(/^(der|die|das|ein|eine|the)\s+/i, "").replace(/"/g, "").trim();
  const last = (author.includes(",") ? author.split(",")[0] : author).trim().split(/\s+/).pop();
  const r = await fetch("https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&maximumRecords=10&recordSchema=MARC21-xml&query=" + encodeURIComponent(`tit="${t}"` + (last ? ` and per=${last}` : "")));
  if (!r.ok) throw new Error("dnb");
  const xml = new DOMParser().parseFromString(await r.text(), "application/xml");
  const field = (rec, tag) => [...rec.getElementsByTagNameNS(MARC, "datafield")].filter((d) => d.getAttribute("tag") === tag);
  const sub = (d, code) => [...d.getElementsByTagNameNS(MARC, "subfield")].find((x) => x.getAttribute("code") === code)?.textContent || "";
  const out = {};
  for (const rec of xml.getElementsByTagNameNS(MARC, "record")) {
    const f245 = field(rec, "245")[0];
    if (!f245 || !norm(sub(f245, "a")).includes(norm(t)) && !norm(t).includes(norm(sub(f245, "a")))) continue;
    out.pages ||= Number((sub(field(rec, "300")[0] || rec, "a").match(/(\d+)\s*(?:Seiten|S\.)/) || [])[1]) || 0;
    out.isbn ||= sub(field(rec, "020")[0] || rec, "a");
    out.blurb ||= field(rec, "856").filter((d) => sub(d, "3") === "Inhaltstext").map((d) => sub(d, "u"))[0] || "";
  }
  if (out.blurb) {
    try {
      const b = await fetch(out.blurb);
      if (b.ok) out.summary = shorten(plain(await b.text()).replace(/\s*Quelle\/Source:.*$/i, ""));
    } catch { /* blurb is optional */ }
  }
  return out;
}

// Fallback for the summary: Google Books (needs the key). Returns "" if nothing trustworthy is found.
async function googleSummary(title, author) {
  if (!firebaseConfig.booksApiKey) return "";
  const want = norm(title);
  for (const lang of ["&langRestrict=de", ""]) {
    const q = `intitle:${title}` + (author ? ` inauthor:${author}` : "");
    const r = await fetch("https://www.googleapis.com/books/v1/volumes?maxResults=5&printType=books" + lang + "&key=" + firebaseConfig.booksApiKey + "&q=" + encodeURIComponent(q));
    if (!r.ok) throw new Error("google");
    for (const i of (await r.json()).items || []) {
      const found = norm(i.volumeInfo.title);
      if (i.volumeInfo.description && found && (found.includes(want) || want.includes(found))) return shorten(plain(i.volumeInfo.description));
    }
  }
  return "";
}

export async function fetchInfo(title, author = "") {
  let info = {}, reached = false;
  try { info = await dnb(title, author); reached = true; } catch { /* service down or blocked */ }
  if (!info.summary) info.summary = await googleSummary(title, author).catch(() => "");
  return { ...info, reached };
}

// Fills summary, page count and (if missing) cover of a book once. Values someone already set or cleared are never overwritten.
const tried = new Set();
const imageOk = (u) => new Promise((res) => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = u; });
export async function fillInfo(id, b) {
  if (b.infoTried || tried.has(id)) return;
  tried.add(id);
  const i = await fetchInfo(b.title, b.author || ""), up = {};
  if (b.summary === undefined && i.summary) up.summary = i.summary;
  if (b.pages === undefined && i.pages) up.pages = i.pages;
  if (!b.coverUrl && i.isbn && await imageOk(`https://covers.openlibrary.org/b/isbn/${i.isbn}-M.jpg?default=false`)) up.coverUrl = `https://covers.openlibrary.org/b/isbn/${i.isbn}-M.jpg`;
  if (i.reached) up.infoTried = true; // only when the catalogue answered; otherwise try again next time
  if (Object.keys(up).length) await updateDoc(doc(db, "books", id), up);
}

async function googleBooks(q) {
  if (!firebaseConfig.booksApiKey) return [];
  const r = await fetch("https://www.googleapis.com/books/v1/volumes?maxResults=8&printType=books&langRestrict=de&key=" + firebaseConfig.booksApiKey + "&q=" + encodeURIComponent(q));
  if (!r.ok) throw new Error("google");
  return ((await r.json()).items || []).map((i) => ({
    title: [i.volumeInfo.title, i.volumeInfo.subtitle].filter(Boolean).join(": "),
    author: (i.volumeInfo.authors || [])[0] || "",
    coverUrl: (i.volumeInfo.imageLinks?.thumbnail || "").replace("http://", "https://"),
  }));
}

async function openLibrary(field, q) {
  const r = await fetch(`https://openlibrary.org/search.json?limit=6&fields=title,author_name,cover_i&${field}=` + encodeURIComponent(q));
  if (!r.ok) throw new Error("openlibrary");
  return (await r.json()).docs.map((d) => ({
    title: d.title,
    author: (d.author_name || [])[0] || "",
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
  }));
}

export async function searchBooks(q) {
  const res = await Promise.allSettled([googleBooks(q), openLibrary("title", q), openLibrary("q", q)]);
  if (res.every((r) => r.status === "rejected")) throw new Error("search failed");
  const seen = new Set();
  return res.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((h) => {
    const k = (h.title + "|" + h.author).toLowerCase();
    return h.title && !seen.has(k) && seen.add(k);
  }).slice(0, 10);
}

export function fileToCover(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 300 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = () => reject(new Error("image failed"));
    img.src = URL.createObjectURL(file);
  });
}
