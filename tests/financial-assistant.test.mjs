import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  calculateFinance,
  formatCurrency,
  normalizeExpenseInput
} from "../js/finance-core.js";
import {
  FINANCIAL_RULES,
  askAssistant,
  createFinancialContext,
  evaluateFinancialRules,
  getDashboardInsights,
  getHealthLabel
} from "../js/financial-assistant.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const results = [];

function read(relativePath) {
  return readFileSync(path.join(root, relativePath), "utf8");
}

function exists(relativePath) {
  return existsSync(path.join(root, relativePath));
}

function test(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
  } catch (error) {
    results.push({ name, status: "FAIL", message: error.message });
  }
}

const healthyProfile = {
  salary: 600000,
  otherIncome: 80000,
  fixedExpenses: 160000,
  loans: 30000,
  debts: 10000,
  savingsGoal: 1000000
};

const healthyExpenses = [
  { title: "Սնունդ", amount: 90000, category: "Food", date: "2026-04-05" },
  { title: "Տրանսպորտ", amount: 35000, category: "Transport", date: "2026-04-12" },
  { title: "Գնում", amount: 55000, category: "Shopping", date: "2026-05-04" },
  { title: "Ժամանց", amount: 25000, category: "Entertainment", date: "2026-05-07" },
  { title: "Կոմունալ", amount: 30000, category: "Bills", date: "2026-05-09" }
];

test("project contains required application files", () => {
  [
    "index.html",
    "login.html",
    "dashboard.html",
    "chat.html",
    "css/style.css",
    "js/firebase.js",
    "js/auth.js",
    "js/dashboard.js",
    "js/expenses.js",
    "js/chat.js",
    "js/finance-core.js",
    "js/financial-assistant.js",
    "firestore.rules"
  ].forEach((file) => assert.ok(exists(file), `${file} is missing`));
});

test("all local JavaScript modules pass syntax checks", () => {
  [
    "js/firebase.js",
    "js/auth.js",
    "js/dashboard.js",
    "js/expenses.js",
    "js/chat.js",
    "js/finance-core.js",
    "js/financial-assistant.js"
  ].forEach((file) => execFileSync("node", ["--check", file], { cwd: root, stdio: "pipe" }));
});

test("assistant has at least 100 financial rules", () => {
  assert.ok(FINANCIAL_RULES.length >= 100, `Expected at least 100 rules, found ${FINANCIAL_RULES.length}`);
});

test("rules cover savings, expense, debt, goal, and health domains", () => {
  const groups = new Set(FINANCIAL_RULES.map((rule) => rule.group));
  ["savings", "expense", "debt", "goal", "health", "car", "rent", "purchase", "budget"].forEach((group) => {
    assert.ok(groups.has(group), `Missing ${group} rules`);
  });
});

test("savings calculations are correct", () => {
  const finance = calculateFinance(healthyProfile, healthyExpenses);
  assert.equal(finance.totalIncome, 680000);
  assert.equal(finance.variableExpenses, 235000);
  assert.equal(finance.totalExpenses, 435000);
  assert.equal(finance.remainingBalance, 245000);
  assert.equal(finance.currentSavings, 245000);
  assert.equal(finance.sixMonthSavings, 1470000);
  assert.equal(finance.yearSavings, 2940000);
});

test("debt calculations are represented in context", () => {
  const context = createFinancialContext(healthyProfile, healthyExpenses);
  assert.equal(context.debtTotal, 40000);
  assert.equal(Number(context.debtToIncomeRatio.toFixed(1)), 5.9);
});

test("financial score is clamped and responds to risk", () => {
  const healthy = calculateFinance(healthyProfile, healthyExpenses);
  const risky = calculateFinance(
    { salary: 200000, otherIncome: 0, fixedExpenses: 220000, loans: 120000, debts: 90000, savingsGoal: 500000 },
    [{ amount: 80000, category: "Food", date: "2026-06-01" }]
  );

  assert.ok(healthy.healthScore >= 0 && healthy.healthScore <= 100);
  assert.ok(risky.healthScore >= 0 && risky.healthScore <= 100);
  assert.ok(healthy.healthScore > risky.healthScore);
});

test("health labels map scores to Armenian status levels", () => {
  assert.equal(getHealthLabel(90), "Գերազանց");
  assert.equal(getHealthLabel(75), "Լավ");
  assert.equal(getHealthLabel(55), "Միջին");
  assert.equal(getHealthLabel(35), "Թույլ");
  assert.equal(getHealthLabel(10), "Կրիտիկական");
});

test("goal forecasting estimates months to goal", () => {
  const context = createFinancialContext(healthyProfile, healthyExpenses);
  assert.equal(context.goalMonths, 5);
  const answer = askAssistant("Որքա՞ն ժամանակում կհասնեմ իմ նպատակին", healthyProfile, healthyExpenses);
  assert.ok(answer.includes("5 ամս"));
});

test("assistant responds to savings questions with personalized values", () => {
  const answer = askAssistant("Ինչպե՞ս խնայել ավելին", healthyProfile, healthyExpenses);
  assert.match(answer, /245\s*000 ֏/);
  assert.ok(answer.includes("խնայողության"));
});

test("assistant responds to debt questions with debt ratio", () => {
  const answer = askAssistant("Վերլուծիր իմ պարտքերն ու վարկերը", healthyProfile, healthyExpenses);
  assert.match(answer, /40\s*000 ֏/);
  assert.ok(answer.includes("5.9%"));
});

test("assistant responds to expense questions with biggest category", () => {
  const answer = askAssistant("Վերլուծիր իմ ծախսերը", healthyProfile, healthyExpenses);
  assert.ok(answer.includes("Սնունդ"));
  assert.match(answer, /90\s*000 ֏/);
});

test("assistant returns critical guidance for negative balance", () => {
  const answer = askAssistant(
    "Ինչ վիճակում եմ",
    { salary: 150000, otherIncome: 0, fixedExpenses: 190000, loans: 50000, debts: 20000, savingsGoal: 300000 },
    [{ amount: 60000, category: "Entertainment", date: "2026-06-01" }]
  );
  assert.ok(answer.includes("Ծախսերը") || answer.includes("կրիտիկական") || answer.includes("բացասական"));
});

test("assistant congratulates debt-free users", () => {
  const answer = askAssistant(
    "Պարտքերի մասին ասա",
    { salary: 400000, otherIncome: 0, fixedExpenses: 100000, loans: 0, debts: 0, savingsGoal: 0 },
    [{ amount: 50000, category: "Food", date: "2026-06-01" }]
  );
  assert.ok(answer.includes("պարտք") || answer.includes("վարկ"));
  assert.ok(answer.includes("չունեք") || answer.includes("չկան"));
});

test("dashboard insights expose health explanation, biggest expense, forecast, and budget", () => {
  const insights = getDashboardInsights(healthyProfile, healthyExpenses);
  assert.ok(insights.healthExplanation.length > 10);
  assert.ok(insights.biggestProblem.length > 10);
  assert.ok(insights.bestStrength.length > 10);
  assert.ok(insights.biggestExpense.includes("Սնունդ"));
  assert.ok(insights.savingsForecast.includes("12 ամիս"));
  assert.match(insights.recommendedMonthlySavings, /֏/);
  assert.ok(insights.debtWarning.length > 10);
  assert.ok(insights.recommendedBudget.text.includes("Առաջարկվող"));
  assert.ok(insights.monthlyInsights.length > 0);
});

test("assistant handles car buying questions", () => {
  const answer = askAssistant("Կարո՞ղ եմ մեքենա գնել", healthyProfile, healthyExpenses);
  assert.ok(answer.includes("մեքեն"));
  assert.match(answer, /բյուջ|սպասարկ|վառելիք/);
});

test("assistant handles rent questions", () => {
  const answer = askAssistant("Կարո՞ղ եմ տուն վարձել", healthyProfile, healthyExpenses);
  assert.ok(answer.includes("վարձ"));
  assert.match(answer, /30|35|շեմ|եկամուտ/);
});

test("assistant handles custom translit Armenian questions", () => {
  const answer = askAssistant("partq ev vark inch anem", healthyProfile, healthyExpenses);
  assert.ok(answer.includes("պարտ") || answer.includes("Պարտ"));
  assert.match(answer, /40\s*000 ֏|5\.9%/);
});

test("assistant handles low savings case", () => {
  const answer = askAssistant(
    "xnayel inchpes",
    { salary: 200000, otherIncome: 0, fixedExpenses: 150000, loans: 0, debts: 0, savingsGoal: 0 },
    [{ amount: 45000, category: "Food", date: "2026-06-01" }]
  );
  assert.match(answer, /5\.0%|10%|խնայ/);
});

test("assistant handles high debt case", () => {
  const answer = askAssistant(
    "Պարտքերս վտանգավո՞ր են",
    { salary: 250000, otherIncome: 0, fixedExpenses: 100000, loans: 180000, debts: 60000, savingsGoal: 0 },
    [{ amount: 50000, category: "Food", date: "2026-06-01" }]
  );
  assert.match(answer, /բեռ|ռիսկ|պարտ/);
});

test("expense validation accepts real user input", () => {
  const expense = normalizeExpenseInput({
    title: "  Սուպերմարկետ ",
    amount: "12800",
    category: "Food",
    date: "2026-06-05"
  });

  assert.deepEqual(expense, {
    title: "Սուպերմարկետ",
    amount: 12800,
    category: "Food",
    date: "2026-06-05"
  });
});

test("expense validation rejects invalid input", () => {
  assert.throws(() => normalizeExpenseInput({ title: "", amount: 1000, category: "Food", date: "2026-06-05" }));
  assert.throws(() => normalizeExpenseInput({ title: "Taxi", amount: 0, category: "Transport", date: "2026-06-05" }));
  assert.throws(() => normalizeExpenseInput({ title: "Taxi", amount: 1000, category: "Bad", date: "2026-06-05" }));
  assert.throws(() => normalizeExpenseInput({ title: "Taxi", amount: 1000, category: "Transport", date: "06/05/2026" }));
});

test("formatCurrency uses dram suffix", () => {
  assert.match(formatCurrency(12500), /^12\s*500 ֏$/);
});

test("runtime code has no external AI provider dependencies", () => {
  const runtime = [
    "js/firebase.js",
    "js/chat.js",
    "js/dashboard.js",
    "js/financial-assistant.js",
    "index.html",
    "chat.html",
    "dashboard.html"
  ].map(read).join("\n");
  const providerPattern = new RegExp([
    "Gem" + "ini",
    "GEM" + "INI",
    "Open" + "AI",
    "generative" + "language",
    "api\\.groq",
    "lla" + "ma",
    "AQ\\."
  ].join("|"), "i");

  assert.doesNotMatch(runtime, providerPattern);
});

test("chat uses local askAssistant flow", () => {
  const chat = read("js/chat.js");
  assert.match(chat, /askAssistantWithFreshData/);
  assert.match(chat, /askAssistant\(question,\s*state\.profile,\s*state\.expenses\)/);
  assert.doesNotMatch(chat, /fetch\(/);
});

test("Firestore rules keep data user-scoped", () => {
  const rules = read("firestore.rules");
  assert.match(rules, /request\.auth\.uid == uid/);
  assert.match(rules, /match \/users\/\{uid\}/);
  assert.match(rules, /match \/expenses\/\{expenseId\}/);
  assert.doesNotMatch(rules, /allow\s+read,\s*write:\s*if\s+true/);
});

test("dashboard includes new insight cards", () => {
  const html = read("dashboard.html");
  ["monthlyInsights", "healthExplanation", "biggestProblem", "bestStrength", "biggestExpenseCategory", "recommendedMonthlySavings", "debtWarning", "savingsForecastSummary", "recommendedBudget"].forEach((id) => {
    assert.ok(html.includes(`id="${id}"`), `${id} missing`);
  });
});

test("chat includes grouped quick questions", () => {
  const html = read("chat.html");
  ["Խնայողություն", "Պարտքեր եւ վարկեր", "Նպատակներ", "Ծախսեր", "Կյանքի որոշումներ", "Առողջություն եւ բյուջե"].forEach((label) => {
    assert.ok(html.includes(label), `${label} group missing`);
  });
  assert.ok((html.match(/data-prompt=/g) || []).length >= 30);
});

test("mobile responsiveness includes insight grid breakpoints", () => {
  const css = read("css/style.css");
  assert.match(css, /@media \(max-width: 980px\)/);
  assert.match(css, /@media \(max-width: 680px\)/);
  assert.match(css, /\.insights-grid/);
});

const failures = results.filter((result) => result.status === "FAIL");

console.log(`financial-assistant tests: ${results.length} total, ${failures.length} failed`);

if (failures.length) {
  failures.forEach((failure) => {
    console.error(`FAIL: ${failure.name}`);
    console.error(`  ${failure.message}`);
  });
  process.exitCode = 1;
}
