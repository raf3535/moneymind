import {
  CATEGORIES,
  CATEGORY_KEYS,
  calculateFinance,
  formatCurrency,
  toNumber
} from "./finance-core.js";

const ARMENIAN_MONTHS = ["Հնվ", "Փտր", "Մրտ", "Ապր", "Մյս", "Հնս", "Հլս", "Օգս", "Սեպ", "Հոկ", "Նոյ", "Դեկ"];

export function createFinancialContext(profile = {}, expenses = []) {
  const finance = calculateFinance(profile, expenses);
  const categoryTotals = CATEGORY_KEYS.reduce((totals, category) => {
    totals[category] = expenses
      .filter((expense) => expense.category === category)
      .reduce((sum, expense) => sum + toNumber(expense.amount), 0);
    return totals;
  }, {});
  const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const biggestCategory = sortedCategories[0] && sortedCategories[0][1] > 0
    ? { key: sortedCategories[0][0], name: CATEGORIES[sortedCategories[0][0]], amount: sortedCategories[0][1] }
    : null;
  const monthlyTotals = getMonthlyTotals(expenses);
  const spendingTrend = getSpendingTrend(monthlyTotals);
  const debtTotal = toNumber(profile.loans) + toNumber(profile.debts);
  const goal = toNumber(profile.savingsGoal);
  const goalMonths = goal > 0 && finance.currentSavings > 0 ? Math.ceil(goal / finance.currentSavings) : null;
  const recommendedBudget = createRecommendedBudget(finance, debtTotal);
  const healthLabel = getHealthLabel(finance.healthScore);
  const emergencyFundTarget = Math.max((toNumber(profile.fixedExpenses) + finance.variableExpenses) * 3, finance.totalIncome * 3);
  const emergencyFundMonths = finance.currentSavings > 0 ? Math.ceil(emergencyFundTarget / finance.currentSavings) : null;
  const safeRent = finance.totalIncome * 0.32;
  const safeBigPurchase = Math.max(finance.currentSavings * 0.6, 0);
  const safeCarBudget = Math.max(finance.totalIncome * 4 - debtTotal, 0);

  return {
    profile,
    expenses,
    finance,
    categoryTotals,
    sortedCategories,
    biggestCategory,
    monthlyTotals,
    spendingTrend,
    debtTotal,
    debtToIncomeRatio: finance.totalIncome > 0 ? (debtTotal / finance.totalIncome) * 100 : 0,
    fixedExpenseRatio: finance.totalIncome > 0 ? (toNumber(profile.fixedExpenses) / finance.totalIncome) * 100 : 0,
    goal,
    goalMonths,
    recommendedBudget,
    healthLabel,
    emergencyFundTarget,
    emergencyFundMonths,
    safeRent,
    safeBigPurchase,
    safeCarBudget
  };
}

export function askAssistant(question, profile = {}, expenses = []) {
  const context = createFinancialContext(profile, expenses);
  const normalizedQuestion = normalizeText(question);
  const matchedRules = selectRules(context, normalizedQuestion);

  if (isCarQuestion(normalizedQuestion)) {
    return buildCarAnswer(context, matchedRules);
  }

  if (isRentQuestion(normalizedQuestion)) {
    return buildRentAnswer(context, matchedRules);
  }

  if (isBigPurchaseQuestion(normalizedQuestion)) {
    return buildBigPurchaseAnswer(context, matchedRules);
  }

  if (isBudgetQuestion(normalizedQuestion)) {
    return buildBudgetAnswer(context, matchedRules);
  }

  if (isGoalQuestion(normalizedQuestion)) {
    return buildGoalAnswer(context, matchedRules);
  }

  if (isDebtQuestion(normalizedQuestion)) {
    return buildDebtAnswer(context, matchedRules);
  }

  if (isExpenseQuestion(normalizedQuestion)) {
    return buildExpenseAnswer(context, matchedRules);
  }

  if (isSavingsQuestion(normalizedQuestion)) {
    return buildSavingsAnswer(context, matchedRules);
  }

  if (isHealthQuestion(normalizedQuestion)) {
    return buildHealthAnswer(context, matchedRules);
  }

  return buildGeneralAnswer(context, matchedRules);
}

export function getDashboardInsights(profile = {}, expenses = []) {
  const context = createFinancialContext(profile, expenses);
  const rules = evaluateFinancialRules(context);
  const primaryRules = rules
    .filter((rule) => ["critical", "danger", "warning", "success"].includes(rule.severity))
    .slice(0, 5);

  return {
    context,
    rules,
    monthlyInsights: primaryRules.length ? primaryRules : rules.slice(0, 5),
    healthExplanation: getHealthExplanation(context),
    biggestProblem: getBiggestProblem(context, rules),
    bestStrength: getBestStrength(context, rules),
    biggestExpense: context.biggestCategory
      ? `${context.biggestCategory.name}՝ ${formatCurrency(context.biggestCategory.amount)}`
      : "Ծախսեր դեռ չկան",
    savingsForecast: buildSavingsForecast(context),
    recommendedBudget: context.recommendedBudget,
    recommendedMonthlySavings: formatCurrency(Math.max(context.finance.totalIncome * 0.15, context.finance.currentSavings, 0)),
    debtWarning: getDebtWarning(context)
  };
}

export function evaluateFinancialRules(context) {
  return FINANCIAL_RULES
    .filter((rule) => rule.when(context))
    .map((rule) => ({
      id: rule.id,
      group: rule.group,
      severity: rule.severity,
      text: rule.message(context)
    }));
}

export function buildRecommendations(profile, expenses, finance = calculateFinance(profile, expenses)) {
  const context = createFinancialContext(profile, expenses);
  context.finance = finance;
  return evaluateFinancialRules(context).slice(0, 7).map((rule) => ({
    type: severityToType(rule.severity),
    text: rule.text
  }));
}

export function getHealthLabel(score) {
  if (score >= 85) return "Գերազանց";
  if (score >= 70) return "Լավ";
  if (score >= 50) return "Միջին";
  if (score >= 30) return "Թույլ";
  return "Կրիտիկական";
}

function createRecommendedBudget(finance, debtTotal) {
  const income = finance.totalIncome;
  if (income <= 0) {
    return {
      essentials: 0,
      flexible: 0,
      savings: 0,
      debt: 0,
      text: "Լրացրեք եկամուտը՝ առաջարկվող բյուջե ստանալու համար։"
    };
  }

  const debtShare = debtTotal > 0 ? 0.15 : 0.05;
  const savingsShare = finance.savingsRate < 15 ? 0.15 : 0.2;
  const essentials = income * 0.5;
  const savings = income * savingsShare;
  const debt = income * debtShare;
  const flexible = Math.max(income - essentials - savings - debt, 0);

  return {
    essentials,
    flexible,
    savings,
    debt,
    text: `Առաջարկվող բաշխում՝ անհրաժեշտ ծախսեր ${formatCurrency(essentials)}, ազատ ծախսեր ${formatCurrency(flexible)}, խնայողություն ${formatCurrency(savings)}, պարտքերի մարում ${formatCurrency(debt)}։`
  };
}

function getMonthlyTotals(expenses) {
  return expenses.reduce((totals, expense) => {
    if (!expense.date) return totals;
    const key = String(expense.date).slice(0, 7);
    totals[key] = (totals[key] || 0) + toNumber(expense.amount);
    return totals;
  }, {});
}

function getSpendingTrend(monthlyTotals) {
  const months = Object.keys(monthlyTotals).sort();
  if (months.length < 2) {
    return { direction: "flat", change: 0, latest: months[0] || null, previous: null };
  }

  const latest = months[months.length - 1];
  const previous = months[months.length - 2];
  const latestValue = monthlyTotals[latest] || 0;
  const previousValue = monthlyTotals[previous] || 0;
  const change = previousValue > 0 ? ((latestValue - previousValue) / previousValue) * 100 : 0;

  return {
    direction: change > 5 ? "up" : change < -5 ? "down" : "flat",
    change,
    latest,
    previous,
    latestValue,
    previousValue
  };
}

function normalizeText(text) {
  return String(text || "").toLowerCase();
}

function selectRules(context, normalizedQuestion) {
  const rules = evaluateFinancialRules(context);
  const keywords = [
    ["goal", isGoalQuestion(normalizedQuestion), ["goal", "savings"]],
    ["debt", isDebtQuestion(normalizedQuestion), ["debt"]],
    ["expense", isExpenseQuestion(normalizedQuestion), ["expense"]],
    ["savings", isSavingsQuestion(normalizedQuestion), ["savings"]],
    ["health", isHealthQuestion(normalizedQuestion), ["health"]],
    ["car", isCarQuestion(normalizedQuestion), ["car", "purchase", "debt"]],
    ["rent", isRentQuestion(normalizedQuestion), ["rent", "budget"]],
    ["purchase", isBigPurchaseQuestion(normalizedQuestion), ["purchase", "savings"]],
    ["budget", isBudgetQuestion(normalizedQuestion), ["budget", "expense", "savings"]]
  ];
  const active = keywords.find(([, matches]) => matches);

  if (!active) return rules.slice(0, 6);

  const groups = active[2];
  const focused = rules.filter((rule) => groups.includes(rule.group));
  return (focused.length ? focused : rules).slice(0, 6);
}

function isSavingsQuestion(text) {
  return text.includes("խնայ") || text.includes("կուտակ") || text.includes("saving") || text.includes("xnay") || text.includes("havaq");
}

function isGoalQuestion(text) {
  return text.includes("նպատակ") || text.includes("հասն") || text.includes("goal") || text.includes("npatak");
}

function isDebtQuestion(text) {
  return text.includes("պարտ") || text.includes("վարկ") || text.includes("debt") || text.includes("loan") || text.includes("partq") || text.includes("vark");
}

function isExpenseQuestion(text) {
  return text.includes("ծախս") || text.includes("սնունդ") || text.includes("տրանսպորտ") || text.includes("գնում") || text.includes("expenses") || text.includes("caxs") || text.includes("gnum");
}

function isHealthQuestion(text) {
  return text.includes("առողջ") || text.includes("score") || text.includes("միավոր") || text.includes("risk") || text.includes("ռիսկ");
}

function isCarQuestion(text) {
  return text.includes("մեքեն") || text.includes("meqena") || text.includes("car") || text.includes("ավտո");
}

function isRentQuestion(text) {
  return text.includes("վարձ") || text.includes("rent") || text.includes("tun vardz") || text.includes("տուն");
}

function isBigPurchaseQuestion(text) {
  return text.includes("մեծ գնում") || text.includes("big purchase") || text.includes("թանկ") || text.includes("gnum anel") || text.includes("պարտք տալ") || text.includes("պարտք վերցնել");
}

function isBudgetQuestion(text) {
  return text.includes("բյուջ") || text.includes("budget") || text.includes("սննդի վրա") || text.includes("տրանսպորտի վրա") || text.includes("emergency") || text.includes("fond") || text.includes("ֆոնդ");
}

function buildGoalAnswer(context, rules) {
  if (!context.goal) {
    return `Դուք դեռ խնայողության նպատակ չեք նշել։ Առաջարկում եմ սկսել ${formatCurrency(Math.max(context.finance.totalIncome * 0.1, 50000))} չափի փոքր նպատակով եւ այն կապել հստակ ժամկետի հետ։`;
  }

  if (context.finance.currentSavings <= 0) {
    return `Ձեր ${formatCurrency(context.goal)} նպատակը դեռ հասանելի ժամկետ չունի, քանի որ ամսական մնացորդը բացասական կամ զրոյական է։ Նախ կրճատեք ծախսերը մոտ ${formatCurrency(Math.max(context.finance.totalExpenses - context.finance.totalIncome + context.goal / 12, 0))} չափով, որպեսզի նպատակն ունենա իրական ընթացք։`;
  }

  return [
    "Կարճ գնահատում․ նպատակը հասանելի է, եթե պահեք ներկա խնայողական տեմպը։",
    `Ներկա տեմպով ${formatCurrency(context.goal)} նպատակին կհասնեք մոտ ${context.goalMonths} ամսում։`,
    `6 ամսում կարող եք կուտակել ${formatCurrency(context.finance.sixMonthSavings)}, իսկ 1 տարում՝ ${formatCurrency(context.finance.yearSavings)}։`,
    "Հաջորդ քայլ․ սահմանեք ավտոմատ ամսական փոխանցում հենց աշխատավարձ ստանալու օրը։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildDebtAnswer(context, rules) {
  if (context.debtTotal === 0) {
    return `Գրանցված պարտք կամ վարկ չունեք։ Սա ուժեղ դիրք է․ պահեք ամսական խնայողությունը առնվազն ${formatCurrency(Math.max(context.finance.totalIncome * 0.15, 0))} մակարդակում։`;
  }

  return [
    "Կարճ գնահատում․ պարտքային ռիսկը չափվում է եկամտի նկատմամբ պարտքի տոկոսով։",
    `Ձեր ընդհանուր պարտքային բեռը ${formatCurrency(context.debtTotal)} է, ինչը կազմում է եկամտի ${context.debtToIncomeRatio.toFixed(1)}%-ը։`,
    context.debtToIncomeRatio > 30
      ? "Առաջնահերթ փակեք ամենաբարձր տոկոսադրույքով պարտավորությունները եւ ժամանակավորապես կրճատեք ոչ պարտադիր ծախսերը։"
      : "Պարտքային բեռը կառավարելի է, բայց լավ կլինի մարումների համար ունենալ առանձին ամսական սահմանաչափ։",
    "Հաջորդ քայլ․ կազմեք պարտքերի ցանկ՝ տոկոսադրույքով եւ ժամկետով, հետո փակեք ամենաթանկը առաջինը։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildExpenseAnswer(context, rules) {
  const biggest = context.biggestCategory
    ? `Ամենամեծ կատեգորիան ${context.biggestCategory.name}-ն է՝ ${formatCurrency(context.biggestCategory.amount)}։`
    : "Ծախսերի պատմություն դեռ չկա։";

  return [
    "Կարճ գնահատում․ ծախսերի հիմնական լծակը ամենամեծ կատեգորիայի մեջ է։",
    `Ընդհանուր ամսական ծախսերը ${formatCurrency(context.finance.totalExpenses)} են։ ${biggest}`,
    context.spendingTrend.direction === "up"
      ? `Վերջին ամսվա ծախսերը աճել են ${context.spendingTrend.change.toFixed(1)}%-ով։`
      : context.spendingTrend.direction === "down"
        ? `Լավ նշան է՝ վերջին ամսվա ծախսերը նվազել են ${Math.abs(context.spendingTrend.change).toFixed(1)}%-ով։`
        : "Ամսական ծախսերի միտումը կայուն է կամ դեռ բավարար պատմություն չկա։",
    "Հաջորդ քայլ․ հաջորդ ամսվա համար այդ կատեգորիային դրեք 10-15% ցածր սահմանաչափ։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildSavingsAnswer(context, rules) {
  return [
    "Կարճ գնահատում․ խնայողությունը կախված է ամսական մնացորդից եւ ծախսերի կարգապահությունից։",
    `Ձեր խնայողության տոկոսը ${context.finance.savingsRate.toFixed(1)}% է, ամսական հնարավոր խնայողությունը՝ ${formatCurrency(context.finance.currentSavings)}։`,
    context.finance.savingsRate < 10
      ? "Առաջին թիրախը դարձրեք 10% խնայողության շեմը։ Սկսեք ամենամեծ փոփոխական կատեգորիայի 10-15% կրճատումից։"
      : "Խնայողության հիմքը արդեն տեսանելի է։ Կարող եք ավելացնել ավտոմատ փոխանցում խնայողական հաշվին։",
    "Հաջորդ քայլ․ այս ամսվա համար ընտրեք մեկ կատեգորիա եւ կրճատեք այն կոնկրետ գումարով։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildHealthAnswer(context, rules) {
  return [
    "Կարճ գնահատում․ score-ը ցույց է տալիս եկամուտ-ծախս-պարտք հարաբերակցության առողջությունը։",
    `Ֆինանսական առողջության միավորը ${context.finance.healthScore}/100 է՝ ${context.healthLabel} մակարդակ։`,
    getHealthExplanation(context),
    "Հաջորդ քայլ․ բարձրացրեք score-ը՝ միաժամանակ ավելացնելով խնայողությունը եւ նվազեցնելով պարտքային բեռը։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildGeneralAnswer(context, rules) {
  return [
    "Կարճ գնահատում․ ահա ձեր ֆինանսական պատկերի արագ ամփոփումը։",
    `Ձեր եկամուտը ${formatCurrency(context.finance.totalIncome)} է, ծախսերը՝ ${formatCurrency(context.finance.totalExpenses)}, մնացորդը՝ ${formatCurrency(context.finance.remainingBalance)}։`,
    `Առողջության միավորը ${context.finance.healthScore}/100 է, իսկ խնայողության տոկոսը՝ ${context.finance.savingsRate.toFixed(1)}%։`,
    "Հաջորդ քայլ․ սկսեք ամենամեծ ծախսային կատեգորիայի վերահսկումից։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildCarAnswer(context, rules) {
  const canBuy = context.finance.currentSavings > context.finance.totalIncome * 0.2 && context.debtToIncomeRatio < 25 && context.finance.savingsRate >= 15;
  return [
    canBuy
      ? "Կարճ գնահատում․ մեքենա գնելու որոշումը կարող է լինել անվտանգ, եթե գնումը չի ոչնչացնում խնայողությունը։"
      : "Կարճ գնահատում․ հիմա մեքենա գնելը ռիսկային է, եթե չունեք բավարար ազատ մնացորդ կամ պարտքային բեռը բարձր է։",
    `Ամսական մնացորդը ${formatCurrency(context.finance.remainingBalance)} է, պարտքային բեռը՝ ${context.debtToIncomeRatio.toFixed(1)}%, իսկ անվտանգ մոտավոր մեքենայի բյուջեն՝ ${formatCurrency(context.safeCarBudget)}։`,
    `Հաշվի առեք նաեւ վառելիք, սպասարկում եւ ապահովագրություն՝ մոտ ${formatCurrency(Math.max(context.finance.totalIncome * 0.08, 25000))} ամսական։`,
    "Հաջորդ քայլ․ մեքենայի ամսական ամբողջ արժեքը պահեք եկամտի 15%-ից ցածր։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildRentAnswer(context, rules) {
  return [
    "Կարճ գնահատում․ տան վարձը առողջ է, երբ չի անցնում եկամտի մոտ 30-35%-ը։",
    `Ձեր եկամուտը ${formatCurrency(context.finance.totalIncome)} է, առաջարկվող անվտանգ վարձը՝ մոտ ${formatCurrency(context.safeRent)}։`,
    context.fixedExpenseRatio > 45
      ? "Ֆիքսված ծախսերն արդեն բարձր են, ուստի նոր վարձը կարող է ճնշել բյուջեն։"
      : "Եթե վարձը մնա այս շեմի տակ, բյուջեն ավելի հավանական է, որ կայուն մնա։",
    "Հաջորդ քայլ․ վարձի հետ միասին հաշվեք կոմունալները եւ պահեք ընդհանուր բնակարանային ծախսը 40%-ից ցածր։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildBigPurchaseAnswer(context, rules) {
  return [
    "Կարճ գնահատում․ մեծ գնումը անվտանգ է, եթե դրանից հետո մնում է արտակարգ պահուստ եւ դրական ամսական մնացորդ։",
    `Ձեր անվտանգ մոտավոր մեծ գնումի շեմը ${formatCurrency(context.safeBigPurchase)} է, իսկ ամսական մնացորդը՝ ${formatCurrency(context.finance.remainingBalance)}։`,
    context.finance.currentSavings <= 0
      ? "Այս պահին մեծ գնումը խորհուրդ չի տրվում, քանի որ ազատ խնայողություն չի ձևավորվում։"
      : "Եթե գնումը գերազանցում է այս շեմը, ավելի լավ է հետաձգել կամ բաժանել փուլերի։",
    "Հաջորդ քայլ․ գնումից առաջ պահեք առնվազն 3 ամսվա ծախսի չափ պահուստ։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function buildBudgetAnswer(context, rules) {
  return [
    "Կարճ գնահատում․ ձեր բյուջեն պետք է պաշտպանի երեք բան՝ պարտադիր ծախսեր, խնայողություն եւ պարտքերի մարում։",
    context.recommendedBudget.text,
    `Սննդի առաջարկվող շեմը մոտ ${formatCurrency(context.finance.totalIncome * 0.18)}, տրանսպորտինը՝ ${formatCurrency(context.finance.totalIncome * 0.08)}, emergency fund-ի թիրախը՝ ${formatCurrency(context.emergencyFundTarget)}։`,
    "Հաջորդ քայլ․ հաջորդ ամիս գրանցեք բոլոր ծախսերը եւ համեմատեք դրանք այս շեմերի հետ։",
    summarizeRules(rules)
  ].filter(Boolean).join("\n");
}

function summarizeRules(rules) {
  return rules.slice(0, 4).map((rule) => `• ${rule.text}`).join("\n");
}

function getHealthExplanation(context) {
  const score = context.finance.healthScore;
  if (score >= 85) return "Գերազանց է․ ծախսերը վերահսկելի են, իսկ խնայողության ներուժը բարձր է։";
  if (score >= 70) return "Լավ է․ բյուջեն կայուն է, բայց որոշ կատեգորիաներում դեռ կա օպտիմալացման տեղ։";
  if (score >= 50) return "Միջին է․ հարկավոր է ուժեղացնել խնայողությունը եւ վերահսկել պարտքային բեռը։";
  if (score >= 30) return "Թույլ է․ ծախսերը կամ պարտքերը չափազանց շատ են եկամտի համեմատ։";
  return "Կրիտիկական է․ անհրաժեշտ է արագ նվազեցնել ոչ պարտադիր ծախսերը եւ կազմել պարտքերի մարման պլան։";
}

function buildSavingsForecast(context) {
  if (context.finance.currentSavings <= 0) {
    return "Դրական կանխատեսում չկա, քանի որ ամսական մնացորդը զրոյական կամ բացասական է։";
  }

  return `6 ամիս՝ ${formatCurrency(context.finance.sixMonthSavings)}, 12 ամիս՝ ${formatCurrency(context.finance.yearSavings)}${context.goalMonths ? `, նպատակին՝ մոտ ${context.goalMonths} ամիս` : ""}։`;
}

function getBiggestProblem(context, rules) {
  const priority = rules.find((rule) => ["critical", "danger"].includes(rule.severity))
    || rules.find((rule) => rule.severity === "warning");

  if (priority) return priority.text;
  if (context.biggestCategory) return `${context.biggestCategory.name} կատեգորիան ամենամեծ վերահսկման կետն է։`;
  return "Այս պահին հիմնական խնդիր չի երեւում, բայց տվյալները կարող են դեռ քիչ լինել։";
}

function getBestStrength(context, rules) {
  const strength = rules.find((rule) => rule.severity === "success");
  if (strength) return strength.text;
  if (context.debtTotal === 0 && context.finance.totalIncome > 0) return "Պարտք չունենալը ձեր լավագույն ֆինանսական ուժեղ կողմն է։";
  if (context.finance.currentSavings > 0) return "Դրական ամսական մնացորդը ձեր գլխավոր ուժեղ կողմն է։";
  return "Լավ սկիզբը կլինի եկամուտների եւ ծախսերի ամբողջական գրանցումը։";
}

function getDebtWarning(context) {
  if (context.debtTotal === 0) return "Պարտքային ռիսկ չկա․ գրանցված վարկեր կամ պարտքեր չկան։";
  if (context.debtToIncomeRatio > 50) return "Պարտքային ռիսկը կրիտիկական է․ նոր պարտք վերցնել չի կարելի։";
  if (context.debtToIncomeRatio > 30) return "Պարտքային ռիսկը բարձր է․ կենտրոնացեք մարման պլանի վրա։";
  if (context.debtToIncomeRatio > 20) return "Պարտքային ռիսկը միջին է․ նոր պարտավորություններ ավելացնել պետք չէ։";
  return "Պարտքային ռիսկը կառավարելի է, եթե պահեք կանոնավոր մարումները։";
}

function severityToType(severity) {
  if (severity === "critical" || severity === "danger") return "danger";
  if (severity === "warning") return "warning";
  return "success";
}

function categoryAmount(context, category) {
  return context.categoryTotals[category] || 0;
}

function categoryRatio(context, category) {
  return context.finance.totalIncome > 0 ? (categoryAmount(context, category) / context.finance.totalIncome) * 100 : 0;
}

function variableRatio(context, category) {
  return context.finance.variableExpenses > 0 ? (categoryAmount(context, category) / context.finance.variableExpenses) * 100 : 0;
}

function monthName(key) {
  if (!key || !/^\d{4}-\d{2}$/.test(key)) return "ամիս";
  const month = Number(key.slice(5, 7)) - 1;
  return ARMENIAN_MONTHS[month] || key;
}

export const FINANCIAL_RULES = [
  { id: "savings-01", group: "savings", severity: "critical", when: (c) => c.finance.totalIncome > 0 && c.finance.remainingBalance < 0, message: (c) => `Ծախսերը եկամուտից բարձր են ${formatCurrency(Math.abs(c.finance.remainingBalance))}-ով։ Սա պահանջում է անհապաղ կրճատում։` },
  { id: "savings-02", group: "savings", severity: "danger", when: (c) => c.finance.totalIncome > 0 && c.finance.savingsRate === 0, message: () => "Խնայողություն չի ձևավորվում։ Սկսեք թեկուզ եկամտի 5%-ից՝ սովորություն կառուցելու համար։" },
  { id: "savings-03", group: "savings", severity: "warning", when: (c) => c.finance.totalIncome > 0 && c.finance.savingsRate > 0 && c.finance.savingsRate < 5, message: (c) => `Խնայողության տոկոսը ընդամենը ${c.finance.savingsRate.toFixed(1)}% է։ Առաջին նպատակն է հասնել 5%-ի։` },
  { id: "savings-04", group: "savings", severity: "warning", when: (c) => c.finance.savingsRate >= 5 && c.finance.savingsRate < 10, message: (c) => `Խնայողությունը ${c.finance.savingsRate.toFixed(1)}% է։ Փորձեք այն հասցնել առնվազն 10%-ի։` },
  { id: "savings-05", group: "savings", severity: "info", when: (c) => c.finance.savingsRate >= 10 && c.finance.savingsRate < 15, message: () => "Խնայողությունը մոտենում է առողջ շեմին, բայց 15%-ը ավելի կայուն թիրախ է։" },
  { id: "savings-06", group: "savings", severity: "success", when: (c) => c.finance.savingsRate >= 15 && c.finance.savingsRate < 20, message: () => "Խնայողության մակարդակը առողջ է։ Պահեք այն ավտոմատ փոխանցման միջոցով։" },
  { id: "savings-07", group: "savings", severity: "success", when: (c) => c.finance.savingsRate >= 20 && c.finance.savingsRate < 30, message: (c) => `Շատ լավ․ դուք խնայում եք եկամտի ${c.finance.savingsRate.toFixed(1)}%-ը։` },
  { id: "savings-08", group: "savings", severity: "success", when: (c) => c.finance.savingsRate >= 30, message: () => "Գերազանց խնայողական կարգապահություն ունեք։ Կարող եք մտածել ներդրումային պլանի մասին։" },
  { id: "savings-09", group: "savings", severity: "warning", when: (c) => c.finance.totalIncome > 0 && c.finance.currentSavings < c.finance.totalIncome * 0.1, message: (c) => `Ամսական խնայողությունը ${formatCurrency(c.finance.currentSavings)} է, որը 10%-ից ցածր է։` },
  { id: "savings-10", group: "savings", severity: "info", when: (c) => c.finance.currentSavings > 0, message: (c) => `Ներկա տեմպով 6 ամսում կխնայեք ${formatCurrency(c.finance.sixMonthSavings)}։` },
  { id: "savings-11", group: "savings", severity: "info", when: (c) => c.finance.currentSavings > 0, message: (c) => `Ներկա տեմպով 1 տարում կխնայեք ${formatCurrency(c.finance.yearSavings)}։` },
  { id: "savings-12", group: "savings", severity: "warning", when: (c) => c.finance.totalIncome === 0, message: () => "Եկամուտը լրացված չէ, ուստի խնայողության վերլուծությունը սահմանափակ է։" },
  { id: "expenses-01", group: "expense", severity: "info", when: (c) => c.expenses.length === 0, message: () => "Ծախսերի պատմություն չկա։ Ավելացրեք գրառումներ՝ ճշգրիտ վերլուծության համար։" },
  { id: "expenses-02", group: "expense", severity: "critical", when: (c) => c.finance.totalIncome > 0 && c.finance.totalExpenses > c.finance.totalIncome, message: () => "Ընդհանուր ծախսերը գերազանցում են եկամուտը։ Սա բյուջետային կարմիր ազդանշան է։" },
  { id: "expenses-03", group: "expense", severity: "danger", when: (c) => c.finance.totalIncome > 0 && c.finance.totalExpenses > c.finance.totalIncome * 0.9, message: () => "Ծախսերը անցնում են եկամտի 90%-ը։ Անհրաժեշտ է սահմանել ամսական ծախսային առաստաղ։" },
  { id: "expenses-04", group: "expense", severity: "warning", when: (c) => c.finance.totalIncome > 0 && c.finance.totalExpenses > c.finance.totalIncome * 0.8, message: () => "Ծախսերը գերազանցում են եկամտի 80%-ը։ Խնայողության տարածքը նեղ է։" },
  { id: "expenses-05", group: "expense", severity: "warning", when: (c) => categoryRatio(c, "Food") > 25, message: (c) => `Սննդի ծախսերը բարձր են՝ եկամտի ${categoryRatio(c, "Food").toFixed(1)}%-ը։` },
  { id: "expenses-06", group: "expense", severity: "info", when: (c) => categoryRatio(c, "Food") > 15 && categoryRatio(c, "Food") <= 25, message: () => "Սննդի ծախսերը վերահսկելի են, բայց շաբաթական գնումների ցուցակը կարող է նվազեցնել ավելորդ գնումները։" },
  { id: "expenses-07", group: "expense", severity: "warning", when: (c) => categoryRatio(c, "Transport") > 15, message: (c) => `Տրանսպորտի ծախսերը բարձր են՝ ${formatCurrency(categoryAmount(c, "Transport"))}։` },
  { id: "expenses-08", group: "expense", severity: "warning", when: (c) => categoryRatio(c, "Entertainment") > 10, message: () => "Ժամանցի ծախսերը անցնում են 10%-ը։ Սահմանեք առանձին ժամանցային բյուջե։" },
  { id: "expenses-09", group: "expense", severity: "warning", when: (c) => categoryRatio(c, "Shopping") > 15, message: () => "Գնումների ծախսերը բարձր են։ 24 ժամ սպասելու կանոնը կօգնի նվազեցնել իմպուլսիվ գնումները։" },
  { id: "expenses-10", group: "expense", severity: "warning", when: (c) => categoryRatio(c, "Bills") + c.fixedExpenseRatio > 40, message: () => "Կոմունալ եւ ֆիքսված ծախսերի բեռը բարձր է։ Վերանայեք բաժանորդագրությունները եւ կրկնվող վճարումները։" },
  { id: "expenses-11", group: "expense", severity: "info", when: (c) => c.biggestCategory !== null, message: (c) => `Ամենամեծ փոփոխական կատեգորիան ${c.biggestCategory.name}-ն է՝ ${formatCurrency(c.biggestCategory.amount)}։` },
  { id: "expenses-12", group: "expense", severity: "warning", when: (c) => c.biggestCategory && variableRatio(c, c.biggestCategory.key) > 40, message: (c) => `${c.biggestCategory.name} կատեգորիան կազմում է փոփոխական ծախսերի ${variableRatio(c, c.biggestCategory.key).toFixed(1)}%-ը։` },
  { id: "expenses-13", group: "expense", severity: "warning", when: (c) => c.spendingTrend.direction === "up" && c.spendingTrend.change > 20, message: (c) => `${monthName(c.spendingTrend.latest)} ամսվա ծախսերը աճել են ${c.spendingTrend.change.toFixed(1)}%-ով։` },
  { id: "expenses-14", group: "expense", severity: "success", when: (c) => c.spendingTrend.direction === "down" && c.spendingTrend.change < -10, message: (c) => `Լավ առաջընթաց․ վերջին ամսվա ծախսերը նվազել են ${Math.abs(c.spendingTrend.change).toFixed(1)}%-ով։` },
  { id: "expenses-15", group: "expense", severity: "info", when: (c) => c.finance.variableExpenses > c.finance.fixedExpenses && c.finance.fixedExpenses > 0, message: () => "Փոփոխական ծախսերը ֆիքսվածից բարձր են։ Ամենամեծ խնայողությունը հավանաբար առօրյա ծախսերում է։" },
  { id: "debt-01", group: "debt", severity: "success", when: (c) => c.debtTotal === 0 && c.finance.totalIncome > 0, message: () => "Վարկեր կամ պարտքեր չկան։ Սա ուժեղ ֆինանսական դիրք է։" },
  { id: "debt-02", group: "debt", severity: "critical", when: (c) => c.debtToIncomeRatio > 50, message: (c) => `Պարտքային բեռը շատ բարձր է՝ եկամտի ${c.debtToIncomeRatio.toFixed(1)}%-ը։` },
  { id: "debt-03", group: "debt", severity: "danger", when: (c) => c.debtToIncomeRatio > 30 && c.debtToIncomeRatio <= 50, message: () => "Պարտքային բեռը անցնում է 30%-ը։ Առաջնահերթ կազմեք մարման հերթականություն։" },
  { id: "debt-04", group: "debt", severity: "warning", when: (c) => c.debtToIncomeRatio > 20 && c.debtToIncomeRatio <= 30, message: () => "Պարտքային բեռը մոտենում է ռիսկային գոտուն։ Նոր պարտավորություններ մի ավելացրեք։" },
  { id: "debt-05", group: "debt", severity: "warning", when: (c) => c.finance.totalIncome > 0 && toNumber(c.profile.loans) > c.finance.totalIncome * 0.3, message: () => "Վարկային վճարների բեռը բարձր է եկամտի համեմատ։" },
  { id: "debt-06", group: "debt", severity: "warning", when: (c) => c.finance.totalIncome > 0 && toNumber(c.profile.debts) > c.finance.totalIncome * 0.2, message: () => "Պարտքերը գերազանցում են եկամտի 20%-ը։ Դրանք պետք է մարվեն արագացված պլանով։" },
  { id: "debt-07", group: "debt", severity: "danger", when: (c) => c.debtTotal > 0 && c.finance.currentSavings === 0, message: () => "Պարտքեր կան, բայց ամսական ազատ մնացորդ չկա։ Սա մեծացնում է ուշացումների ռիսկը։" },
  { id: "debt-08", group: "debt", severity: "warning", when: (c) => c.debtTotal > c.finance.sixMonthSavings && c.finance.currentSavings > 0, message: () => "Պարտքային բեռը գերազանցում է 6 ամսվա հնարավոր խնայողությունը։" },
  { id: "debt-09", group: "debt", severity: "info", when: (c) => c.debtTotal > 0 && c.finance.currentSavings > 0, message: (c) => `Եթե ազատ մնացորդի կեսը ուղղեք պարտքերին, ամսական կմարեք մոտ ${formatCurrency(c.finance.currentSavings / 2)}։` },
  { id: "debt-10", group: "debt", severity: "success", when: (c) => c.debtTotal > 0 && c.debtToIncomeRatio <= 20 && c.finance.currentSavings > 0, message: () => "Պարտքային բեռը դեռ կառավարելի է, եթե պահեք կանոնավոր մարումները։" },
  { id: "goal-01", group: "goal", severity: "warning", when: (c) => c.goal === 0, message: () => "Խնայողության նպատակ նշված չէ։ Նպատակը օգնում է կարգապահ պահել բյուջեն։" },
  { id: "goal-02", group: "goal", severity: "danger", when: (c) => c.goal > 0 && c.finance.currentSavings === 0, message: () => "Նպատակ կա, բայց դրական ամսական խնայողություն չկա։ Նախ պետք է ազատել ամսական մնացորդ։" },
  { id: "goal-03", group: "goal", severity: "success", when: (c) => c.goal > 0 && c.finance.currentSavings >= c.goal, message: () => "Նպատակը կարելի է հասնել մեկ ամսից էլ պակաս ժամանակում։" },
  { id: "goal-04", group: "goal", severity: "success", when: (c) => c.goalMonths !== null && c.goalMonths <= 6, message: (c) => `Նպատակը մոտ է․ ներկայիս տեմպով մոտ ${c.goalMonths} ամիս։` },
  { id: "goal-05", group: "goal", severity: "info", when: (c) => c.goalMonths !== null && c.goalMonths > 6 && c.goalMonths <= 12, message: (c) => `Նպատակը հասանելի է մեկ տարվա սահմանում՝ մոտ ${c.goalMonths} ամիս։` },
  { id: "goal-06", group: "goal", severity: "warning", when: (c) => c.goalMonths !== null && c.goalMonths > 12 && c.goalMonths <= 24, message: (c) => `Նպատակը երկարաժամկետ է՝ մոտ ${c.goalMonths} ամիս։ Փորձեք բարձրացնել խնայողությունը 10%-ով։` },
  { id: "goal-07", group: "goal", severity: "warning", when: (c) => c.goalMonths !== null && c.goalMonths > 24, message: (c) => `Նպատակը շատ հեռու է՝ մոտ ${c.goalMonths} ամիս։ Այն բաժանեք փոքր փուլերի։` },
  { id: "goal-08", group: "goal", severity: "success", when: (c) => c.goal > 0 && c.finance.yearSavings >= c.goal, message: () => "Տարեկան խնայողության կանխատեսումը բավարար է նպատակին հասնելու համար։" },
  { id: "goal-09", group: "goal", severity: "info", when: (c) => c.goal > 0 && c.finance.sixMonthSavings >= c.goal, message: () => "6 ամսվա կանխատեսումը արդեն ծածկում է ձեր նպատակը։" },
  { id: "goal-10", group: "goal", severity: "warning", when: (c) => c.goal > 0 && c.finance.totalIncome === 0, message: () => "Նպատակի ժամկետը վստահելի չէ, քանի դեռ եկամուտը լրացված չէ։" },
  { id: "health-01", group: "health", severity: "success", when: (c) => c.finance.healthScore >= 85, message: () => "Ֆինանսական առողջությունը գերազանց է։ Շարունակեք պահպանել նույն կարգապահությունը։" },
  { id: "health-02", group: "health", severity: "success", when: (c) => c.finance.healthScore >= 70 && c.finance.healthScore < 85, message: () => "Ֆինանսական առողջությունը լավ է։ Մի քանի օպտիմալացում կարող է այն բարձրացնել։" },
  { id: "health-03", group: "health", severity: "warning", when: (c) => c.finance.healthScore >= 50 && c.finance.healthScore < 70, message: () => "Ֆինանսական առողջությունը միջին է։ Խնայողության եւ պարտքերի վերահսկումը առաջնահերթ են։" },
  { id: "health-04", group: "health", severity: "danger", when: (c) => c.finance.healthScore >= 30 && c.finance.healthScore < 50, message: () => "Ֆինանսական առողջությունը թույլ է։ Պետք է կրճատել ոչ պարտադիր ծախսերը։" },
  { id: "health-05", group: "health", severity: "critical", when: (c) => c.finance.healthScore < 30, message: () => "Ֆինանսական առողջությունը կրիտիկական է։ Անհրաժեշտ է արագ վերանայել ամբողջ բյուջեն։" },
  { id: "health-06", group: "health", severity: "warning", when: (c) => c.fixedExpenseRatio > 50, message: () => "Ֆիքսված ծախսերը անցնում են եկամտի կեսը։ Սա նվազեցնում է ճկունությունը։" },
  { id: "health-07", group: "health", severity: "success", when: (c) => c.fixedExpenseRatio > 0 && c.fixedExpenseRatio < 30, message: () => "Ֆիքսված ծախսերի բեռը առողջ սահմանում է։" },
  { id: "health-08", group: "health", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `Առաջարկվող ամսական բյուջեն՝ ${c.recommendedBudget.text}` },
  { id: "health-09", group: "health", severity: "warning", when: (c) => c.finance.totalIncome > 0 && c.finance.variableExpenses === 0, message: () => "Փոփոխական ծախսեր չկան գրանցված։ Վերլուծությունը կարող է ոչ ամբողջական լինել։" },
  { id: "health-10", group: "health", severity: "success", when: (c) => c.finance.totalIncome > 0 && c.finance.remainingBalance > c.finance.totalIncome * 0.25 && c.debtTotal === 0, message: () => "Ունեք բարձր ազատ մնացորդ եւ պարտք չունեք․ սա շատ ուժեղ համադրություն է։" },
  { id: "income-01", group: "income", severity: "info", when: (c) => toNumber(c.profile.otherIncome) > 0, message: (c) => `Այլ եկամուտը կազմում է ${formatCurrency(c.profile.otherIncome)}։ Պահեք դրա առնվազն կեսը խնայողության մեջ։` },
  { id: "income-02", group: "income", severity: "warning", when: (c) => c.finance.totalIncome > 0 && toNumber(c.profile.otherIncome) === 0, message: () => "Այլ եկամուտ չկա։ Եթե հնարավոր է, ստեղծեք փոքր լրացուցիչ եկամտի աղբյուր։" },
  { id: "income-03", group: "income", severity: "success", when: (c) => toNumber(c.profile.otherIncome) > toNumber(c.profile.salary) * 0.2, message: () => "Այլ եկամուտը նշանակալի է։ Սա լավ դիվերսիֆիկացիա է։" },
  { id: "budget-01", group: "budget", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `Խորհուրդ տրվող ազատ ծախսերի շեմը ${formatCurrency(c.recommendedBudget.flexible)} է։` },
  { id: "budget-02", group: "budget", severity: "warning", when: (c) => c.finance.totalIncome > 0 && c.finance.variableExpenses > c.recommendedBudget.flexible, message: () => "Փոփոխական ծախսերը գերազանցում են առաջարկվող ազատ ծախսերի շեմը։" },
  { id: "budget-03", group: "budget", severity: "success", when: (c) => c.finance.totalIncome > 0 && c.finance.variableExpenses <= c.recommendedBudget.flexible && c.finance.variableExpenses > 0, message: () => "Փոփոխական ծախսերը տեղավորվում են առաջարկվող բյուջեի մեջ։" },
  { id: "savings-13", group: "savings", severity: "warning", when: (c) => c.emergencyFundTarget > 0 && c.finance.yearSavings < c.emergencyFundTarget, message: (c) => `Արտակարգ ֆոնդի նպատակային չափը մոտ ${formatCurrency(c.emergencyFundTarget)} է, իսկ 1 տարվա կանխատեսումը դեռ դրանից ցածր է։` },
  { id: "savings-14", group: "savings", severity: "success", when: (c) => c.emergencyFundTarget > 0 && c.finance.yearSavings >= c.emergencyFundTarget, message: () => "Ներկա տեմպով 1 տարվա ընթացքում կարող եք ձևավորել բավարար արտակարգ ֆոնդ։" },
  { id: "savings-15", group: "savings", severity: "info", when: (c) => c.emergencyFundMonths !== null, message: (c) => `Արտակարգ ֆոնդին հասնելու մոտավոր ժամկետը ${c.emergencyFundMonths} ամիս է։` },
  { id: "savings-16", group: "savings", severity: "warning", when: (c) => c.finance.currentSavings > 0 && c.finance.currentSavings < 25000, message: () => "Խնայողության գումարը շատ փոքր է դրամական շոկերին դիմանալու համար։ Փորձեք ավելացնել առնվազն 10,000-15,000 ֏։" },
  { id: "savings-17", group: "savings", severity: "success", when: (c) => c.finance.currentSavings >= 100000, message: (c) => `Ամսական ${formatCurrency(c.finance.currentSavings)} խնայողությունը լավ հիմք է միջնաժամկետ նպատակների համար։` },
  { id: "savings-18", group: "savings", severity: "warning", when: (c) => c.goal > 0 && c.goalMonths !== null && c.goalMonths > 18 && c.finance.savingsRate < 20, message: () => "Նպատակը կարճացնելու համար խնայողության տոկոսը պետք է մոտեցնել 20%-ին։" },
  { id: "savings-19", group: "savings", severity: "info", when: (c) => c.biggestCategory && c.finance.currentSavings > 0, message: (c) => `${c.biggestCategory.name} կատեգորիայի 10% կրճատումը կավելացնի խնայողությունը մոտ ${formatCurrency(c.biggestCategory.amount * 0.1)}-ով։` },
  { id: "savings-20", group: "savings", severity: "success", when: (c) => c.finance.savingsRate >= 20 && c.debtTotal === 0, message: () => "20%+ խնայողություն եւ պարտքի բացակայություն՝ շատ առողջ ֆինանսական համադրություն է։" },
  { id: "debt-11", group: "debt", severity: "critical", when: (c) => c.debtTotal > c.finance.totalIncome && c.finance.totalIncome > 0, message: () => "Պարտքը գերազանցում է ամսական եկամուտը։ Նոր պարտք վերցնելը խորհուրդ չի տրվում։" },
  { id: "debt-12", group: "debt", severity: "danger", when: (c) => c.debtTotal > 0 && c.finance.remainingBalance < 0, message: () => "Բացասական մնացորդի պայմաններում պարտքի սպասարկումը ռիսկային է։ Նախ վերականգնեք դրական cashflow։" },
  { id: "debt-13", group: "debt", severity: "warning", when: (c) => c.debtTotal > 0 && c.finance.savingsRate < 10, message: () => "Պարտքեր կան, իսկ խնայողության տոկոսը ցածր է։ Պետք է ընտրել պարտք փակելու հստակ մեթոդ։" },
  { id: "debt-14", group: "debt", severity: "info", when: (c) => c.debtTotal > 0, message: () => "Եթե ունեք տարբեր պարտքեր, համեմատեք տոկոսադրույքները եւ փակեք ամենաթանկ պարտքը առաջինը։" },
  { id: "debt-15", group: "debt", severity: "warning", when: (c) => c.debtToIncomeRatio > 15 && c.finance.currentSavings < c.debtTotal * 0.1, message: () => "Պարտքի արագ մարումը դանդաղ է լինելու, եթե ամսական ազատ գումարը չի հասնում պարտքի 10%-ին։" },
  { id: "debt-16", group: "debt", severity: "success", when: (c) => c.debtTotal > 0 && c.finance.currentSavings >= c.debtTotal, message: () => "Տեսականորեն կարող եք պարտքը փակել մեկ ամսվա ազատ մնացորդով։ Համեմատեք դա արտակարգ ֆոնդի կարիքի հետ։" },
  { id: "debt-17", group: "debt", severity: "danger", when: (c) => c.debtToIncomeRatio > 35 && c.finance.totalExpenses > c.finance.totalIncome * 0.85, message: () => "Պարտքային եւ ծախսային բեռները միասին բարձր են։ Սա ամենակարեւոր ռիսկն է։" },
  { id: "debt-18", group: "debt", severity: "info", when: (c) => c.debtTotal === 0 && c.goal > 0, message: () => "Քանի որ պարտք չունեք, նպատակին հասնելու համար կարող եք ամբողջ ազատ մնացորդը ուղղել խնայողությանը։" },
  { id: "expenses-16", group: "expense", severity: "warning", when: (c) => categoryRatio(c, "Other") > 12, message: () => "Այլ կատեգորիայի ծախսերը բարձր են։ Փորձեք դրանք մանրամասնել, որպեսզի պարզ լինի՝ որտեղ է արտահոսքը։" },
  { id: "expenses-17", group: "expense", severity: "warning", when: (c) => c.finance.variableExpenses > c.finance.totalIncome * 0.45, message: () => "Փոփոխական ծախսերը անցնում են եկամտի 45%-ը։ Սա կրճատման հիմնական գոտին է։" },
  { id: "expenses-18", group: "expense", severity: "success", when: (c) => c.finance.variableExpenses > 0 && c.finance.variableExpenses < c.finance.totalIncome * 0.25, message: () => "Փոփոխական ծախսերը լավ վերահսկվում են եկամտի համեմատ։" },
  { id: "expenses-19", group: "expense", severity: "warning", when: (c) => c.spendingTrend.direction === "up" && c.spendingTrend.change > 5 && c.spendingTrend.change <= 20, message: (c) => `Ծախսերը աճել են ${c.spendingTrend.change.toFixed(1)}%-ով։ Դեռ կառավարելի է, բայց հետևեք հաջորդ ամսին։` },
  { id: "expenses-20", group: "expense", severity: "info", when: (c) => c.spendingTrend.direction === "flat" && Object.keys(c.monthlyTotals).length >= 2, message: () => "Ծախսերի միտումը կայուն է։ Հիմա կարող եք փոքր կրճատումներ անել առանց մեծ սթրեսի։" },
  { id: "expenses-21", group: "expense", severity: "warning", when: (c) => categoryAmount(c, "Entertainment") > categoryAmount(c, "Food") && categoryAmount(c, "Entertainment") > 0, message: () => "Ժամանցի ծախսերը սննդից բարձր են։ Սա կարող է ցույց տալ ոչ պարտադիր ծախսերի գերակշռում։" },
  { id: "expenses-22", group: "expense", severity: "info", when: (c) => c.expenses.length > 0 && c.expenses.length < 5, message: () => "Ծախսերի գրառումները դեռ քիչ են։ Ավելի շատ տվյալը կդարձնի վերլուծությունը ճշգրիտ։" },
  { id: "expenses-23", group: "expense", severity: "success", when: (c) => c.expenses.length >= 10, message: () => "Ծախսերի լավ պատմություն ունեք։ Վերլուծությունը արդեն ավելի վստահելի է։" },
  { id: "goal-11", group: "goal", severity: "warning", when: (c) => c.goal > 0 && c.finance.currentSavings > 0 && c.goal / c.finance.currentSavings > 36, message: () => "Նպատակը 3 տարուց ավելի երկար է տեւելու ներկա տեմպով։ Այն բաժանեք փոքր փուլերի։" },
  { id: "goal-12", group: "goal", severity: "success", when: (c) => c.goal > 0 && c.finance.currentSavings > 0 && c.goal / c.finance.currentSavings <= 3, message: () => "Նպատակը շատ մոտ է։ Կարող եք կենտրոնանալ վերջին փուլը արագ փակելու վրա։" },
  { id: "goal-13", group: "goal", severity: "info", when: (c) => c.goal > 0 && c.finance.currentSavings > 0, message: (c) => `Նպատակին 12 ամսում հասնելու համար պետք է խնայել մոտ ${formatCurrency(c.goal / 12)} ամսական։` },
  { id: "goal-14", group: "goal", severity: "warning", when: (c) => c.goal > 0 && c.finance.totalIncome > 0 && c.goal / 12 > c.finance.totalIncome * 0.4, message: () => "Նպատակի 12-ամսյա պլանը պահանջում է եկամտի 40%-ից ավելի խնայողություն, ինչը դժվար է։" },
  { id: "goal-15", group: "goal", severity: "success", when: (c) => c.goal > 0 && c.finance.currentSavings >= c.goal / 12, message: () => "Ներկա խնայողությունը բավարար է նպատակին 1 տարվա ընթացքում հասնելու համար։" },
  { id: "goal-16", group: "goal", severity: "info", when: (c) => c.goal > 0 && c.biggestCategory, message: (c) => `${c.biggestCategory.name} կատեգորիայի 15% կրճատումը կարող է արագացնել նպատակին հասնելը։` },
  { id: "car-01", group: "car", severity: "success", when: (c) => c.safeCarBudget > 0 && c.finance.savingsRate >= 20 && c.debtToIncomeRatio < 20, message: (c) => `Մեքենայի մոտավոր անվտանգ բյուջեն ${formatCurrency(c.safeCarBudget)} է։` },
  { id: "car-02", group: "car", severity: "danger", when: (c) => c.finance.remainingBalance <= 0, message: () => "Մեքենա գնելը հիմա վտանգավոր է, քանի որ ամսական ազատ մնացորդ չկա։" },
  { id: "car-03", group: "car", severity: "warning", when: (c) => c.debtToIncomeRatio >= 25, message: () => "Պարտքային բեռը բարձր է մեքենայի նոր պարտավորության համար։" },
  { id: "car-04", group: "car", severity: "warning", when: (c) => c.finance.savingsRate < 15 && c.finance.totalIncome > 0, message: () => "Մեքենայի գնումից առաջ խնայողության տոկոսը լավ է հասցնել առնվազն 15%-ի։" },
  { id: "car-05", group: "car", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `Մեքենայի սպասարկման պահպանողական ամսական պահուստը մոտ ${formatCurrency(Math.max(c.finance.totalIncome * 0.08, 25000))} է։` },
  { id: "car-06", group: "car", severity: "warning", when: (c) => categoryRatio(c, "Transport") > 12, message: () => "Տրանսպորտի ծախսերն արդեն բարձր են, մեքենան կարող է դրանք ավելի մեծացնել։" },
  { id: "car-07", group: "car", severity: "success", when: (c) => c.debtTotal === 0 && c.finance.currentSavings > c.finance.totalIncome * 0.2, message: () => "Պարտք չունենալը եւ դրական խնայողությունը լավ նախապայման են մեքենայի պլանավորման համար։" },
  { id: "rent-01", group: "rent", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `Անվտանգ վարձի շեմը մոտ ${formatCurrency(c.safeRent)} է։` },
  { id: "rent-02", group: "rent", severity: "warning", when: (c) => c.fixedExpenseRatio > 35, message: () => "Ֆիքսված ծախսերն արդեն անցնում են 35%-ը։ Նոր վարձը կարող է ռիսկային լինել։" },
  { id: "rent-03", group: "rent", severity: "danger", when: (c) => c.fixedExpenseRatio > 50, message: () => "Բնակարանային կամ ֆիքսված ծախսերի բեռը շատ բարձր է։ Վարձի ավելացումը խորհուրդ չի տրվում։" },
  { id: "rent-04", group: "rent", severity: "success", when: (c) => c.fixedExpenseRatio > 0 && c.fixedExpenseRatio <= 30, message: () => "Ֆիքսված ծախսերը առողջ սահմանում են վարձի պլանավորման համար։" },
  { id: "rent-05", group: "rent", severity: "warning", when: (c) => c.finance.savingsRate < 10 && c.finance.totalIncome > 0, message: () => "Վարձի որոշումից առաջ խնայողության տոկոսը լավ է հասցնել առնվազն 10%-ի։" },
  { id: "rent-06", group: "rent", severity: "info", when: (c) => c.finance.totalIncome > 0, message: () => "Վարձը հաշվարկելիս մի մոռացեք կոմունալները, ինտերնետը եւ տեղափոխման ծախսերը։" },
  { id: "purchase-01", group: "purchase", severity: "info", when: (c) => c.finance.currentSavings > 0, message: (c) => `Անվտանգ մեծ գնումի մոտավոր շեմը ${formatCurrency(c.safeBigPurchase)} է։` },
  { id: "purchase-02", group: "purchase", severity: "danger", when: (c) => c.finance.currentSavings <= 0, message: () => "Մեծ գնումը հիմա խորհուրդ չի տրվում, քանի որ ազատ խնայողություն չկա։" },
  { id: "purchase-03", group: "purchase", severity: "warning", when: (c) => c.finance.currentSavings > 0 && c.safeBigPurchase < c.finance.totalIncome * 0.2, message: () => "Մեծ գնումի անվտանգ շեմը ցածր է։ Ավելի լավ է մի քանի ամիս կուտակել։" },
  { id: "purchase-04", group: "purchase", severity: "warning", when: (c) => c.debtToIncomeRatio > 25, message: () => "Մեծ գնումից առաջ լավ է նվազեցնել պարտքային բեռը։" },
  { id: "purchase-05", group: "purchase", severity: "info", when: (c) => c.finance.currentSavings > 0, message: () => "Մեծ գնումից հետո պահեք առնվազն 3 ամսվա ծախսերի չափ արտակարգ պահուստ։" },
  { id: "purchase-06", group: "purchase", severity: "warning", when: (c) => c.goal > 0 && c.goalMonths !== null && c.goalMonths > 12, message: () => "Մեծ գնումը կարող է հետաձգել ձեր խնայողության նպատակը։" },
  { id: "budget-04", group: "budget", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `50/30/20 մոտեցմամբ խնայողության շեմը ${formatCurrency(c.finance.totalIncome * 0.2)} է։` },
  { id: "budget-05", group: "budget", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `Սննդի առաջարկվող շեմը մոտ ${formatCurrency(c.finance.totalIncome * 0.18)} է։` },
  { id: "budget-06", group: "budget", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `Տրանսպորտի առաջարկվող շեմը մոտ ${formatCurrency(c.finance.totalIncome * 0.08)} է։` },
  { id: "budget-07", group: "budget", severity: "info", when: (c) => c.finance.totalIncome > 0, message: (c) => `Ժամանցի առաջարկվող շեմը մոտ ${formatCurrency(c.finance.totalIncome * 0.07)} է։` },
  { id: "budget-08", group: "budget", severity: "info", when: (c) => c.debtTotal > 0 && c.finance.totalIncome > 0, message: (c) => `Պարտքերի մարման առողջ ամսական շեմը մոտ ${formatCurrency(c.finance.totalIncome * 0.15)} է։` },
  { id: "budget-09", group: "budget", severity: "warning", when: (c) => categoryAmount(c, "Food") > c.finance.totalIncome * 0.18 && c.finance.totalIncome > 0, message: () => "Սննդի ծախսերը գերազանցում են առաջարկվող բյուջեն։" },
  { id: "budget-10", group: "budget", severity: "warning", when: (c) => categoryAmount(c, "Transport") > c.finance.totalIncome * 0.08 && c.finance.totalIncome > 0, message: () => "Տրանսպորտի ծախսերը գերազանցում են առաջարկվող բյուջեն։" },
  { id: "health-11", group: "health", severity: "warning", when: (c) => c.finance.healthScore < 50 && c.finance.savingsRate < 10, message: () => "Score-ը բարձրացնելու ամենաարագ ճանապարհը խնայողությունը 10%-ից վեր բարձրացնելն է։" },
  { id: "health-12", group: "health", severity: "warning", when: (c) => c.finance.healthScore < 50 && c.debtToIncomeRatio > 30, message: () => "Score-ի հիմնական խնդիրներից մեկը բարձր պարտքային բեռն է։" },
  { id: "health-13", group: "health", severity: "info", when: (c) => c.biggestCategory, message: (c) => `Top գործողություն 1․ կրճատել ${c.biggestCategory.name} կատեգորիան։` },
  { id: "health-14", group: "health", severity: "info", when: (c) => c.finance.savingsRate < 20 && c.finance.totalIncome > 0, message: () => "Top գործողություն 2․ խնայողությունը հասցնել 20%-ի։" },
  { id: "health-15", group: "health", severity: "info", when: (c) => c.debtTotal > 0, message: () => "Top գործողություն 3․ պարտքերի մարման առանձին պլան կազմել։" }
];
