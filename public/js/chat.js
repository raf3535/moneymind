import {
  bindLogout,
  requireAuth,
  getUserProfile,
  getUserExpenses
} from "./firebase.js";
import { askAssistant } from "./financial-assistant.js";

const state = {
  user: null,
  profile: {},
  expenses: [],
  history: []
};

const chatMessages = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const chatStatus = document.getElementById("chatStatus");
const loadingIndicator = document.getElementById("loadingIndicator");
const clearChatBtn = document.getElementById("clearChatBtn");
const sendButton = chatForm.querySelector("button[type='submit']");
sendButton.disabled = true;
chatForm.elements.question.disabled = true;

bindLogout();

requireAuth(async (user) => {
  state.user = user;
  state.history = loadHistory(user.uid);
  renderHistory();
  sendButton.disabled = false;
  chatForm.elements.question.disabled = false;
});

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    if (sendButton.disabled) return;
    chatForm.elements.question.value = button.dataset.prompt;
    chatForm.requestSubmit();
  });
});

clearChatBtn.addEventListener("click", () => {
  if (!state.user) return;
  state.history = [];
  localStorage.removeItem(getHistoryKey(state.user.uid));
  chatMessages.replaceChildren();
  addMessage("Զրույցի պատմությունը մաքրվեց։ Կարող եք սկսել նոր հարցից։", "assistant");
});

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = chatForm.elements.question.value.trim();
  if (!question) return;

  addMessage(question, "user");
  saveMessage(question, "user");
  chatForm.reset();
  setLoading(true);
  setStatus("");

  try {
    const answer = await askAssistantWithFreshData(question);
    addMessage(answer, "assistant");
    saveMessage(answer, "assistant");
    setStatus("");
  } catch (error) {
    const message = "Տվյալները վերլուծել չհաջողվեց։ Ստուգեք կապը Firestore-ի հետ եւ փորձեք կրկին։";
    addMessage(message, "assistant");
    saveMessage(message, "assistant");
    setStatus(message, "error");
  } finally {
    setLoading(false);
  }
});

async function askAssistantWithFreshData(question) {
  await refreshFinancialData();
  return askAssistant(question, state.profile, state.expenses);
}

async function refreshFinancialData() {
  state.profile = await getUserProfile(state.user.uid);
  state.expenses = await getUserExpenses(state.user.uid);
}

function addMessage(text, role) {
  const message = document.createElement("div");
  message.className = `message ${role}`;
  message.textContent = text;
  chatMessages.appendChild(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderHistory() {
  if (!state.history.length) return;
  chatMessages.replaceChildren();
  state.history.forEach((item) => addMessage(item.text, item.role));
}

function saveMessage(text, role) {
  state.history.push({
    text,
    role,
    createdAt: new Date().toISOString()
  });

  const trimmedHistory = state.history.slice(-40);
  state.history = trimmedHistory;
  localStorage.setItem(getHistoryKey(state.user.uid), JSON.stringify(trimmedHistory));
}

function loadHistory(uid) {
  try {
    const parsedHistory = JSON.parse(localStorage.getItem(getHistoryKey(uid))) || [];
    return Array.isArray(parsedHistory)
      ? parsedHistory
          .filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.text === "string")
          .slice(-40)
      : [];
  } catch (error) {
    return [];
  }
}

function getHistoryKey(uid) {
  return `moneymind-chat-history-${uid}`;
}

function setLoading(isLoading) {
  loadingIndicator.classList.toggle("hidden", !isLoading);
  sendButton.disabled = isLoading;
  chatForm.elements.question.disabled = isLoading;
}

function setStatus(text, type = "") {
  chatStatus.textContent = text;
  chatStatus.className = `status-text ${type}`.trim();
}
