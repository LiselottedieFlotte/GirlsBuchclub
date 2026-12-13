// Single entry point for all Firebase access.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  initializeFirestore, collection, collectionGroup, doc, getDoc, getDocs, setDoc, addDoc,
  updateDoc, deleteDoc, onSnapshot, query, where, writeBatch,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const configured = !firebaseConfig.apiKey.startsWith("DEIN");
const app = configured ? initializeApp(firebaseConfig) : null;
export const auth = app && getAuth(app);
// Auto-detect long polling: some Safari/network setups break Firestore's default streaming transport,
// which makes live lists load late or only after reloading.
export const db = app && initializeFirestore(app, { experimentalAutoDetectLongPolling: true });

export {
  onAuthStateChanged, signInWithEmailAndPassword, signOut,
  collection, collectionGroup, doc, getDoc, getDocs, setDoc, addDoc,
  updateDoc, deleteDoc, onSnapshot, query, where, writeBatch,
};
