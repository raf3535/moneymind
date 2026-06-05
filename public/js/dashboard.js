import {
  bindLogout,
  requireAuth,
  userDoc,
  expensesCollection,
  CATEGORIES,
  formatCurrency,
  toNumber,
  getUserProfile,
  calculateFinance,
  showStatus,
  setDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot
} from "./firebase.js";
import { createExpense, editExpense, removeExpense } from "./expenses.js";
import { buildRecommendations, getDashboardInsights } from "./financial-assistant.js";

const state = {
  user: null,
  profile: {},
  expenses: [],
  categoryChart: null,
  trendChart: null
};

const profileForm = document.getElementById("profileForm");
const expenseForm = document.getElementById("expenseForm");
const expensesList = document.getElementById("expensesList");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const expenseSubmitBtn = document.getElementById("expenseSubmitBtn");
const profileStatus = document.getElementById("profileStatus");
const expenseStatus = document.getElementById("expenseStatus");
const profileSubmitBtn = profileForm.querySelector("button[type='submit']");
let unsubscribeExpenses = null;

bindLogout();

requireAuth(async (user) => {
  state.user = user;
  document.getElementById("welcomeText").textContent = `${user.displayName || user.email || "Օգտվող"}, ահա ձեր ամսական ֆինանսական պատկերը։`;
  try {
    state.profile = await getUserProfile(user.uid);
    fillProfileForm(state.profile);
    listenExpenses(user.uid);
  } catch (error) {
    showStatus(profileStatus, "Ֆինանսական տվյալները բեռնելը չհաջողվեց։ Ստուգեք Firestore թույլտվությունները։", "error");
  }
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(profileForm);
  const profile = {
    displayName: state.user.displayName || state.profile.displayName || "",
    salary: toNumber(form.get("salary")),
    otherIncome: toNumber(form.get("otherIncome")),
    fixedExpenses: toNumber(form.get("fixedExpenses")),
    loans: toNumber(form.get("loans")),
    debts: toNumber(form.get("debts")),
    savingsGoal: toNumber(form.get("savingsGoal")),
    updatedAt: serverTimestamp()
  };

  try {
    profileSubmitBtn.disabled = true;
    showStatus(profileStatus, "Պահպանվում է...");
    await setDoc(userDoc(state.user.uid), profile, { merge: true });
    state.profile = { ...state.profile, ...profile };
    renderDashboard();
    showStatus(profileStatus, "Պրոֆիլը պահպանվեց։", "success");
  } catch (error) {
    showStatus(profileStatus, "Պրոֆիլը պահպանելը չհաջողվեց։", "error");
  } finally {
    profileSubmitBtn.disabled = false;
  }
});

expenseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(expenseForm);
  const expenseId = form.get("expenseId");

  try {
    expenseSubmitBtn.disabled = true;
    showStatus(expenseStatus, expenseId ? "Փոփոխությունը պահպանվում է..." : "Ծախսը ավելացվում է...");
    if (expenseId) {
      await editExpense(state.user.uid, expenseId, form);
    } else {
      await createExpense(state.user.uid, form);
    }
    resetExpenseForm();
    showStatus(expenseStatus, expenseId ? "Ծախսը թարմացվեց։" : "Ծախսը ավելացվեց։", "success");
  } catch (error) {
    showStatus(expenseStatus, error.message || "Ծախսի գործողությունը չհաջողվեց։", "error");
  } finally {
    expenseSubmitBtn.disabled = false;
  }
});

cancelEditBtn.addEventListener("click", resetExpenseForm);

function listenExpenses(uid) {
  const expensesQuery = query(expensesCollection(uid), orderBy("date", "desc"));

  if (unsubscribeExpenses) unsubscribeExpenses();

  unsubscribeExpenses = onSnapshot(expensesQuery, (snapshot) => {
    state.expenses = snapshot.docs.map((expenseDoc) => ({
      id: expenseDoc.id,
      ...expenseDoc.data()
    }));
    renderDashboard();
  }, () => {
    showStatus(expenseStatus, "Ծախսերը բեռնելը չհաջողվեց։ Ստուգեք Firestore թույլտվությունները։", "error");
  });
}

function fillProfileForm(profile) {
  Object.entries(profile).forEach(([key, value]) => {
    const input = profileForm.elements[key];
    if (input && typeof value !== "object") input.value = value || "";
  });
}

function renderDashboard() {
  const finance = calculateFinance(state.profile, state.expenses);
  const insights = getDashboardInsights(state.profile, state.expenses);

  setText("totalIncome", formatCurrency(finance.totalIncome));
  setText("totalExpenses", formatCurrency(finance.totalExpenses));
  setText("remainingBalance", formatCurrency(finance.remainingBalance));
  setText("savingsRate", `${finance.savingsRate.toFixed(1)}%`);
  setText("healthScore", `${finance.healthScore}`);
  setText("scoreHelper", insights.context.healthLabel);
  setText("currentSavings", formatCurrency(finance.currentSavings));
  setText("sixMonthSavings", formatCurrency(finance.sixMonthSavings));
  setText("yearSavings", formatCurrency(finance.yearSavings));
  setText("healthExplanation", insights.healthExplanation);
  setText("biggestProblem", insights.biggestProblem);
  setText("bestStrength", insights.bestStrength);
  setText("biggestExpenseCategory", insights.biggestExpense);
  setText("recommendedMonthlySavings", insights.recommendedMonthlySavings);
  setText("savingsForecastSummary", insights.savingsForecast);
  setText("debtWarning", insights.debtWarning);
  setText("recommendedBudget", insights.recommendedBudget.text);
  renderScore(finance.healthScore);
  renderGoalProgress(insights.context);

  renderExpenses();
  renderRecommendations(buildRecommendations(state.profile, state.expenses, finance));
  renderMonthlyInsights(insights.monthlyInsights);
  renderCharts();
}

function renderScore(score) {
  const ring = document.getElementById("scoreRing");
  const normalizedScore = Math.max(0, Math.min(100, Number(score) || 0));
  const color = normalizedScore < 40
    ? "var(--danger)"
    : normalizedScore < 70
      ? "var(--warning)"
      : "var(--success)";

  ring.style.setProperty("--score", `${normalizedScore}%`);
  ring.style.setProperty("--score-color", color);
}

function renderGoalProgress(context) {
  const progressBar = document.getElementById("goalProgressBar");
  const progressText = document.getElementById("goalProgressText");
  const monthsText = document.getElementById("goalMonthsText");
  const goal = context.goal || 0;
  const current = context.finance.currentSavings || 0;
  const progress = goal > 0 ? Math.min((current / goal) * 100, 100) : 0;

  progressBar.style.width = `${progress}%`;

  if (!goal) {
    progressText.textContent = "Նպատակ չկա";
    monthsText.textContent = "Լրացրեք խնայողության նպատակը";
    return;
  }

  progressText.textContent = `${formatCurrency(current)} / ${formatCurrency(goal)} (${progress.toFixed(0)}%)`;
  monthsText.textContent = context.goalMonths
    ? `Մոտ ${context.goalMonths} ամիս է մնացել`
    : "Դրական մնացորդ ստեղծեք՝ ժամկետ տեսնելու համար";
}

function renderMonthlyInsights(insights) {
  const container = document.getElementById("monthlyInsights");
  container.replaceChildren();

  if (!insights.length) {
    const empty = document.createElement("p");
    empty.className = "status-text";
    empty.textContent = "Բավարար տվյալներ դեռ չկան։";
    container.append(empty);
    return;
  }

  insights.forEach((insight) => {
    const item = document.createElement("p");
    item.className = `insight-item ${insight.severity}`;
    item.textContent = insight.text;
    container.append(item);
  });
}

function renderExpenses() {
  expensesList.replaceChildren();

  if (!state.expenses.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const icon = document.createElement("div");
    icon.className = "empty-icon";
    icon.textContent = "＋";
    const title = document.createElement("strong");
    title.textContent = "Ծախսեր դեռ չկան";
    const text = document.createElement("p");
    text.textContent = "Ավելացրեք առաջին ծախսը, որպեսզի վահանակը սկսի ցույց տալ իրական վերլուծություն։";
    const cta = document.createElement("button");
    cta.type = "button";
    cta.className = "btn primary small";
    cta.textContent = "Ավելացնել առաջին ծախսը";
    cta.addEventListener("click", () => expenseForm.scrollIntoView({ behavior: "smooth", block: "center" }));
    empty.append(icon, title, text, cta);
    expensesList.append(empty);
    return;
  }

  state.expenses.forEach((expense) => {
    const item = document.createElement("div");
    item.className = "expense-item";

    const content = document.createElement("div");
    const title = document.createElement("span");
    title.className = "expense-title";
    title.textContent = expense.title || "Անանուն ծախս";
    const meta = document.createElement("span");
    meta.className = "expense-meta";
    meta.textContent = `${CATEGORIES[expense.category] || "Այլ"} • ${expense.date || ""}`;
    content.append(title, meta);

    const amount = document.createElement("strong");
    amount.textContent = formatCurrency(expense.amount);

    const actions = document.createElement("div");
    actions.className = "expense-actions";
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.setAttribute("aria-label", "Խմբագրել");
    editButton.textContent = "✎";
    editButton.addEventListener("click", () => startEdit(expense.id));
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete";
    deleteButton.setAttribute("aria-label", "Ջնջել");
    deleteButton.textContent = "×";
    deleteButton.addEventListener("click", async () => {
      try {
        deleteButton.disabled = true;
        await removeExpense(state.user.uid, expense.id);
        showStatus(expenseStatus, "Ծախսը ջնջվեց։", "success");
      } catch (error) {
        showStatus(expenseStatus, "Ծախսը ջնջելը չհաջողվեց։", "error");
        deleteButton.disabled = false;
      }
    });
    actions.append(editButton, deleteButton);

    item.append(content, amount, actions);
    expensesList.append(item);
  });
}

function startEdit(expenseId) {
  const expense = state.expenses.find((item) => item.id === expenseId);
  if (!expense) return;

  expenseForm.elements.expenseId.value = expense.id;
  expenseForm.elements.title.value = expense.title;
  expenseForm.elements.amount.value = expense.amount;
  expenseForm.elements.category.value = expense.category;
  expenseForm.elements.date.value = expense.date;
  expenseSubmitBtn.textContent = "Պահպանել փոփոխությունը";
  cancelEditBtn.classList.remove("hidden");
  expenseForm.scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetExpenseForm() {
  expenseForm.reset();
  expenseForm.elements.expenseId.value = "";
  expenseForm.elements.date.value = new Date().toISOString().slice(0, 10);
  expenseSubmitBtn.textContent = "Ավելացնել";
  cancelEditBtn.classList.add("hidden");
}

function renderRecommendations(recommendations) {
  const container = document.getElementById("recommendations");
  container.replaceChildren();

  recommendations.forEach((item) => {
    const recommendation = document.createElement("div");
    recommendation.className = `recommendation ${item.type}`;
    recommendation.textContent = item.text;
    container.append(recommendation);
  });
}

function renderCharts() {
  if (!window.Chart) {
    return;
  }

  const categoryTotals = Object.keys(CATEGORIES).map((category) => ({
    label: CATEGORIES[category],
    value: state.expenses
      .filter((expense) => expense.category === category)
      .reduce((sum, expense) => sum + toNumber(expense.amount), 0)
  }));

  const monthlyTotals = state.expenses.reduce((totals, expense) => {
    const key = expense.date ? expense.date.slice(0, 7) : "Անհայտ";
    totals[key] = (totals[key] || 0) + toNumber(expense.amount);
    return totals;
  }, {});
  const trendLabels = Object.keys(monthlyTotals).sort();

  const styles = getComputedStyle(document.documentElement);
  const chartText = styles.getPropertyValue("--text").trim();
  const chartGrid = styles.getPropertyValue("--chart-grid").trim() || "rgba(148, 163, 184, 0.14)";

  state.categoryChart = updateChart(state.categoryChart, "categoryChart", {
    type: "doughnut",
    data: {
      labels: categoryTotals.map((item) => item.label),
      datasets: [{
        data: categoryTotals.map((item) => item.value),
        backgroundColor: ["#2dd4bf", "#60a5fa", "#fbbf24", "#fb7185", "#a78bfa", "#94a3b8"],
        borderWidth: 0
      }]
    },
    extraOptions: {
      cutout: "68%"
    }
  }, chartText, chartGrid);

  state.trendChart = updateChart(state.trendChart, "trendChart", {
    type: "line",
    data: {
      labels: trendLabels,
      datasets: [{
        label: "Ծախսեր",
        data: trendLabels.map((label) => monthlyTotals[label]),
        borderColor: "#2dd4bf",
        backgroundColor: "rgba(45, 212, 191, 0.12)",
        fill: true,
        pointBackgroundColor: "#60a5fa",
        pointBorderWidth: 0,
        tension: 0.35
      }]
    }
  }, chartText, chartGrid);
}

function updateChart(existingChart, canvasId, config, chartText = "#e5eef9", chartGrid = "rgba(148, 163, 184, 0.14)") {
  if (existingChart) existingChart.destroy();
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;

  return new window.Chart(ctx, {
    ...config,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      ...config.extraOptions,
      plugins: {
        legend: {
          labels: {
            color: chartText,
            boxWidth: 10,
            boxHeight: 10,
            usePointStyle: true
          }
        }
      },
      scales: config.type === "line" ? {
        x: { ticks: { color: chartText }, grid: { color: chartGrid } },
        y: { ticks: { color: chartText }, grid: { color: chartGrid } }
      } : undefined
    }
  });
}

function setText(id, value) {
  document.getElementById(id).textContent = value;
}

resetExpenseForm();

window.addEventListener("storage", () => renderCharts());
document.querySelector(".theme-toggle")?.addEventListener("click", () => setTimeout(renderCharts, 0));
window.addEventListener("beforeunload", () => {
  if (unsubscribeExpenses) unsubscribeExpenses();
});
