import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";
import {
  CATEGORIES,
  CATEGORY_KEYS,
  defaultProfile,
  formatCurrency,
  toNumber,
  calculateFinance
} from "./finance-core.js";

const firebaseConfig = {
  apiKey: "AIzaSyC2AB7Q2IFI0fBHs1KWMJKzGYLEOoYNhRA",
  authDomain: "moneymind-5bf14.firebaseapp.com",
  projectId: "moneymind-5bf14",
  storageBucket: "moneymind-5bf14.firebasestorage.app",
  messagingSenderId: "737735798133",
  appId: "1:737735798133:web:bb5c7b2ab756f9048db73c",
  measurementId: "G-D82TLY4Y59"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export {
  CATEGORIES,
  CATEGORY_KEYS,
  defaultProfile,
  formatCurrency,
  toNumber,
  calculateFinance
};

export {
  onAuthStateChanged,
  signOut,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
};

export function userDoc(uid) {
  return doc(db, "users", uid);
}

export function expensesCollection(uid) {
  return collection(db, "users", uid, "expenses");
}

export async function getUserExpenses(uid) {
  const snapshot = await getDocs(query(expensesCollection(uid), orderBy("date", "desc")));
  return snapshot.docs.map((expenseDoc) => ({ id: expenseDoc.id, ...expenseDoc.data() }));
}

export function showStatus(element, message, type = "") {
  if (!element) return;
  element.textContent = message;
  element.className = `status-text ${type}`.trim();
}

export function initTheme() {
  const savedTheme = localStorage.getItem("moneymind-theme");
  const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const theme = savedTheme || preferredTheme;
  document.documentElement.dataset.theme = theme;

  document.querySelectorAll(".theme-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = nextTheme;
      localStorage.setItem("moneymind-theme", nextTheme);
    });
  });
}

export function requireAuth(callback) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      window.location.href = "login.html";
      return;
    }

    callback(user);
  });
}

export function bindLogout(buttonId = "logoutBtn") {
  const button = document.getElementById(buttonId);
  if (!button) return;

  button.addEventListener("click", async () => {
    await signOut(auth);
    window.location.href = "login.html";
  });
}

export async function getUserProfile(uid) {
  const snapshot = await getDoc(userDoc(uid));
  return snapshot.exists() ? { ...defaultProfile, ...snapshot.data() } : { ...defaultProfile };
}

initTheme();
