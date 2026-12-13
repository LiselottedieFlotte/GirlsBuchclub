import {
  auth, db, configured, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  doc, getDoc, setDoc, collection, getDocs,
} from "./firebase.js";
import { esc } from "./util.js";
import { start } from "./start.js";
import { lostopf } from "./lostopf.js";
import { bibliothek } from "./bibliothek.js";
import { buch } from "./buch.js";

const $view = document.getElementById("view"), $nav = document.querySelector("nav"), $out = document.getElementById("logout");
const routes = { start, lostopf, bibliothek, buch };
const COLORS = ["#9c2f3f", "#2f6f6a", "#c08a2e"];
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
  cleanup = view($view, ctx, arg);
}

function loginScreen() {
  $view.innerHTML = `<h1>Willkommen 📚</h1><form class="card">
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
  const count = (await getDocs(collection(db, "members"))).size;
  return new Promise((resolve) => {
    $view.innerHTML = `<h1>Wie heißt du?</h1><form class="card"><label>Name<input name="n" required maxlength="30"></label><button>Weiter</button></form>`;
    $view.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const m = { name: e.target.elements.n.value.trim(), color: COLORS[count % COLORS.length] };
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
