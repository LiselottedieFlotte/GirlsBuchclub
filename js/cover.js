// Book search. Sources, merged and de-duplicated:
//  - Google Books (German, best results) - only with your own API key in firebase-config.js, because the
//    keyless shared quota is regularly used up ("429 Quota exceeded") and then returns nothing.
//  - Open Library (no key): once as title search, once as broad search.
// One source failing is fine. Uploads are shrunk in the browser and stored as a small data URL inside the
// book document, because Firebase Storage is not free for new projects.
import { firebaseConfig } from "./firebase-config.js";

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
