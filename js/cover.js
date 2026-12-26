// Book search. Sources, merged and de-duplicated:
//  - Google Books (German, best results) - only with your own API key in firebase-config.js, because the
//    keyless shared quota is regularly used up ("429 Quota exceeded") and then returns nothing.
//  - Open Library (no key): once as title search, once as broad search.
// One source failing is fine. Uploads are shrunk in the browser and stored as a small data URL inside the
// book document, because Firebase Storage is not free for new projects.
import { firebaseConfig } from "./firebase-config.js";

// Publisher blurb -> plain text, max ~350 characters, cut at a sentence or word boundary.
function shorten(html) {
  const t = (new DOMParser().parseFromString((html || "").replace(/<\/p>|<br\s*\/?>/gi, " "), "text/html").body.textContent || "").replace(/\s+/g, " ").trim();
  if (t.length <= 350) return t;
  const cut = t.slice(0, 350), dot = cut.lastIndexOf(". ");
  return dot > 150 ? cut.slice(0, dot + 1) : cut.slice(0, cut.lastIndexOf(" ")) + " …";
}

// Short summary from Google Books (needs the key). Returns "" if nothing trustworthy is found.
export async function fetchSummary(title, author) {
  if (!firebaseConfig.booksApiKey || !title) return "";
  const norm = (x) => (x || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
  const want = norm(title);
  for (const lang of ["&langRestrict=de", ""]) {
    const q = `intitle:${title}` + (author ? ` inauthor:${author}` : "");
    const r = await fetch("https://www.googleapis.com/books/v1/volumes?maxResults=5&printType=books" + lang + "&key=" + firebaseConfig.booksApiKey + "&q=" + encodeURIComponent(q));
    if (!r.ok) throw new Error("google");
    for (const i of (await r.json()).items || []) {
      const found = norm(i.volumeInfo.title);
      if (i.volumeInfo.description && found && (found.includes(want) || want.includes(found))) return shorten(i.volumeInfo.description);
    }
  }
  return "";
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
