const STORAGE_KEY = "moneyos.v1";
const fmt = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const demoData = {
  onboarded: false,
  theme: "dark",
  streak: { count: 1, lastVisit: new Date().toDateString() },
  income: { salary: 0, side: 0, bonus: 0, other: 0 },
  expenses: [
    { name: "Rent", amount: 0, recurring: true, notes: "Home base" },
    { name: "Food", amount: 0, recurring: true, notes: "Groceries" },
    {
      name: "Subscriptions",
      amount: 0,
      recurring: true,
      notes: "Audit quarterly",
    },
    { name: "Shopping", amount: 0, recurring: false, notes: "Wants" },
    { name: "Dining out", amount: 0, recurring: false, notes: "" },
    { name: "Transport", amount: 0, recurring: true, notes: "" },
    { name: "EMI", amount: 0, recurring: true, notes: "Loan payment" },
    { name: "Gym", amount: 0, recurring: true, notes: "" },
    { name: "Travel", amount: 0, recurring: false, notes: "" },
    { name: "Miscellaneous", amount: 0, recurring: false, notes: "Leak watch" },
  ],
  debts: [
    {
      name: "Personal Loan",
      amount: 200000,
      interest: 13,
      emi: 60000,
      months: 22,
      type: "personal loan",
    },
  ],
  investments: [
    { type: "SIP", amount: 100000, current: 2000000 },
    { type: "Stocks", amount: 0, current: 45000 },
    { type: "Mutual funds", amount: 0, current: 60000 },
    { type: "EPF/PF", amount: 0, current: 120000 },
    { type: "Gold", amount: 0, current: 30000 },
    { type: "Crypto", amount: 0, current: 8000 },
    { type: "FD", amount: 0, current: 25000 },
  ],
  savings: { emergency: 80000, bank: 65000, cash: 5000, assets: 0 },
  profile: {
    age: 28,
    country: "India",
    risk: "moderate",
    jobStability: "medium",
    dependents: 0,
    horizon: 25,
  },
  dailyExpenses: [
    {
      id: "demo-1",
      name: "Coffee",
      amount: 180,
      category: "Dining out",
      note: "coffee 180",
      date: new Date().toISOString().slice(0, 10),
      time: "10:15",
      createdAt: new Date().toISOString(),
    },
    {
      id: "demo-2",
      name: "Groceries",
      amount: 1250,
      category: "Food",
      note: "groceries 1250",
      date: new Date().toISOString().slice(0, 10),
      time: "18:40",
      createdAt: new Date().toISOString(),
    },
  ],
  goals: [
    {
      id: "goal-1",
      name: "Japan trip",
      type: "Travel",
      target: 250000,
      saved: 40000,
      date: nextYearDate(10),
      priority: "High",
      createdAt: new Date().toISOString(),
    },
    {
      id: "goal-2",
      name: "Car down payment",
      type: "Car",
      target: 400000,
      saved: 90000,
      date: nextYearDate(18),
      priority: "Medium",
      createdAt: new Date().toISOString(),
    },
  ],
  reviews: {},
  history: [],
};

let state = loadState();
const charts = {};
let voiceRecognition = null;
let voiceListening = false;
let editingDailyId = null;
let editingGoalId = null;

document.addEventListener("DOMContentLoaded", init);

function init() {
  ensureOfflineChartFallback();
  updateStreak();
  bindNavigation();
  bindControls();
  renderAll();
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(demoData);
  try {
    return mergeDeep(structuredClone(demoData), JSON.parse(saved));
  } catch {
    return structuredClone(demoData);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function mergeDeep(base, next) {
  Object.keys(next || {}).forEach((key) => {
    if (Array.isArray(next[key])) base[key] = next[key];
    else if (next[key] && typeof next[key] === "object")
      base[key] = mergeDeep(base[key] || {}, next[key]);
    else base[key] = next[key];
  });
  return base;
}

function metrics() {
  const income = sum(Object.values(state.income));
  const dailyExpenses = monthlyDailyExpenseTotal();
  const expenses =
    sum(state.expenses.map((x) => +x.amount || 0)) + dailyExpenses;
  const debtEmi = sum(state.debts.map((x) => +x.emi || 0));
  const debt = sum(state.debts.map((x) => +x.amount || 0));
  const monthlyInvest = sum(state.investments.map((x) => +x.amount || 0));
  const investmentValue = sum(state.investments.map((x) => +x.current || 0));
  const cash =
    (+state.savings.emergency || 0) +
    (+state.savings.bank || 0) +
    (+state.savings.cash || 0);
  const assets = +state.savings.assets || 0;
  const netWorth = assets + investmentValue + cash - debt;
  const cashFlow = income - expenses - monthlyInvest;
  const savingsRate = income ? ((income - expenses) / income) * 100 : 0;
  const debtRatio = income ? debtEmi / income : 0;
  const monthsCovered = expenses
    ? (+state.savings.emergency || 0) / expenses
    : 0;
  const investConsistency = income ? monthlyInvest / income : 0;
  const spendingControl = income ? Math.max(0, 1 - expenses / income) : 0;
  const score = clamp(
    savingsRate * 0.55 +
      (1 - clamp(debtRatio, 0, 0.6) / 0.6) * 20 +
      clamp(monthsCovered / 6, 0, 1) * 20 +
      clamp(investConsistency / 0.2, 0, 1) * 20 +
      spendingControl * 15,
    0,
    100
  );
  return {
    income,
    expenses,
    dailyExpenses,
    debtEmi,
    debt,
    monthlyInvest,
    investmentValue,
    cash,
    assets,
    netWorth,
    cashFlow,
    savingsRate,
    debtRatio,
    monthsCovered,
    investConsistency,
    score,
  };
}

function renderAll() {
  document.documentElement.dataset.theme = state.theme;
  document
    .getElementById("onboarding")
    .classList.toggle("hidden", state.onboarded);
  renderDashboard();
  renderInputs();
  renderDailyExpenses();
  renderGoals();
  renderBehavior();
  renderBudget();
  renderDebt();
  renderFreedom();
  renderInvest();
  renderReview();
  renderAnalytics();
  saveState();
}

function renderDashboard() {
  const m = metrics();
  animateNumber("healthScore", Math.round(m.score));
  document
    .getElementById("scoreRing")
    .style.setProperty("--score", `${m.score}%`);
  document.getElementById("cashFlowStatus").textContent =
    m.cashFlow >= 0 ? "Surplus month" : "Deficit month";
  document.getElementById("streakCount").textContent = state.streak.count;
  document.getElementById("metricGrid").innerHTML = [
    card("Monthly income", m.income, pct(m.income, 150000)),
    card(
      "Total expenses",
      m.expenses,
      pct(m.expenses, Math.max(m.income, 1)),
      true
    ),
    card(
      "Savings rate",
      `${Math.round(m.savingsRate)}%`,
      clamp(m.savingsRate, 0, 100)
    ),
    card("Investments", m.investmentValue, pct(m.investmentValue, 1000000)),
    card("Debt remaining", m.debt, pct(m.debt, 500000), true),
    card("Emergency fund", state.savings.emergency, pct(m.monthsCovered, 6)),
    card("Net worth", m.netWorth, pct(m.netWorth, 1000000)),
    card(
      "Cash flow left",
      m.cashFlow,
      pct(Math.max(m.cashFlow, 0), Math.max(m.income, 1))
    ),
    card(
      "Goal funding need",
      totalGoalMonthlyNeed(),
      pct(totalGoalMonthlyNeed(), Math.max(m.cashFlow, 1)),
      true
    ),
  ].join("");
  document.getElementById("smartAlerts").innerHTML = insights()
    .map(insightCard)
    .join("");
  drawChart(
    "cashFlowChart",
    "bar",
    ["Income", "Expenses", "Investing", "Left"],
    [m.income, m.expenses, m.monthlyInvest, m.cashFlow],
    ["#f1c65b", "#ff6b6b", "#7ab7ff", "#58d68d"]
  );
}

function card(label, value, progress, inverse = false) {
  const display = typeof value === "number" ? fmt.format(value) : value;
  const width = inverse
    ? 100 - clamp(progress, 0, 100)
    : clamp(progress, 0, 100);
  return `<article class="metric-card"><span>${label}</span><strong>${display}</strong><div class="progress"><i style="--value:${width}%"></i></div></article>`;
}

function insights() {
  const m = metrics();
  const list = [];
  if (m.savingsRate >= 35)
    list.push([
      "Wealth engine is humming",
      "Your savings rate is elite. Keep automation boring and let compounding do the dramatic work.",
    ]);
  else if (m.savingsRate < 15)
    list.push([
      "Savings leak detected",
      "Your current margin is thin. Cut one convenience leak and automate the first transfer after income lands.",
    ]);
  if (m.debtRatio > 0.25)
    list.push([
      "Debt pressure is high",
      "EMIs are taking too much oxygen. Prioritize high-interest payoff before upgrading lifestyle.",
    ]);
  if (m.monthsCovered < 3)
    list.push([
      "Emergency runway is short",
      "Build a 3-month buffer before taking big investing risks. Peace is a financial asset.",
    ]);
  if (m.investConsistency < 0.1)
    list.push([
      "Future wealth underfunded",
      "Aim to invest at least 10% of income. Small automatic SIPs beat heroic random decisions.",
    ]);
  if (!list.length)
    list.push([
      "Balanced and disciplined",
      "Your system is stable. The next move is optimization, not panic.",
    ]);
  return list;
}

function renderInputs() {
  bindPathInputs();
  renderSimpleInputs();
  renderExpenseList();
  renderDebtList();
  renderInvestmentList();
}

function renderSimpleInputs() {
  const values = simpleInputValues();
  document.querySelectorAll("[data-simple]").forEach((input) => {
    input.value = values[input.dataset.simple] ?? "";
    input.onchange = () => {
      const value = input.type === "number" ? +input.value : input.value;
      applySimpleInput(input.dataset.simple, value);
      renderAll();
    };
  });
}

function simpleInputValues() {
  const m = metrics();
  return {
    income: m.income,
    essentials: essentialsTotal(),
    lifestyle: flexibleBaselineTotal(),
    emi: m.debtEmi || categoryAmount("EMI"),
    monthlyInvest: m.monthlyInvest,
    debt: m.debt,
    emergency: state.savings.emergency,
    cash: (+state.savings.bank || 0) + (+state.savings.cash || 0),
    investmentValue: m.investmentValue,
    age: state.profile.age,
    risk: state.profile.risk,
    jobStability: state.profile.jobStability,
  };
}

function applySimpleInput(key, value) {
  const numeric = +value || 0;
  if (key === "income") {
    state.income = { salary: numeric, side: 0, bonus: 0, other: 0 };
  }
  if (key === "essentials") {
    setCategory(
      "Rent",
      Math.round(numeric * 0.58),
      true,
      "Auto-estimated from simple mode"
    );
    setCategory(
      "Food",
      Math.round(numeric * 0.22),
      true,
      "Auto-estimated from simple mode"
    );
    setCategory(
      "Transport",
      Math.round(numeric * 0.12),
      true,
      "Auto-estimated from simple mode"
    );
    setCategory(
      "Gym",
      Math.max(
        0,
        numeric -
          categoryAmount("Rent") -
          categoryAmount("Food") -
          categoryAmount("Transport")
      ),
      true,
      "Auto-estimated from simple mode"
    );
  }
  if (key === "lifestyle") {
    setCategory(
      "Shopping",
      Math.round(numeric * 0.3),
      false,
      "Auto-estimated from simple mode"
    );
    setCategory(
      "Dining out",
      Math.round(numeric * 0.25),
      false,
      "Auto-estimated from simple mode"
    );
    setCategory(
      "Subscriptions",
      Math.round(numeric * 0.12),
      true,
      "Auto-estimated from simple mode"
    );
    setCategory(
      "Travel",
      Math.round(numeric * 0.13),
      false,
      "Auto-estimated from simple mode"
    );
    setCategory(
      "Miscellaneous",
      Math.max(
        0,
        numeric -
          categoryAmount("Shopping") -
          categoryAmount("Dining out") -
          categoryAmount("Subscriptions") -
          categoryAmount("Travel")
      ),
      false,
      "Auto-estimated from simple mode"
    );
  }
  if (key === "emi") {
    setCategory("EMI", numeric, true, "Debt payment");
    ensureDebt().emi = numeric;
    state.debts.slice(1).forEach((debt) => (debt.emi = 0));
  }
  if (key === "monthlyInvest") {
    state.investments.forEach((item) => (item.amount = 0));
    ensureInvestment("SIP").amount = numeric;
  }
  if (key === "debt") {
    const debt = ensureDebt();
    debt.amount = numeric;
    debt.months = debt.emi ? Math.ceil(numeric / debt.emi) : debt.months;
    state.debts.slice(1).forEach((item) => (item.amount = 0));
  }
  if (key === "emergency") {
    state.savings.emergency = numeric;
  }
  if (key === "cash") {
    state.savings.bank = Math.round(numeric * 0.9);
    state.savings.cash = Math.max(0, numeric - state.savings.bank);
  }
  if (key === "investmentValue") {
    state.investments.forEach((item) => (item.current = 0));
    ensureInvestment("SIP").current = numeric;
  }
  if (key === "age") state.profile.age = numeric;
  if (key === "risk") state.profile.risk = value;
  if (key === "jobStability") state.profile.jobStability = value;
}

function bindPathInputs() {
  document.querySelectorAll("[data-path]").forEach((input) => {
    input.value = getPath(state, input.dataset.path) ?? "";
    input.onchange = () => {
      setPath(
        state,
        input.dataset.path,
        input.type === "number" ? +input.value : input.value
      );
      renderAll();
    };
  });
}

function renderExpenseList() {
  document.getElementById("expenseList").innerHTML = state.expenses
    .map(
      (x, i) => `
    <div class="row-card">
      <label>Name<input value="${escapeHtml(
        x.name
      )}" data-edit="expenses.${i}.name"></label>
      <label>Amount<input type="number" value="${
        x.amount
      }" data-edit="expenses.${i}.amount"></label>
      <label>Recurring<input type="checkbox" ${
        x.recurring ? "checked" : ""
      } data-edit="expenses.${i}.recurring"></label>
      <label>Note<input value="${escapeHtml(
        x.notes || ""
      )}" data-edit="expenses.${i}.notes"></label>
      <button class="delete" data-delete-expense="${i}">×</button>
    </div>`
    )
    .join("");
  bindEditableList();
}

function renderDebtList() {
  document.getElementById("debtList").innerHTML = state.debts
    .map(
      (x, i) => `
    <div class="row-card debt">
      <label>Name<input value="${escapeHtml(
        x.name
      )}" data-edit="debts.${i}.name"></label>
      <label>Amount<input type="number" value="${
        x.amount
      }" data-edit="debts.${i}.amount"></label>
      <label>Interest %<input type="number" value="${
        x.interest
      }" data-edit="debts.${i}.interest"></label>
      <label>EMI<input type="number" value="${
        x.emi
      }" data-edit="debts.${i}.emi"></label>
      <label>Months<input type="number" value="${
        x.months || 0
      }" data-edit="debts.${i}.months"></label>
      <label>Type<input value="${escapeHtml(
        x.type
      )}" data-edit="debts.${i}.type"></label>
      <button class="delete" data-delete-debt="${i}">×</button>
    </div>`
    )
    .join("");
  bindEditableList();
}

function renderInvestmentList() {
  document.getElementById("investmentList").innerHTML = state.investments
    .map(
      (x, i) => `
    <div class="row-card investment">
      <label>Type<input value="${escapeHtml(
        x.type
      )}" data-edit="investments.${i}.type"></label>
      <label>Monthly<input type="number" value="${
        x.amount
      }" data-edit="investments.${i}.amount"></label>
      <label>Current<input type="number" value="${
        x.current
      }" data-edit="investments.${i}.current"></label>
      <button class="delete" data-delete-investment="${i}">×</button>
    </div>`
    )
    .join("");
  bindEditableList();
}

function bindEditableList() {
  document.querySelectorAll("[data-edit]").forEach((input) => {
    input.onchange = () => {
      const value =
        input.type === "number"
          ? +input.value
          : input.type === "checkbox"
          ? input.checked
          : input.value;
      setPath(state, input.dataset.edit, value);
      renderAll();
    };
  });
  document
    .querySelectorAll("[data-delete-expense]")
    .forEach(
      (b) => (b.onclick = () => removeAt("expenses", +b.dataset.deleteExpense))
    );
  document
    .querySelectorAll("[data-delete-debt]")
    .forEach(
      (b) => (b.onclick = () => removeAt("debts", +b.dataset.deleteDebt))
    );
  document
    .querySelectorAll("[data-delete-investment]")
    .forEach(
      (b) =>
        (b.onclick = () => removeAt("investments", +b.dataset.deleteInvestment))
    );
}

function renderDailyExpenses() {
  const now = new Date();
  const dateInput = document.getElementById("expenseDate");
  const timeInput = document.getElementById("expenseTime");
  if (!dateInput.value) dateInput.value = now.toISOString().slice(0, 10);
  if (!timeInput.value) timeInput.value = now.toTimeString().slice(0, 5);
  document.getElementById("expenseCategory").innerHTML = expenseCategories()
    .map((name) => `<option>${escapeHtml(name)}</option>`)
    .join("");

  const monthEntries = currentMonthDailyExpenses();
  const total = sum(monthEntries.map((entry) => entry.amount));
  document.getElementById("dailyMonthTotal").textContent = fmt.format(total);
  document.getElementById("dailyInsights").innerHTML = dailyExpenseInsights(
    monthEntries
  )
    .map(insightCard)
    .join("");
  document.getElementById("dailyExpenseList").innerHTML =
    state.dailyExpenses
      .slice()
      .sort((a, b) =>
        `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`)
      )
      .slice(0, 30)
      .map(
        (entry) => `
      <div class="transaction-row">
        <div>
          <strong>${escapeHtml(entry.name)}</strong>
          <span>${escapeHtml(entry.category)} • ${formatEntryDate(entry)}</span>
        </div>
        <div>
          <strong>${fmt.format(entry.amount)}</strong>
          <button class="small" data-edit-daily="${entry.id}">Edit</button>
          <button class="delete" data-delete-daily="${entry.id}">×</button>
        </div>
      </div>
    `
      )
      .join("") ||
    `<div class="insight-card"><strong>No daily expenses yet</strong><p>Log one by typing or using voice. It will immediately flow into your dashboard.</p></div>`;
  document.querySelectorAll("[data-delete-daily]").forEach((button) => {
    button.onclick = () => {
      state.dailyExpenses = state.dailyExpenses.filter(
        (entry) => entry.id !== button.dataset.deleteDaily
      );
      if (editingDailyId === button.dataset.deleteDaily) resetDailyForm();
      renderAll();
    };
  });
  document.querySelectorAll("[data-edit-daily]").forEach((button) => {
    button.onclick = () => editDailyExpense(button.dataset.editDaily);
  });
}

function addDailyExpense(event) {
  event.preventDefault();
  const phrase = document.getElementById("expensePhrase").value.trim();
  const parsed = parseExpensePhrase(phrase);
  const amount =
    +document.getElementById("expenseAmount").value || parsed.amount;
  const name =
    document.getElementById("expenseName").value.trim() || parsed.name;
  const category =
    document.getElementById("expenseCategory").value || parsed.category;
  const date =
    document.getElementById("expenseDate").value ||
    new Date().toISOString().slice(0, 10);
  const time =
    document.getElementById("expenseTime").value ||
    new Date().toTimeString().slice(0, 5);
  if (!amount || !name) {
    alert("Add at least an amount and a name, like: coffee 180.");
    return;
  }
  if (editingDailyId) {
    const entry = state.dailyExpenses.find(
      (item) => item.id === editingDailyId
    );
    if (entry)
      Object.assign(entry, {
        name,
        amount,
        category,
        note: phrase,
        date,
        time,
        updatedAt: new Date().toISOString(),
      });
  } else {
    state.dailyExpenses.unshift({
      id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
      name,
      amount,
      category,
      note: phrase,
      date,
      time,
      createdAt: new Date().toISOString(),
    });
  }
  resetDailyForm();
  renderAll();
}

function editDailyExpense(id) {
  const entry = state.dailyExpenses.find((item) => item.id === id);
  if (!entry) return;
  editingDailyId = id;
  document.getElementById("expensePhrase").value =
    entry.note || `${entry.name} ${entry.amount}`;
  document.getElementById("expenseAmount").value = entry.amount;
  document.getElementById("expenseName").value = entry.name;
  document.getElementById("expenseCategory").value = entry.category;
  document.getElementById("expenseDate").value = entry.date;
  document.getElementById("expenseTime").value = entry.time;
  document.getElementById("dailySubmitBtn").textContent = "Update expense";
  document.getElementById("cancelDailyEdit").classList.remove("hidden");
  showSection("daily");
}

function resetDailyForm() {
  editingDailyId = null;
  document.getElementById("dailyExpenseForm").reset();
  document.getElementById("expenseDate").value = new Date()
    .toISOString()
    .slice(0, 10);
  document.getElementById("expenseTime").value = new Date()
    .toTimeString()
    .slice(0, 5);
  document.getElementById("dailySubmitBtn").textContent = "Add expense";
  document.getElementById("cancelDailyEdit").classList.add("hidden");
}

function previewExpensePhrase() {
  const phrase = document.getElementById("expensePhrase").value;
  const parsed = parseExpensePhrase(phrase);
  if (parsed.amount)
    document.getElementById("expenseAmount").value = parsed.amount;
  if (parsed.name) document.getElementById("expenseName").value = parsed.name;
  document.getElementById("expenseCategory").value = parsed.category;
}

function startVoiceExpense() {
  if (voiceListening) {
    stopVoiceExpense();
    return;
  }
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  const status = document.getElementById("voiceStatus");
  const button = document.getElementById("voiceExpenseBtn");
  if (!SpeechRecognition) {
    status.textContent = "Voice not supported";
    alert(
      "Voice input is not supported in this browser. You can still type the expense."
    );
    return;
  }
  voiceRecognition = new SpeechRecognition();
  voiceRecognition.lang = "en-IN";
  voiceRecognition.interimResults = false;
  voiceRecognition.maxAlternatives = 1;
  voiceListening = true;
  status.textContent = "Listening...";
  button.textContent = "Stop listening";
  button.classList.add("listening");
  button.setAttribute("aria-pressed", "true");
  voiceRecognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById("expensePhrase").value = transcript;
    previewExpensePhrase();
    status.textContent = "Captured";
  };
  voiceRecognition.onerror = () => {
    status.textContent = "Voice stopped";
  };
  voiceRecognition.onend = () => {
    voiceListening = false;
    voiceRecognition = null;
    button.textContent = "Start voice";
    button.classList.remove("listening");
    button.setAttribute("aria-pressed", "false");
    if (status.textContent === "Listening...")
      status.textContent = "Voice ready";
  };
  voiceRecognition.start();
}

function stopVoiceExpense() {
  if (!voiceRecognition) return;
  document.getElementById("voiceStatus").textContent = "Stopping...";
  voiceRecognition.stop();
}

function parseExpensePhrase(phrase) {
  const spoken = phrase
    .toLowerCase()
    .replace(/₹/g, " rs ")
    .replace(/\s+/g, " ")
    .trim();
  const cleaned = spoken
    .replace(/\brs\.?\b|\brupees?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const amount = extractExpenseAmount(spoken);
  let name = cleaned
    .replace(/\b(spent|paid|pay|bought|buy|for|on|at|to|expense|of)\b/g, " ")
    .replace(/\d+(?:\.\d{1,2})?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!name) name = "Daily expense";
  name = titleCase(name.slice(0, 40));
  return { amount, name, category: inferExpenseCategory(cleaned) };
}

function extractExpenseAmount(text) {
  const number = "(\\d+(?:\\.\\d{1,2})?)";
  const priorityPatterns = [
    new RegExp(
      `\\b(?:for|cost|costs|costed|price|priced|worth)\\s+(?:rs\\.?\\s*|rupees?\\s*)?${number}\\b`,
      "g"
    ),
    new RegExp(
      `\\b(?:paid|spent|pay|bought|buy)\\s+(?:rs\\.?\\s*|rupees?\\s*)?${number}\\b`,
      "g"
    ),
    new RegExp(`\\b(?:rs\\.?|rupees?)\\s*${number}\\b`, "g"),
    new RegExp(`\\b${number}\\s*(?:rs\\.?|rupees?)\\b`, "g"),
  ];
  for (const pattern of priorityPatterns) {
    const matches = [...text.matchAll(pattern)];
    if (matches.length) return +matches[matches.length - 1][1];
  }
  const numbers = [...text.matchAll(/\b\d+(?:\.\d{1,2})?\b/g)].map(
    (match) => +match[0]
  );
  return numbers.length ? numbers[numbers.length - 1] : 0;
}

function inferExpenseCategory(text) {
  const rules = [
    ["Food", /grocery|groceries|vegetable|fruit|milk|bread|rice|food/],
    [
      "Dining out",
      /coffee|tea|lunch|dinner|restaurant|cafe|swiggy|zomato|pizza|burger|snack/,
    ],
    [
      "Transport",
      /uber|ola|auto|taxi|cab|fuel|petrol|diesel|metro|bus|train|parking/,
    ],
    [
      "Shopping",
      /amazon|flipkart|clothes|shirt|shoe|bag|shopping|electronics|phone/,
    ],
    ["Subscriptions", /netflix|spotify|prime|subscription|saas|app/],
    ["Gym", /gym membership|fitness|protein|supplement/],
    ["Travel", /hotel|flight|trip|travel|airbnb/],
    ["EMI", /emi|loan|credit card|card payment/],
  ];
  return (
    rules.find(([, pattern]) => pattern.test(text))?.[0] || "Miscellaneous"
  );
}

function dailyExpenseInsights(entries) {
  const total = sum(entries.map((entry) => entry.amount));
  const topCategory = Object.entries(groupSum(entries, "category")).sort(
    (a, b) => b[1] - a[1]
  )[0];
  const average = entries.length ? total / entries.length : 0;
  return [
    [
      "Logged this month",
      `${fmt.format(total)} across ${
        entries.length
      } entries. These are now included in your expenses and cash flow.`,
    ],
    [
      "Biggest daily category",
      topCategory
        ? `${topCategory[0]} is leading at ${fmt.format(topCategory[1])}.`
        : "No category pattern yet.",
    ],
    [
      "Average swipe",
      entries.length
        ? `${fmt.format(
            average
          )} per logged expense. Use this as your friction point.`
        : "Start logging to see your spending pulse.",
    ],
  ];
}

function renderGoals() {
  const goals = state.goals || [];
  const monthlyNeed = totalGoalMonthlyNeed();
  const m = metrics();
  document.getElementById("goalMonthlyNeed").textContent = `${fmt.format(
    monthlyNeed
  )}/mo`;
  document.getElementById("goalCount").textContent = `${goals.length} goal${
    goals.length === 1 ? "" : "s"
  }`;
  document.getElementById("goalInsights").innerHTML = goalInsights(
    monthlyNeed,
    m.cashFlow
  )
    .map(insightCard)
    .join("");
  document.getElementById("goalList").innerHTML =
    goals
      .slice()
      .sort(
        (a, b) =>
          priorityRank(a.priority) - priorityRank(b.priority) ||
          new Date(a.date) - new Date(b.date)
      )
      .map(goalCard)
      .join("") ||
    `<article class="panel"><h3>No goals yet</h3><p class="muted">Add one goal to give your money a mission.</p></article>`;
  document.querySelectorAll("[data-delete-goal]").forEach((button) => {
    button.onclick = () => {
      state.goals = state.goals.filter(
        (goal) => goal.id !== button.dataset.deleteGoal
      );
      if (editingGoalId === button.dataset.deleteGoal) resetGoalForm();
      renderAll();
    };
  });
  document.querySelectorAll("[data-edit-goal]").forEach((button) => {
    button.onclick = () => editGoal(button.dataset.editGoal);
  });
  document.querySelectorAll("[data-goal-saved]").forEach((input) => {
    input.onchange = () => {
      const goal = state.goals.find(
        (item) => item.id === input.dataset.goalSaved
      );
      if (goal) goal.saved = +input.value || 0;
      renderAll();
    };
  });
}

function addGoal(event) {
  event.preventDefault();
  const name = document.getElementById("goalName").value.trim();
  const target = +document.getElementById("goalTarget").value || 0;
  if (!name || !target) {
    alert("Add a goal name and target amount.");
    return;
  }
  const payload = {
    name,
    type: document.getElementById("goalType").value,
    target,
    saved: +document.getElementById("goalSaved").value || 0,
    date: document.getElementById("goalDate").value || nextYearDate(12),
    priority: document.getElementById("goalPriority").value,
    updatedAt: new Date().toISOString(),
  };
  if (editingGoalId) {
    const goal = state.goals.find((item) => item.id === editingGoalId);
    if (goal) Object.assign(goal, payload);
  } else {
    state.goals.unshift({
      id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
      ...payload,
      createdAt: new Date().toISOString(),
    });
  }
  resetGoalForm();
  renderAll();
}

function editGoal(id) {
  const goal = state.goals.find((item) => item.id === id);
  if (!goal) return;
  editingGoalId = id;
  document.getElementById("goalName").value = goal.name;
  document.getElementById("goalType").value = goal.type;
  document.getElementById("goalTarget").value = goal.target;
  document.getElementById("goalSaved").value = goal.saved;
  document.getElementById("goalDate").value = goal.date;
  document.getElementById("goalPriority").value = goal.priority;
  document.getElementById("goalSubmitBtn").textContent = "Update goal";
  document.getElementById("cancelGoalEdit").classList.remove("hidden");
  showSection("goals");
}

function resetGoalForm() {
  editingGoalId = null;
  document.getElementById("goalForm").reset();
  setGoalDefaultDate();
  document.getElementById("goalSubmitBtn").textContent = "Add goal";
  document.getElementById("cancelGoalEdit").classList.add("hidden");
}

function goalCard(goal) {
  const progress = clamp(
    ((+goal.saved || 0) / Math.max(+goal.target || 1, 1)) * 100,
    0,
    100
  );
  const need = goalMonthlyNeed(goal);
  const months = monthsUntil(goal.date);
  return `
    <article class="goal-card">
      <div class="goal-top">
        <div>
          <span>${goal.type} • ${goal.priority}</span>
          <h3>${escapeHtml(goal.name)}</h3>
        </div>
        <div class="row-actions">
          <button class="small" data-edit-goal="${goal.id}">Edit</button>
          <button class="delete" data-delete-goal="${goal.id}">×</button>
        </div>
      </div>
      <div class="progress"><i style="--value:${progress}%"></i></div>
      <div class="goal-stats">
        <span>${Math.round(progress)}% funded</span>
        <span>${fmt.format(goal.saved)} / ${fmt.format(goal.target)}</span>
        <span>${fmt.format(need)}/mo for ${months} mo</span>
      </div>
      <label>Update saved amount<input type="number" min="0" value="${
        goal.saved
      }" data-goal-saved="${goal.id}" /></label>
    </article>
  `;
}

function goalInsights(monthlyNeed, cashFlow) {
  const funded = sum((state.goals || []).map((goal) => +goal.saved || 0));
  const target = sum((state.goals || []).map((goal) => +goal.target || 0));
  const fit = cashFlow - monthlyNeed;
  return [
    [
      "Goal runway",
      target
        ? `${fmt.format(funded)} saved toward ${fmt.format(
            target
          )} total targets.`
        : "No goal targets yet.",
    ],
    [
      "Monthly requirement",
      `${fmt.format(
        monthlyNeed
      )} should be reserved monthly to hit the current deadlines.`,
    ],
    [
      "Cash-flow fit",
      fit >= 0
        ? `Your goals fit with about ${fmt.format(fit)} breathing room.`
        : `You are short by ${fmt.format(
            Math.abs(fit)
          )}. Extend dates or lower one target.`,
    ],
  ];
}

function renderBehavior() {
  const m = metrics();
  const wants = sum(
    categoryTotalsWithDaily()
      .filter((x) => /shopping|dining|travel|misc/i.test(x.name))
      .map((x) => +x.amount || 0)
  );
  const essentials = sum(
    categoryTotalsWithDaily()
      .filter((x) => /rent|food|transport|emi|gym/i.test(x.name))
      .map((x) => +x.amount || 0)
  );
  const archetype =
    m.debtRatio > 0.25
      ? "Lifestyle Inflator"
      : wants > m.income * 0.18
      ? "Impulsive Spender"
      : m.monthsCovered > 6 && m.savingsRate > 35
      ? "Accumulator"
      : m.monthsCovered < 2
      ? "Worrier"
      : m.investConsistency > 0.12
      ? "Security Seeker"
      : essentials > m.income * 0.65
      ? "Avoider"
      : "Freedom Spender";
  const cards = [
    ["Archetype", archetype, archetypeCopy(archetype)],
    [
      "Money leaks",
      "Convenience, upgrades, and untracked wants",
      `Your likely leak zone is ${fmt.format(
        wants
      )} in flexible categories. Put a guilt-free cap on it, then stop negotiating with every purchase.`,
    ],
    [
      "Emotional triggers",
      "Stress, reward-seeking, and comparison",
      "When spending follows emotion, add a 24-hour pause for non-essential buys above 2% of income.",
    ],
    [
      "Limiting belief",
      "I need intensity to be disciplined",
      "You need defaults, not drama. Wealth is built by boring systems that protect you on low-willpower days.",
    ],
    [
      "Identity shift",
      "From expense manager to capital allocator",
      "Every rupee needs a job: protect peace, buy freedom, or create future optionality.",
    ],
    [
      "Coach verdict",
      m.score > 75 ? "Strong system" : "Potential is being taxed",
      m.score > 75
        ? "Now optimize returns and tax efficiency."
        : "Your next 30 days should focus on margin, automation, and one debt milestone.",
    ],
  ];
  document.getElementById("behaviorCards").innerHTML = cards
    .map(([a, b, c]) => insightCard([a, `<strong>${b}</strong><br>${c}`]))
    .join("");
}

function archetypeCopy(type) {
  const map = {
    "Lifestyle Inflator":
      "Income rises, standards rise faster. Your enemy is invisible upgrades disguised as normal life.",
    "Impulsive Spender":
      "You buy relief and novelty. Build speed bumps so your future self gets a vote.",
    Accumulator:
      "You are excellent at storing money. Make sure safety does not become a beautiful cage.",
    Worrier:
      "Money feels like threat management. Your first win is runway, not perfect returns.",
    "Security Seeker":
      "You value stability and progress. Keep growing investments without starving joy.",
    Avoider:
      "Complexity makes you delay decisions. Reduce the system to three automatic moves.",
    "Freedom Spender":
      "You value autonomy. Give yourself a clean allowance so freedom does not become drift.",
  };
  return map[type];
}

function renderBudget() {
  const m = metrics();
  const rec = [
    ["Essentials", 0.5, essentialsTotal()],
    ["Future Wealth", 0.2, m.monthlyInvest],
    ["Freedom Spending", 0.15, flexibleTotal()],
    ["Investments", 0.1, m.monthlyInvest],
    ["Emergency Fund", 0.05, Math.max(0, m.cashFlow)],
    ["Fun allowance", 0.1, funTotal()],
  ];
  document.getElementById("allocationList").innerHTML = rec
    .map(([name, pctGoal, actual]) => {
      const ideal = m.income * pctGoal;
      const diff = actual - ideal;
      return `<div class="allocation-row"><div class="allocation-top"><strong>${name}</strong><span>${fmt.format(
        actual
      )} / ${fmt.format(
        ideal
      )}</span></div><div class="progress"><i style="--value:${clamp(
        (actual / Math.max(ideal, 1)) * 100,
        0,
        100
      )}%"></i></div><p>${
        diff > 0 ? "Over target by " : "Under target by "
      }${fmt.format(Math.abs(diff))}</p></div>`;
    })
    .join("");
  document.getElementById("automationTips").innerHTML = [
    [
      "Pay yourself first",
      `Auto-transfer ${fmt.format(
        Math.max(m.income * 0.2, m.monthlyInvest)
      )} within 24 hours of salary.`,
    ],
    [
      "Guilt-free boundary",
      `Cap flexible spending at ${fmt.format(
        m.income * 0.15
      )} and spend inside it without shame.`,
    ],
    [
      "Emergency autopilot",
      `Send ${fmt.format(
        Math.max(3000, m.income * 0.05)
      )} monthly until six months of expenses are covered.`,
    ],
  ]
    .map(insightCard)
    .join("");
}

function renderDebt() {
  const method = document.getElementById("debtMethod").value;
  const plan = payoffPlan(method);
  document.getElementById("debtPlaybook").innerHTML =
    plan.order
      .map(
        (d, i) =>
          `<div class="timeline-item" data-rank="${i + 1}"><strong>${
            d.name
          }</strong><p>${d.type}, ${d.interest}% APR, ${fmt.format(
            d.amount
          )} remaining. ${
            i === 0
              ? "Focus target: send every extra rupee here."
              : "Maintain EMI until it becomes the target."
          }</p></div>`
      )
      .join("") ||
    insightCard([
      "Debt-free",
      "No debts entered. Keep it that way with a sinking fund for large purchases.",
    ]);
  document.getElementById("debtStats").innerHTML = `<span>Debt-free date: ${
    plan.date
  }</span><span>Total interest: ${fmt.format(
    plan.interest
  )}</span><span>Months: ${plan.months}</span>`;
  drawChart("debtChart", "line", plan.labels, plan.balances, ["#ff6b6b"]);
}

function payoffPlan(method) {
  let debts = structuredClone(state.debts).filter((d) => d.amount > 0);
  if (method === "snowball") debts.sort((a, b) => a.amount - b.amount);
  if (method === "avalanche") debts.sort((a, b) => b.interest - a.interest);
  if (method === "hybrid")
    debts.sort(
      (a, b) =>
        b.interest / Math.max(b.amount, 1) - a.interest / Math.max(a.amount, 1)
    );
  const monthly = Math.max(sum(debts.map((d) => +d.emi || 0)), 1);
  let balance = sum(debts.map((d) => +d.amount || 0));
  let interest = 0;
  const labels = ["Now"];
  const balances = [balance];
  let month = 0;
  while (balance > 0 && month < 360) {
    const avgApr = debts.length
      ? sum(debts.map((d) => d.interest * d.amount)) / Math.max(balance, 1)
      : 0;
    const monthlyInterest = balance * (avgApr / 100 / 12);
    interest += monthlyInterest;
    balance = Math.max(0, balance + monthlyInterest - monthly);
    month++;
    if (month % 3 === 0 || balance === 0) {
      labels.push(`M${month}`);
      balances.push(Math.round(balance));
    }
  }
  const date = new Date();
  date.setMonth(date.getMonth() + month);
  return {
    order: debts,
    labels,
    balances,
    interest,
    months: month,
    date: date.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
  };
}

function renderFreedom() {
  const m = metrics();
  const riskMonths =
    ({ low: 9, medium: 6, high: 4 }[state.profile.jobStability] || 6) +
    (+state.profile.dependents || 0);
  const lean = m.expenses * 3;
  const ideal = m.expenses * riskMonths;
  const freedom = Math.max(m.expenses * 12 * 25, 0);
  const monthlyTarget = Math.max(3000, (ideal - state.savings.emergency) / 18);
  document.getElementById("freedomCards").innerHTML = [
    [
      "Lean emergency fund",
      fmt.format(lean),
      "Three months of essential runway.",
    ],
    [
      "Ideal emergency fund",
      fmt.format(ideal),
      `${riskMonths} months based on job stability and dependents.`,
    ],
    [
      "Months covered",
      `${m.monthsCovered.toFixed(1)} months`,
      "This is your emotional oxygen during chaos.",
    ],
    [
      "Monthly build target",
      fmt.format(Math.max(0, monthlyTarget)),
      "Conservative 18-month build plan.",
    ],
    [
      "Freedom number",
      fmt.format(freedom),
      "25x annual expenses using a classic 4% withdrawal rule.",
    ],
    [
      "Time to target",
      `${Math.ceil(
        Math.max(0, ideal - state.savings.emergency) /
          Math.max(monthlyTarget, 1)
      )} months`,
      "Automate this before discretionary spending.",
    ],
  ]
    .map(([a, b, c]) => insightCard([a, `<strong>${b}</strong><br>${c}`]))
    .join("");
}

function renderInvest() {
  const m = metrics();
  const age = +state.profile.age || 28;
  const risk = state.profile.risk;
  const equity =
    risk === "aggressive"
      ? Math.min(90, 110 - age)
      : risk === "conservative"
      ? Math.max(35, 80 - age)
      : Math.max(50, 100 - age);
  const plans = [
    ["Conservative", 45, 55, 0.075],
    ["Moderate", equity, 100 - equity, 0.095],
    [
      "Aggressive",
      Math.min(90, equity + 15),
      100 - Math.min(90, equity + 15),
      0.115,
    ],
  ];
  document.getElementById("portfolioPlans").innerHTML = plans
    .map(
      ([name, eq, debt, rate]) =>
        `<div class="allocation-row"><div class="allocation-top"><strong>${name}</strong><span>${eq}% equity / ${debt}% debt</span></div><div class="progress"><i style="--value:${eq}%"></i></div><p>SIP placeholders: broad-market index fund, debt fund or FD ladder, gold only if it fits your risk plan. Expected long-term return: ${Math.round(
          rate * 100
        )}%.</p></div>`
    )
    .join("");
  const labels = [];
  const values = [];
  for (let y = 0; y <= (+state.profile.horizon || 25); y += 5) {
    labels.push(`${y}y`);
    values.push(
      Math.round(futureValue(m.investmentValue, m.monthlyInvest, 0.095, y))
    );
  }
  drawChart("investmentChart", "line", labels, values, ["#58d68d"]);
}

function renderReview() {
  const monthKey = new Date().toISOString().slice(0, 7);
  const review = state.reviews[monthKey] || { checks: {}, answers: {} };
  const checks = [
    "Reconciled income and expenses",
    "Found one spending leak",
    "Celebrated one financial win",
    "Updated debt and investment numbers",
    "Set next month's automatic transfers",
  ];
  const questions = reviewQuestions();
  document.getElementById("reviewChecklist").innerHTML = checks
    .map(
      (c, i) =>
        `<label class="check-row"><input type="checkbox" data-check="${i}" ${
          review.checks[i] ? "checked" : ""
        }>${c}</label>`
    )
    .join("");
  document.getElementById("reviewQuestions").innerHTML = questions
    .map(
      (q, i) =>
        `<label>${q}<textarea data-answer="${i}">${escapeHtml(
          review.answers[i] || ""
        )}</textarea></label>`
    )
    .join("");
  document
    .querySelectorAll("[data-check]")
    .forEach((el) => (el.onchange = () => saveReviewDraft(monthKey)));
  document
    .querySelectorAll("[data-answer]")
    .forEach((el) => (el.oninput = () => saveReviewDraft(monthKey)));
  renderReviewReports();
}

function saveReviewDraft(monthKey) {
  const checks = {};
  const answers = {};
  document
    .querySelectorAll("[data-check]")
    .forEach((el) => (checks[el.dataset.check] = el.checked));
  document
    .querySelectorAll("[data-answer]")
    .forEach((el) => (answers[el.dataset.answer] = el.value));
  state.reviews[monthKey] = {
    checks,
    answers,
    savedAt: new Date().toISOString(),
  };
  saveState();
}

function renderReviewReports() {
  const reports = Object.entries(state.reviews || {})
    .filter(([, review]) => review.savedAt)
    .sort((a, b) => b[0].localeCompare(a[0]));
  document.getElementById("reviewReports").innerHTML =
    reports
      .map(([monthKey, review]) => {
        const answered = Object.values(review.answers || {}).filter(
          Boolean
        ).length;
        const checked = Object.values(review.checks || {}).filter(
          Boolean
        ).length;
        return `
        <details class="report-card">
          <summary>
            <span>
              <strong>${formatMonthKey(monthKey)}</strong>
              <small>${checked} checklist items • ${answered} reflections • Saved ${formatSavedAt(
          review.savedAt
        )}</small>
            </span>
          </summary>
          <div class="report-body">
            ${reviewReportHtml(monthKey, review)}
            <button class="ghost" data-copy-review="${monthKey}">Copy report</button>
          </div>
        </details>
      `;
      })
      .join("") ||
    `<div class="insight-card"><strong>No saved reports yet</strong><p>Save this month’s review and it will appear here as a copyable report.</p></div>`;
  document.querySelectorAll("[data-copy-review]").forEach((button) => {
    button.onclick = () => copyReviewReport(button.dataset.copyReview);
  });
}

function reviewReportHtml(monthKey, review) {
  const checks = reviewChecklist();
  const questions = reviewQuestions();
  const completed = checks
    .filter((_, i) => review.checks?.[i])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
  const answers = questions
    .map(
      (question, i) =>
        `<div class="report-answer"><strong>${escapeHtml(
          question
        )}</strong><p>${escapeHtml(
          review.answers?.[i] || "No answer recorded."
        )}</p></div>`
    )
    .join("");
  return `
    <div class="report-section">
      <h4>${formatMonthKey(monthKey)} Review</h4>
      <p class="muted">Saved on ${formatSavedAt(review.savedAt)}.</p>
    </div>
    <div class="report-section">
      <h4>Completed Checklist</h4>
      <ul>${completed || "<li>No checklist items completed.</li>"}</ul>
    </div>
    <div class="report-section">
      <h4>Reflections</h4>
      ${answers}
    </div>
  `;
}

function copyReviewReport(monthKey) {
  const review = state.reviews?.[monthKey];
  if (!review) return;
  const text = reviewReportText(monthKey, review);
  navigator.clipboard
    ?.writeText(text)
    .then(() => {
      alert("Review report copied.");
    })
    .catch(() => {
      prompt("Copy review report:", text);
    });
}

function reviewReportText(monthKey, review) {
  const checks = reviewChecklist();
  const questions = reviewQuestions();
  const completed = checks
    .map((item, i) => `${review.checks?.[i] ? "[x]" : "[ ]"} ${item}`)
    .join("\n");
  const answers = questions
    .map(
      (question, i) =>
        `${question}\n${review.answers?.[i] || "No answer recorded."}`
    )
    .join("\n\n");
  return `MoneyOS Monthly Review - ${formatMonthKey(monthKey)}
Saved: ${formatSavedAt(review.savedAt)}

Completed Checklist
${completed}

Reflections
${answers}`;
}

function reviewChecklist() {
  return [
    "Reconciled income and expenses",
    "Found one spending leak",
    "Celebrated one financial win",
    "Updated debt and investment numbers",
    "Set next month's automatic transfers",
  ];
}

function reviewQuestions() {
  return [
    "What caused unnecessary spending this month?",
    "Did your spending align with your priorities?",
    "What was your biggest financial win?",
    "What mistake is giving you useful data?",
    "What is the one money move for next month?",
  ];
}

function formatMonthKey(monthKey) {
  return new Date(`${monthKey}-01T00:00:00`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

function formatSavedAt(value) {
  return value
    ? new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "not saved";
}

function renderAnalytics() {
  const m = metrics();
  const categoryTotals = categoryTotalsWithDaily();
  drawChart(
    "expenseChart",
    "doughnut",
    categoryTotals.map((x) => x.name),
    categoryTotals.map((x) => x.amount),
    ["#f1c65b", "#ff6b6b", "#7ab7ff", "#58d68d", "#bca7ff", "#ffb86b"]
  );
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Now"];
  drawChart(
    "wealthChart",
    "line",
    months,
    months.map((_, i) => Math.round(m.netWorth * (0.72 + i * 0.056))),
    ["#f1c65b"]
  );
  renderSpendingHeatmap();
  document.getElementById("leakCards").innerHTML =
    categoryTotals
      .filter(
        (x) =>
          /shopping|dining|subscription|travel|misc/i.test(x.name) &&
          x.amount > 0
      )
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4)
      .map((x) =>
        insightCard([
          x.name,
          `${fmt.format(
            x.amount
          )} this month. Ask: does this buy energy, status, or avoidance? Keep only the honest answer.`,
        ])
      )
      .join("") ||
    insightCard([
      "No obvious leaks",
      "Your flexible categories are clean. Watch for cash leakage and unlogged spends.",
    ]);
}

function renderSpendingHeatmap() {
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - index));
    return date;
  });
  const dailyTotals = (state.dailyExpenses || []).reduce((acc, entry) => {
    const key = entry.date;
    acc[key] = (acc[key] || 0) + (+entry.amount || 0);
    return acc;
  }, {});
  const max = Math.max(...Object.values(dailyTotals), 1);
  document.getElementById("heatmap").innerHTML = days
    .map((date) => {
      const key = date.toISOString().slice(0, 10);
      const total = dailyTotals[key] || 0;
      const heat = Math.round((total / max) * 100);
      const label = total ? fmt.format(total) : "No spend";
      const dayLabel = date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      });
      return `<div class="heat-cell" style="--heat:${heat}%"><strong>${dayLabel}</strong><span>${label}</span></div>`;
    })
    .join("");
}

function bindNavigation() {
  document
    .querySelectorAll("[data-section], [data-section-link]")
    .forEach((btn) => {
      btn.onclick = () =>
        showSection(btn.dataset.section || btn.dataset.sectionLink);
    });
  document.getElementById("menuToggle").onclick = () => toggleSidebar();
  document.getElementById("sidebarBackdrop").onclick = closeSidebar;
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSidebar();
  });
}

function showSection(id) {
  document
    .querySelectorAll(".view")
    .forEach((v) => v.classList.toggle("active", v.id === id));
  document
    .querySelectorAll(".nav-item, .bottom-tab")
    .forEach((v) => v.classList.toggle("active", v.dataset.section === id));
  closeSidebar();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  const isOpen = sidebar.classList.toggle("open");
  document.body.classList.toggle("menu-open", isOpen);
  document
    .getElementById("menuToggle")
    .setAttribute("aria-expanded", String(isOpen));
}

function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.body.classList.remove("menu-open");
  document.getElementById("menuToggle").setAttribute("aria-expanded", "false");
}

function bindControls() {
  document.getElementById("themeToggle").onclick = () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    renderAll();
  };
  document.getElementById("dismissOnboarding").onclick = () => {
    state.onboarded = true;
    renderAll();
  };
  document.getElementById("useDemoBtn").onclick = () => {
    state = structuredClone(demoData);
    state.onboarded = true;
    renderAll();
  };
  document.getElementById("addExpense").onclick = () => {
    state.expenses.push({
      name: "New category",
      amount: 0,
      recurring: true,
      notes: "",
    });
    renderAll();
  };
  document.getElementById("addDebt").onclick = () => {
    state.debts.push({
      name: "New debt",
      amount: 0,
      interest: 10,
      emi: 0,
      months: 0,
      type: "loan",
    });
    renderAll();
  };
  document.getElementById("addInvestment").onclick = () => {
    state.investments.push({ type: "Other", amount: 0, current: 0 });
    renderAll();
  };
  document.getElementById("debtMethod").onchange = renderDebt;
  document.getElementById("exportBtn").onclick = exportData;
  document.getElementById("importFile").onchange = importData;
  document.getElementById("resetBtn").onclick = () => {
    if (confirm("Reset all MoneyOS data?")) {
      localStorage.removeItem(STORAGE_KEY);
      state = structuredClone(demoData);
      renderAll();
    }
  };
  document.getElementById("saveReview").onclick = () => {
    saveReviewDraft(new Date().toISOString().slice(0, 7));
    alert("Monthly review saved locally.");
  };
  document.getElementById("dailyExpenseForm").onsubmit = addDailyExpense;
  document.getElementById("expensePhrase").oninput = previewExpensePhrase;
  document.getElementById("voiceExpenseBtn").onclick = startVoiceExpense;
  document.getElementById("cancelDailyEdit").onclick = () => {
    resetDailyForm();
    renderDailyExpenses();
  };
  document.getElementById("goalForm").onsubmit = addGoal;
  document.getElementById("cancelGoalEdit").onclick = () => {
    resetGoalForm();
    renderGoals();
  };
  setGoalDefaultDate();
  document.getElementById("clearDailyExpenses").onclick = () => {
    if (confirm("Clear all daily expense entries?")) {
      state.dailyExpenses = [];
      renderAll();
    }
  };
}

function drawChart(id, type, labels, data, colors) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  if (charts[id]) charts[id].destroy();
  const chartHeight = Number(canvas.getAttribute("height")) || 250;
  canvas.style.height = `${chartHeight}px`;
  canvas.style.maxHeight = `${chartHeight}px`;
  const dataset = {
    label: id.replace("Chart", ""),
    data,
    borderColor: colors[0],
    backgroundColor: type === "line" ? "rgba(241,198,91,.15)" : colors,
    fill: type === "line",
    tension: 0.38,
    borderWidth: 2,
  };
  charts[id] = new Chart(canvas, {
    type,
    data: { labels, datasets: [dataset] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: type === "doughnut",
          labels: { color: getCss("--muted") },
        },
      },
      scales:
        type === "doughnut"
          ? {}
          : {
              x: {
                ticks: { color: getCss("--muted") },
                grid: { color: "rgba(255,255,255,.08)" },
              },
              y: {
                ticks: { color: getCss("--muted") },
                grid: { color: "rgba(255,255,255,.08)" },
              },
            },
    },
  });
}

function ensureOfflineChartFallback() {
  if (window.Chart) return;
  window.Chart = class MiniChart {
    constructor(canvas, config) {
      this.canvas = canvas;
      this.config = config;
      this.ctx = canvas.getContext("2d");
      this.draw();
    }
    destroy() {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    draw() {
      const rect = this.canvas.getBoundingClientRect();
      this.canvas.width = rect.width * devicePixelRatio;
      this.canvas.height = (rect.height || 250) * devicePixelRatio;
      const ctx = this.ctx;
      const { type, data } = this.config;
      const values = data.datasets[0].data.map(Number);
      const labels = data.labels;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.font = `${12 * devicePixelRatio}px system-ui`;
      ctx.fillStyle = getCss("--muted");
      if (type === "doughnut") return this.doughnut(ctx, values, labels, w, h);
      const max = Math.max(...values, 1);
      const pad = 36 * devicePixelRatio;
      ctx.strokeStyle = "rgba(255,255,255,.12)";
      ctx.beginPath();
      ctx.moveTo(pad, h - pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.stroke();
      if (type === "bar") {
        const bw = ((w - pad * 2) / values.length) * 0.58;
        values.forEach((v, i) => {
          const x = pad + i * ((w - pad * 2) / values.length) + bw * 0.35;
          const y = h - pad - (Math.max(v, 0) / max) * (h - pad * 2);
          ctx.fillStyle = Array.isArray(data.datasets[0].backgroundColor)
            ? data.datasets[0].backgroundColor[
                i % data.datasets[0].backgroundColor.length
              ]
            : "#f1c65b";
          ctx.fillRect(x, y, bw, h - pad - y);
          ctx.fillStyle = getCss("--muted");
          ctx.fillText(labels[i], x, h - 10 * devicePixelRatio);
        });
      } else {
        ctx.strokeStyle = data.datasets[0].borderColor || "#f1c65b";
        ctx.lineWidth = 3 * devicePixelRatio;
        ctx.beginPath();
        values.forEach((v, i) => {
          const x = pad + (i / Math.max(values.length - 1, 1)) * (w - pad * 2);
          const y = h - pad - (v / max) * (h - pad * 2);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.stroke();
      }
    }
    doughnut(ctx, values, labels, w, h) {
      const total = sum(values) || 1;
      const colors = this.config.data.datasets[0].backgroundColor;
      let start = -Math.PI / 2;
      values.forEach((v, i) => {
        const end = start + (v / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(w / 2, h / 2);
        ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.34, start, end);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fill();
        start = end;
      });
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  };
}

function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `moneyos-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      state = mergeDeep(structuredClone(demoData), JSON.parse(reader.result));
      renderAll();
    } catch {
      alert("That backup file could not be imported.");
    }
  };
  reader.readAsText(file);
}

function updateStreak() {
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  if (state.streak.lastVisit === today) return;
  state.streak.count =
    state.streak.lastVisit === yesterday ? state.streak.count + 1 : 1;
  state.streak.lastVisit = today;
}

function removeAt(collection, index) {
  state[collection].splice(index, 1);
  renderAll();
}

function setCategory(name, amount, recurring, notes) {
  let item = state.expenses.find(
    (expense) => expense.name.toLowerCase() === name.toLowerCase()
  );
  if (!item) {
    item = { name, amount: 0, recurring, notes: "" };
    state.expenses.push(item);
  }
  item.amount = amount;
  item.recurring = recurring;
  item.notes = notes;
}

function categoryAmount(name) {
  return +(
    state.expenses.find(
      (expense) => expense.name.toLowerCase() === name.toLowerCase()
    )?.amount || 0
  );
}

function ensureDebt() {
  if (!state.debts.length) {
    state.debts.push({
      name: "Main debt",
      amount: 0,
      interest: 12,
      emi: 0,
      months: 0,
      type: "loan",
    });
  }
  return state.debts[0];
}

function ensureInvestment(type) {
  let item = state.investments.find(
    (investment) => investment.type.toLowerCase() === type.toLowerCase()
  );
  if (!item) {
    item = { type, amount: 0, current: 0 };
    state.investments.push(item);
  }
  return item;
}

function getPath(obj, path) {
  return path.split(".").reduce((acc, key) => acc?.[key], obj);
}

function setPath(obj, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  const target = keys.reduce((acc, key) => acc[key], obj);
  target[last] = value;
}

function insightCard([title, body]) {
  return `<div class="insight-card"><strong>${title}</strong><p>${body}</p></div>`;
}

function animateNumber(id, end) {
  const el = document.getElementById(id);
  const start = +el.textContent || 0;
  const t0 = performance.now();
  function tick(now) {
    const p = clamp((now - t0) / 650, 0, 1);
    el.textContent = Math.round(start + (end - start) * p);
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function futureValue(principal, monthly, annualRate, years) {
  const r = annualRate / 12;
  const n = years * 12;
  return (
    principal * (1 + annualRate) ** years + monthly * (((1 + r) ** n - 1) / r)
  );
}

function essentialsTotal() {
  return sum(
    state.expenses
      .filter((x) => /rent|food|transport|gym/i.test(x.name))
      .map((x) => +x.amount || 0)
  );
}

function flexibleTotal() {
  return sum(
    categoryTotalsWithDaily()
      .filter((x) => /shopping|dining|travel|misc|subscription/i.test(x.name))
      .map((x) => +x.amount || 0)
  );
}

function flexibleBaselineTotal() {
  return sum(
    state.expenses
      .filter((x) => /shopping|dining|travel|misc|subscription/i.test(x.name))
      .map((x) => +x.amount || 0)
  );
}

function funTotal() {
  return sum(
    categoryTotalsWithDaily()
      .filter((x) => /dining|travel|shopping/i.test(x.name))
      .map((x) => +x.amount || 0)
  );
}

function monthlyDailyExpenseTotal() {
  return sum(currentMonthDailyExpenses().map((entry) => +entry.amount || 0));
}

function totalGoalMonthlyNeed() {
  return sum((state.goals || []).map(goalMonthlyNeed));
}

function goalMonthlyNeed(goal) {
  const remaining = Math.max(0, (+goal.target || 0) - (+goal.saved || 0));
  return Math.ceil(remaining / Math.max(monthsUntil(goal.date), 1));
}

function monthsUntil(dateValue) {
  if (!dateValue) return 12;
  const now = new Date();
  const target = new Date(`${dateValue}T00:00:00`);
  const months =
    (target.getFullYear() - now.getFullYear()) * 12 +
    target.getMonth() -
    now.getMonth();
  return Math.max(1, months);
}

function nextYearDate(monthsFromNow) {
  const date = new Date();
  date.setMonth(date.getMonth() + monthsFromNow);
  return date.toISOString().slice(0, 10);
}

function setGoalDefaultDate() {
  const input = document.getElementById("goalDate");
  if (input && !input.value) input.value = nextYearDate(12);
}

function priorityRank(priority) {
  return { High: 1, Medium: 2, Low: 3 }[priority] || 4;
}

function currentMonthDailyExpenses() {
  const month = new Date().toISOString().slice(0, 7);
  return (state.dailyExpenses || []).filter((entry) =>
    (entry.date || "").startsWith(month)
  );
}

function categoryTotalsWithDaily() {
  const totals = new Map();
  state.expenses.forEach((expense) =>
    totals.set(
      expense.name,
      (totals.get(expense.name) || 0) + (+expense.amount || 0)
    )
  );
  currentMonthDailyExpenses().forEach((entry) =>
    totals.set(
      entry.category,
      (totals.get(entry.category) || 0) + (+entry.amount || 0)
    )
  );
  return [...totals.entries()].map(([name, amount]) => ({ name, amount }));
}

function expenseCategories() {
  return [
    ...new Set([
      ...state.expenses.map((expense) => expense.name),
      "Food",
      "Dining out",
      "Transport",
      "Shopping",
      "Subscriptions",
      "Gym",
      "Travel",
      "Miscellaneous",
    ]),
  ];
}

function groupSum(items, key) {
  return items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] || 0) + (+item.amount || 0);
    return acc;
  }, {});
}

function formatEntryDate(entry) {
  const date = new Date(`${entry.date}T${entry.time || "00:00"}`);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function titleCase(text) {
  return text.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function pct(value, max) {
  return clamp((value / Math.max(max, 1)) * 100, 0, 100);
}

function sum(values) {
  return values.reduce((a, b) => a + (+b || 0), 0);
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function getCss(name) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[
        c
      ])
  );
}
