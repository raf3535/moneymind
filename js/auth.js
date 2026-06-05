import {
  auth,
  userDoc,
  defaultProfile,
  showStatus,
  onAuthStateChanged,
  setDoc,
  serverTimestamp
} from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const authMessage = document.getElementById("authMessage");
const tabButtons = document.querySelectorAll("[data-auth-tab]");
const loginSubmitBtn = loginForm.querySelector("button[type='submit']");
const registerSubmitBtn = registerForm.querySelector("button[type='submit']");

onAuthStateChanged(auth, (user) => {
  if (user) {
    window.location.href = "dashboard.html";
  }
});

tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const selectedTab = button.dataset.authTab;
    tabButtons.forEach((tab) => tab.classList.toggle("active", tab === button));
    loginForm.classList.toggle("hidden", selectedTab !== "login");
    registerForm.classList.toggle("hidden", selectedTab !== "register");
    showStatus(authMessage, "");
  });
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(loginForm);

  try {
    loginSubmitBtn.disabled = true;
    showStatus(authMessage, "Մուտք է կատարվում...");
    await signInWithEmailAndPassword(auth, form.get("email"), form.get("password"));
    showStatus(authMessage, "Հաջող մուտք։", "success");
  } catch (error) {
    showStatus(authMessage, getAuthError(error), "error");
  } finally {
    loginSubmitBtn.disabled = false;
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(registerForm);
  const displayName = String(form.get("name")).trim();

  try {
    registerSubmitBtn.disabled = true;
    showStatus(authMessage, "Հաշիվը ստեղծվում է...");
    const credential = await createUserWithEmailAndPassword(auth, form.get("email"), form.get("password"));
    await updateProfile(credential.user, { displayName });
    await setDoc(userDoc(credential.user.uid), {
      ...defaultProfile,
      displayName,
      email: credential.user.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    showStatus(authMessage, "Հաշիվը ստեղծվեց։", "success");
  } catch (error) {
    showStatus(authMessage, getAuthError(error), "error");
  } finally {
    registerSubmitBtn.disabled = false;
  }
});

function getAuthError(error) {
  const messages = {
    "auth/email-already-in-use": "Այս էլ. փոստով հաշիվ արդեն կա։",
    "auth/invalid-email": "Էլ. փոստը սխալ է։",
    "auth/weak-password": "Գաղտնաբառը պետք է լինի առնվազն 6 նիշ։",
    "auth/invalid-credential": "Էլ. փոստը կամ գաղտնաբառը սխալ է։",
    "auth/network-request-failed": "Ցանցային խնդիր կա։ Փորձեք կրկին։"
  };

  return messages[error.code] || "Գործողությունը չհաջողվեց։ Ստուգեք տվյալները եւ փորձեք կրկին։";
}
