export const CATEGORIES = {
  Food: "Սնունդ",
  Transport: "Տրանսպորտ",
  Entertainment: "Ժամանց",
  Bills: "Կոմունալներ",
  Shopping: "Գնումներ",
  Other: "Այլ"
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES);

export const defaultProfile = {
  displayName: "",
  salary: 0,
  otherIncome: 0,
  fixedExpenses: 0,
  loans: 0,
  debts: 0,
  savingsGoal: 0,
  createdAt: null,
  updatedAt: null
};

export function formatCurrency(value) {
  return `${Math.round(Number(value) || 0).toLocaleString("hy-AM")} ֏`;
}

export function toNumber(value) {
  return Math.max(Number(value) || 0, 0);
}

export function calculateFinance(profile, expenses) {
  const totalIncome = toNumber(profile.salary) + toNumber(profile.otherIncome);
  const variableExpenses = expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0);
  const totalExpenses = variableExpenses + toNumber(profile.fixedExpenses) + toNumber(profile.loans) + toNumber(profile.debts);
  const remainingBalance = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? (remainingBalance / totalIncome) * 100 : 0;
  const debtLoad = totalIncome > 0 ? ((toNumber(profile.loans) + toNumber(profile.debts)) / totalIncome) * 100 : 0;
  const expenseLoad = totalIncome > 0 ? (totalExpenses / totalIncome) * 100 : 100;
  const score = Math.round(Math.max(0, Math.min(100, 100 - expenseLoad * 0.55 - debtLoad * 0.35 + Math.max(savingsRate, 0) * 0.35)));

  return {
    totalIncome,
    variableExpenses,
    totalExpenses,
    remainingBalance,
    savingsRate: Math.max(savingsRate, 0),
    debtLoad,
    healthScore: score,
    currentSavings: Math.max(remainingBalance, 0),
    sixMonthSavings: Math.max(remainingBalance, 0) * 6,
    yearSavings: Math.max(remainingBalance, 0) * 12
  };
}

export function normalizeExpenseInput(input) {
  const title = String(input.title ?? "").trim();
  const amount = toNumber(input.amount);
  const category = String(input.category ?? "");
  const date = String(input.date ?? "");

  if (!title) {
    throw new Error("Ծախսի նկարագրությունը պարտադիր է։");
  }

  if (amount <= 0) {
    throw new Error("Ծախսի գումարը պետք է լինի 0-ից մեծ։");
  }

  if (!CATEGORY_KEYS.includes(category)) {
    throw new Error("Ծախսի կատեգորիան սխալ է։");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    throw new Error("Ծախսի ամսաթիվը սխալ է։");
  }

  return {
    title,
    amount,
    category,
    date
  };
}

export function formDataToObject(formData, fields) {
  return fields.reduce((values, field) => {
    values[field] = formData.get(field);
    return values;
  }, {});
}
