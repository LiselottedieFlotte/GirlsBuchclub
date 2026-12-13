// Book search (Open Library, no API key) and own-cover upload.
// Uploads are shrunk in the browser and stored as a small data URL inside the book
// document, because Firebase Storage is not free for new projects.
export async function searchBooks(q) {
  const r = await fetch("https://openlibrary.org/search.json?limit=6&fields=title,author_name,cover_i&q=" + encodeURIComponent(q));
  if (!r.ok) throw new Error("search failed");
  return (await r.json()).docs.map((d) => ({
    title: d.title,
    author: (d.author_name || [])[0] || "",
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
  }));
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
