import {
  auth, db, configured, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  doc, getDoc, setDoc, collection, getDocs,
} from "./firebase.js";
import { esc, icon } from "./util.js";
import { start } from "./start.js";
import { lostopf } from "./lostopf.js";
import { bibliothek } from "./bibliothek.js";
import { buch } from "./buch.js";
import { ich } from "./ich.js";

const $view = document.getElementById("view"), $nav = document.querySelector("nav"), $out = document.getElementById("logout");
const routes = { start, lostopf, bibliothek, buch, ich };
// Covers come from third-party servers (Google Books, Open Library/archive.org) that fail now and then: retry once, then show the placeholder.
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains("cover")) return;
  if (img.dataset.retry) return img.replaceWith(Object.assign(document.createElement("div"), { className: img.className.replace("cover", "cover ph"), textContent: "📖", ariaHidden: "true" }));
  img.dataset.retry = "1";
  const u = img.src;
  setTimeout(() => (img.src = u + (u.includes("?") ? "&" : "?") + "r=" + Date.now()), 1500);
}, true);
const NAV_ICONS = { start: "home", lostopf: "dice", bibliothek: "books", ich: "user" };
let ctx = null, cleanup = null;

function route() {
  if (!ctx) return;
  cleanup?.();
  const [name = "start", arg] = location.hash.replace(/^#\/?/, "").split("/");
  const view = routes[name] || start;
  const nav = name === "buch" ? "bibliothek" : name;
  $nav.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.r === nav));
  window.scrollTo(0, 0);
  $view.innerHTML = "";
  $view.classList.remove("in"); void $view.offsetWidth; $view.classList.add("in");
  cleanup = view($view, ctx, arg);
}

function loginScreen() {
  $view.innerHTML = `<div class="login"><img src="assets/logo-full.png" alt="Hardcover &amp; Heartbreaks"><h1>Willkommen</h1></div><form class="card">
    <label>E-Mail<input type="email" name="email" autocomplete="username" required></label>
    <label>Passwort<input type="password" name="pw" autocomplete="current-password" required></label>
    <button>Anmelden</button><p class="msg" role="alert"></p></form>`;
  const f = $view.querySelector("form");
  f.onsubmit = async (e) => {
    e.preventDefault();
    try { await signInWithEmailAndPassword(auth, f.elements.email.value.trim(), f.elements.pw.value); }
    catch { f.querySelector(".msg").textContent = "Anmeldung fehlgeschlagen. E-Mail oder Passwort stimmt nicht."; }
  };
}

// First login: ask for a display name once and store it in members/{uid}.
async function ensureMember(user) {
  const ref = doc(db, "members", user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return snap.data();
  return new Promise((resolve) => {
    $view.innerHTML = `<h1><em>Wie heißt du?</em></h1><form class="card"><label>Name<input name="n" required maxlength="30"></label><button>Weiter</button></form>`;
    $view.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const m = { name: e.target.elements.n.value.trim() };
      await setDoc(ref, m);
      resolve(m);
    };
  });
}

async function boot(user) {
  const me = { uid: user.uid, ...(await ensureMember(user)) };
  let members = {};
  (await getDocs(collection(db, "members"))).forEach((d) => (members[d.id] = d.data()));
  ctx = { me, members: () => members, who: (uid) => members[uid] };
  $nav.hidden = $out.hidden = false;
  $nav.querySelectorAll("a").forEach((a) => a.querySelector(".i") || a.insertAdjacentHTML("afterbegin", icon(NAV_ICONS[a.dataset.r])));
  $out.innerHTML = icon("logout");
  route();
}

if (!configured) {
  $view.innerHTML = `<div class="card"><b>Fast geschafft!</b><p>Trage in <code>js/firebase-config.js</code> die Daten deines Firebase-Projekts ein (siehe README).</p></div>`;
} else {
  addEventListener("hashchange", route);
  $out.onclick = () => signOut(auth);
  onAuthStateChanged(auth, (user) => {
    cleanup?.(); cleanup = null; ctx = null;
    $nav.hidden = $out.hidden = true;
    if (!user) return loginScreen();
    boot(user).catch((e) => ($view.innerHTML = `<div class="card">Das hat nicht geklappt: ${esc(e.code || e.message)}</div>`));
  });
}
