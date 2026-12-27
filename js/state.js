import { HISTORY_PAGE_SIZE, DEFAULT_FX_RATES, INCOME_SOURCES } from './constants.js';
import {
  getLocalMonthISO,
  getLocalTodayISO,
  shiftMonthISO,
  getDaysInMonth,
  formatMonthShort,
  extractTags
} from './utils.js';

/** Глобальний стан додатку */
export const state = {
  activeTab: 'input',
  expenses: [],
  categories: [],
  settings: {
    theme: 'light',
    walletsEnabled: true,
    wallets: ['Картка', 'Готівка'],
    defaultWallet: 'Картка',
    incomeSources: INCOME_SOURCES.slice(),
    defaultIncomeSource: INCOME_SOURCES[0],
    monthlyBudgetCents: 0,
    lastBackupAt: 0,
    budgetConfig: {
      baseTotalCents: 0,
      baseCategories: {},
      monthlyOverrides: {}
    },
    walletInitialBalances: {},
    walletIcons: {},
    categoryGroups: [],
    quickTemplates: [],
    recurringItems: [],
    fxRates: { USD: DEFAULT_FX_RATES.USD, EUR: DEFAULT_FX_RATES.EUR },
    hapticsEnabled: true,
    privacyMask: false,
    securityConfig: { pinHash: '', credentialId: '' }
  },

  // Форма вводу
  txType: 'expense', // 'expense' | 'income' | 'transfer'
  editingId: null,
  editingCreatedAt: null,
  expression: '0',
  inputCurrency: 'UAH', // 'UAH' | 'USD' | 'EUR'
  selectedCategoryId: null,
  selectedSubcategory: '',
  selectedWallet: 'Картка',
  selectedIncomeSource: INCOME_SOURCES[0],
  transferToWallet: 'Готівка',

  // Режим «Спліт чека»
  isSplit: false,
  splitTotalExpr: '0',
  splitParts: [],
  splitTarget: 'total',

  // Історія
  historyMonth: getLocalMonthISO(),
  historyAllMonths: false,
  historyQuery: '',
  historyVisibleLimit: HISTORY_PAGE_SIZE,
  historyFilter: null,

  // Бюджет
  budgetMonth: getLocalMonthISO(),
  budgetEditScope: 'base', // 'base' | 'month'

  // Звіт
  reportMonth: getLocalMonthISO(),
  reportBreakdownMode: 'categories', // 'categories' | 'groups'
  openReportCategories: new Set(),
  openReportGroups: new Set(),
  trendCategoryFilter: '',
  tagReportScope: 'month', // 'month' | 'all'
  csvExportScope: 'month', // 'month' | 'all'
  backupReminderDismissed: false,

  // Модальні вікна / налаштування
  pendingImportPayload: null,
  openSettingsCatId: null,
  openSettingsGroupId: null,
  openSettingsWalletIcon: null,
  openSettingsSubIcon: null,
  editingWalletIndex: null,
  editingIncomeSourceIndex: null,

  // Безпека / PWA
  isUnlocked: false,
  deferredInstallPrompt: null
};

/** Повертає true лише для записів витрат (ігнорує доходи та перекази) */
export function isExpenseRecord(exp) {
  return Boolean(exp && (!exp.type || exp.type === 'expense'));
}

/** Повертає об'єкт категорії за її id */
export function getCategoryById(id, categories = state.categories) {
  return (Array.isArray(categories) ? categories : []).find((c) => c.id === id) || null;
}

/** Перевіряє, чи відповідає запис активному фільтру історії */
export function matchesHistoryFilter(exp, filter) {
  if (!filter) return true;
  if (!exp) return false;

  if (filter.type === 'date') {
    return exp.date === filter.date;
  }

  if (filter.type === 'txType') {
    return (exp.type || 'expense') === filter.txType;
  }

  if (filter.type === 'wallet') {
    const target = filter.wallet || '';
    return (
      (exp.wallet || '') === target ||
      (exp.type === 'transfer' && (exp.toWallet || '') === target)
    );
  }

  if (!isExpenseRecord(exp)) {
    return false;
  }

  const items = Array.isArray(exp.items) ? exp.items : [];
  if (filter.type === 'category') {
    return items.some((it) => (it.categoryName || 'Інше') === filter.categoryName);
  }

  if (filter.type === 'subcategory') {
    return items.some(
      (it) =>
        (it.categoryName || 'Інше') === filter.categoryName &&
        (it.subcategory || '') === (filter.subcategory || '')
    );
  }

  return true;
}

/**
 * Повертає суму в копійках для конкретного запису з урахуванням фільтра.
 * Для спліт-чеків при фільтрації за категорією/підкатегорією враховуються лише відповідні позиції.
 */
export function getMatchingExpenseCents(exp, filter) {
  if (!exp) return 0;
  if (!filter || filter.type === 'wallet' || filter.type === 'date' || filter.type === 'txType') {
    return Number(exp.amountCents) || 0;
  }

  if (!isExpenseRecord(exp)) return 0;

  const items = Array.isArray(exp.items) ? exp.items : [];
  if (filter.type === 'category') {
    return items.reduce(
      (sum, it) => sum + ((it.categoryName || 'Інше') === filter.categoryName ? (it.amountCents || 0) : 0),
      0
    );
  }

  if (filter.type === 'subcategory') {
    return items.reduce(
      (sum, it) =>
        sum +
        ((it.categoryName || 'Інше') === filter.categoryName &&
        (it.subcategory || '') === (filter.subcategory || '')
          ? (it.amountCents || 0)
          : 0),
      0
    );
  }

  return Number(exp.amountCents) || 0;
}

/** Повертає відфільтровані операції для вкладки «Історія» */
export function getFilteredHistoryExpenses(expenses = state.expenses, opts = state) {
  const list = Array.isArray(expenses) ? expenses : [];
  const query = String(opts.historyQuery || '').trim().toLowerCase();
  const filter = opts.historyFilter || null;
  const allMonths = Boolean(opts.historyAllMonths);
  const monthIso = opts.historyMonth || '';

  return list.filter((exp) => {
    if (!allMonths && monthIso && !String(exp.date || '').startsWith(monthIso)) {
      return false;
    }
    if (!matchesHistoryFilter(exp, filter)) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      exp.comment || '',
      exp.wallet || '',
      exp.toWallet || '',
      exp.incomeSource || '',
      ...(exp.items || []).map((it) => `${it.categoryName || ''} ${it.subcategory || ''}`)
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

/**
 * Чесне порівняння витрат поточного/вибраного місяця з попереднім (лише expense!).
 */
export function computeMonthComparison(expenses, reportMonth, todayIso = getLocalTodayISO()) {
  const list = (Array.isArray(expenses) ? expenses : []).filter(isExpenseRecord);
  const currentMonthIso = todayIso.slice(0, 7);
  const todayDay = Math.max(1, Number(todayIso.slice(8, 10)) || 1);

  const monthExpenses = list.filter((e) => String(e.date || '').startsWith(reportMonth));
  const monthTotalCents = monthExpenses.reduce((sum, e) => sum + (e.amountCents || 0), 0);
  const receiptCount = monthExpenses.length;
  const avgReceiptCents = receiptCount > 0 ? Math.round(monthTotalCents / receiptCount) : 0;

  const prevMonthIso = shiftMonthISO(reportMonth, -1);
  const prevAllExpenses = list.filter((e) => String(e.date || '').startsWith(prevMonthIso));

  const isCurrentMonth = reportMonth === currentMonthIso;
  const daysInReportMonth = getDaysInMonth(reportMonth);
  const daysInPrevMonth = getDaysInMonth(prevMonthIso);
  const elapsedDays = isCurrentMonth ? Math.min(todayDay, daysInReportMonth) : daysInReportMonth;
  const dailyAvgCents = monthTotalCents > 0 ? Math.round(monthTotalCents / elapsedDays) : 0;

  if (isCurrentMonth) {
    const prevCutoffDay = Math.min(todayDay, daysInPrevMonth);
    const currentWindowCents = monthExpenses.reduce((sum, e) => {
      const day = Number(String(e.date || '').slice(8, 10));
      return sum + (day <= todayDay ? (e.amountCents || 0) : 0);
    }, 0);
    const prevWindowCents = prevAllExpenses.reduce((sum, e) => {
      const day = Number(String(e.date || '').slice(8, 10));
      return sum + (day <= prevCutoffDay ? (e.amountCents || 0) : 0);
    }, 0);

    return {
      isCurrentMonth: true,
      monthTotalCents,
      receiptCount,
      avgReceiptCents,
      dailyAvgCents,
      elapsedDays,
      compareBaseCents: prevWindowCents,
      compareCurrentCents: currentWindowCents,
      cutoffDay: todayDay,
      prevCutoffDay
    };
  }

  const prevTotalCents = prevAllExpenses.reduce((sum, e) => sum + (e.amountCents || 0), 0);
  return {
    isCurrentMonth: false,
    monthTotalCents,
    receiptCount,
    avgReceiptCents,
    dailyAvgCents,
    elapsedDays,
    compareBaseCents: prevTotalCents,
    compareCurrentCents: monthTotalCents,
    cutoffDay: daysInReportMonth,
    prevCutoffDay: daysInPrevMonth
  };
}

/** Обчислює базові метрики загального місячного бюджету */
export function computeBudgetMetrics(
  monthTotalCents,
  monthlyBudgetCents,
  reportMonth,
  todayIso = getLocalTodayISO()
) {
  const budgetCents = Math.round(Number(monthlyBudgetCents) || 0);
  if (budgetCents <= 0) return null;

  const spentCents = Math.max(0, Math.round(Number(monthTotalCents) || 0));
  const remainingCents = budgetCents - spentCents;
  const usedPct = (spentCents / budgetCents) * 100;
  const isOver = remainingCents < 0;

  const isCurrentMonth = reportMonth === todayIso.slice(0, 7);
  const daysInMonth = getDaysInMonth(reportMonth);
  const todayDay = Math.max(1, Number(todayIso.slice(8, 10)) || 1);
  const daysLeft = isCurrentMonth ? Math.max(1, daysInMonth - todayDay + 1) : 0;
  const safeDailyCents = isCurrentMonth && remainingCents > 0
    ? Math.floor(remainingCents / daysLeft)
    : 0;

  return {
    budgetCents,
    spentCents,
    remainingCents,
    usedPct,
    isOver,
    isCurrentMonth,
    daysLeft,
    safeDailyCents
  };
}

/**
 * Повертає ефективний бюджет для місяця YYYY-MM з урахуванням базового шаблону
 * та перевизначень конкретного місяця.
 */
export function getEffectiveMonthBudget(budgetConfig, monthIso) {
  const cfg = budgetConfig && typeof budgetConfig === 'object' ? budgetConfig : {};
  const baseTotalCents = Math.max(0, Math.round(Number(cfg.baseTotalCents) || 0));
  const baseCategories = cfg.baseCategories && typeof cfg.baseCategories === 'object'
    ? cfg.baseCategories
    : {};
  const override = cfg.monthlyOverrides && cfg.monthlyOverrides[monthIso]
    ? cfg.monthlyOverrides[monthIso]
    : null;
  const hasOverride = Boolean(override);

  const rawTotalCents = hasOverride && override.totalCents !== null && override.totalCents !== undefined && Number.isFinite(Number(override.totalCents))
    ? Math.max(0, Math.round(Number(override.totalCents)))
    : baseTotalCents;

  const categoryLimits = {};
  Object.keys(baseCategories).forEach((catId) => {
    const val = Math.round(Number(baseCategories[catId]) || 0);
    if (val > 0) categoryLimits[catId] = val;
  });

  if (hasOverride && override.categories && typeof override.categories === 'object') {
    Object.keys(override.categories).forEach((catId) => {
      const val = Math.round(Number(override.categories[catId]) || 0);
      if (val > 0) {
        categoryLimits[catId] = val;
      } else {
        delete categoryLimits[catId];
      }
    });
  }

  const allocatedCents = Object.values(categoryLimits).reduce((sum, v) => sum + v, 0);
  const effectiveTotalCents = rawTotalCents > 0 ? rawTotalCents : allocatedCents;
  const unallocatedCents = rawTotalCents > 0 ? rawTotalCents - allocatedCents : 0;

  return {
    hasOverride,
    rawTotalCents,
    effectiveTotalCents,
    allocatedCents,
    unallocatedCents,
    categoryLimits
  };
}

/**
 * Повна зведена аналітика бюджету на місяць: загальний ліміт, темп витрат,
 * розподіл по категоріях та статус регулярних платежів.
 */
export function computeFullBudgetOverview(
  expenses,
  categories,
  budgetConfig,
  recurringItems,
  monthIso,
  todayIso = getLocalTodayISO()
) {
  const monthExpenses = (Array.isArray(expenses) ? expenses : []).filter(
    (e) => isExpenseRecord(e) && String(e.date || '').startsWith(monthIso)
  );
  const totalSpentCents = monthExpenses.reduce((sum, e) => sum + (e.amountCents || 0), 0);

  const cats = Array.isArray(categories) ? categories : [];
  const nameToId = new Map(cats.map((c) => [c.name, c.id]));
  const spentByCatId = new Map();

  monthExpenses.forEach((exp) => {
    (exp.items || []).forEach((it) => {
      const matchedId = cats.some((c) => c.id === it.categoryId)
        ? it.categoryId
        : (nameToId.get(it.categoryName) || it.categoryId || 'cat_other');
      spentByCatId.set(matchedId, (spentByCatId.get(matchedId) || 0) + (it.amountCents || 0));
    });
  });

  const effective = getEffectiveMonthBudget(budgetConfig, monthIso);
  const totalBudgetCents = effective.effectiveTotalCents;
  const remainingCents = totalBudgetCents - totalSpentCents;
  const usedPct = totalBudgetCents > 0 ? (totalSpentCents / totalBudgetCents) * 100 : 0;
  const isOver = totalBudgetCents > 0 && remainingCents < 0;

  const isCurrentMonth = monthIso === todayIso.slice(0, 7);
  const daysInMonth = getDaysInMonth(monthIso);
  const todayDay = Math.max(1, Number(todayIso.slice(8, 10)) || 1);
  const elapsedDays = isCurrentMonth ? Math.min(todayDay, daysInMonth) : daysInMonth;
  const elapsedPct = (elapsedDays / daysInMonth) * 100;
  const daysLeft = isCurrentMonth ? Math.max(1, daysInMonth - todayDay + 1) : 0;
  const safeDailyCents = isCurrentMonth && totalBudgetCents > 0 && remainingCents > 0
    ? Math.floor(remainingCents / daysLeft)
    : 0;

  let paceStatus = 'none';
  if (totalBudgetCents > 0) {
    if (isOver) paceStatus = 'over';
    else if (usedPct <= elapsedPct + 5) paceStatus = 'on_track';
    else paceStatus = 'fast';
  }

  const categoryRows = cats.map((cat) => {
    const limitCents = effective.categoryLimits[cat.id] || 0;
    const spentCents = spentByCatId.get(cat.id) || 0;
    const catRemainingCents = limitCents - spentCents;
    const catUsedPct = limitCents > 0 ? (spentCents / limitCents) * 100 : 0;
    let status = 'none';
    if (limitCents > 0) {
      if (spentCents > limitCents) status = 'over';
      else if (catUsedPct >= 85) status = 'warn';
      else status = 'ok';
    }
    return {
      categoryId: cat.id,
      name: cat.name,
      icon: cat.icon || '',
      limitCents,
      spentCents,
      remainingCents: catRemainingCents,
      usedPct: catUsedPct,
      status
    };
  });

  const activeRecs = (Array.isArray(recurringItems) ? recurringItems : []).filter((r) => r && r.active !== false);
  const paidRecIds = new Set(
    monthExpenses.filter((e) => e.recurringId).map((e) => e.recurringId)
  );
  let unpaidRecurringCents = 0;
  const recurringRows = activeRecs
    .slice()
    .sort((a, b) => (a.dayOfMonth || 1) - (b.dayOfMonth || 1))
    .map((item) => {
      const isPaid = paidRecIds.has(item.id);
      if (!isPaid) unpaidRecurringCents += item.amountCents || 0;
      return Object.assign({}, item, { isPaid });
    });

  return {
    monthIso,
    hasOverride: effective.hasOverride,
    rawTotalCents: effective.rawTotalCents,
    effectiveTotalCents: totalBudgetCents,
    allocatedCents: effective.allocatedCents,
    unallocatedCents: effective.unallocatedCents,
    totalSpentCents,
    remainingCents,
    usedPct,
    isOver,
    isCurrentMonth,
    daysInMonth,
    elapsedDays,
    elapsedPct,
    daysLeft,
    safeDailyCents,
    paceStatus,
    categoryLimits: effective.categoryLimits,
    categoryRows,
    recurringRows,
    unpaidRecurringCents
  };
}

/** Обчислює актуальні залишки на кожному рахунку */
export function computeWalletBalances(expenses, settings) {
  const wallets = Array.isArray(settings && settings.wallets) ? settings.wallets : [];
  const initMap = (settings && settings.walletInitialBalances) || {};
  const balances = {};
  let unassignedBalanceCents = 0;

  wallets.forEach((w) => {
    balances[w] = Math.round(Number(initMap[w]) || 0);
  });

  (Array.isArray(expenses) ? expenses : []).forEach((exp) => {
    if (!exp) return;
    const amount = Math.round(Number(exp.amountCents) || 0);
    const w = exp.wallet || '';
    const type = exp.type || 'expense';

    if (w && !Object.prototype.hasOwnProperty.call(balances, w)) {
      balances[w] = Math.round(Number(initMap[w]) || 0);
    }

    if (type === 'income') {
      if (w) balances[w] += amount;
      else unassignedBalanceCents += amount;
    } else if (type === 'transfer') {
      const toW = exp.toWallet || '';
      if (toW && !Object.prototype.hasOwnProperty.call(balances, toW)) {
        balances[toW] = Math.round(Number(initMap[toW]) || 0);
      }
      if (w) balances[w] -= amount;
      else unassignedBalanceCents -= amount;
      if (toW) balances[toW] += amount;
      else unassignedBalanceCents += amount;
    } else {
      if (w) balances[w] -= amount;
      else unassignedBalanceCents -= amount;
    }
  });

  const totalBalanceCents = Object.values(balances).reduce((sum, v) => sum + v, 0) + unassignedBalanceCents;
  return { balances, totalBalanceCents, unassignedBalanceCents };
}

/** Коригує початкові баланси рахунків так, щоб поточний залишок дорівнював вказаному */
export function computeAdjustedInitialBalances(
  expenses,
  settings,
  { walletTargets = null, totalTargetCents = null } = {}
) {
  const current = computeWalletBalances(expenses, settings);
  const nextInit = Object.assign({}, (settings && settings.walletInitialBalances) || {});

  if (walletTargets && typeof walletTargets === 'object') {
    Object.entries(walletTargets).forEach(([walletName, targetCents]) => {
      const cleanTarget = Math.round(Number(targetCents) || 0);
      const oldInit = Math.round(Number(nextInit[walletName]) || 0);
      const curBal = Math.round(Number(current.balances[walletName]) || 0);
      const updated = oldInit + (cleanTarget - curBal);
      if (updated === 0) delete nextInit[walletName];
      else nextInit[walletName] = updated;
    });
  } else if (totalTargetCents !== null && totalTargetCents !== undefined && Number.isFinite(Number(totalTargetCents))) {
    const wallets = Array.isArray(settings && settings.wallets) && settings.wallets.length > 0
      ? settings.wallets
      : ['Картка'];
    const primaryWallet = wallets.includes(settings && settings.defaultWallet)
      ? settings.defaultWallet
      : wallets[0];
    const cleanTarget = Math.round(Number(totalTargetCents) || 0);
    const oldInit = Math.round(Number(nextInit[primaryWallet]) || 0);
    const updated = oldInit + (cleanTarget - current.totalBalanceCents);
    if (updated === 0) delete nextInit[primaryWallet];
    else nextInit[primaryWallet] = updated;
  }

  return nextInit;
}

/** Обчислює грошовий потік за місяць (доходи, витрати, заощадження) */
export function computeCashflowMetrics(expenses, monthIso) {
  let incomeCents = 0;
  let expenseCents = 0;
  let transferCount = 0;

  (Array.isArray(expenses) ? expenses : []).forEach((exp) => {
    if (!exp || !String(exp.date || '').startsWith(monthIso)) return;
    const amount = Math.round(Number(exp.amountCents) || 0);
    if (exp.type === 'income') incomeCents += amount;
    else if (exp.type === 'transfer') transferCount += 1;
    else expenseCents += amount;
  });

  const netCents = incomeCents - expenseCents;
  const savingsRatePct = incomeCents > 0 ? (netCents / incomeCents) * 100 : null;
  return { incomeCents, expenseCents, netCents, savingsRatePct, transferCount };
}

/** Повертає серію щоденних витрат за місяць YYYY-MM */
export function computeDailySpendingSeries(expenses, monthIso) {
  const daysInMonth = getDaysInMonth(monthIso);
  const buckets = new Array(daysInMonth).fill(0);
  let totalCents = 0;

  (Array.isArray(expenses) ? expenses : []).forEach((exp) => {
    if (!isExpenseRecord(exp) || !String(exp.date || '').startsWith(monthIso)) return;
    const day = Number(String(exp.date).slice(8, 10));
    if (day >= 1 && day <= daysInMonth) {
      const amount = Math.round(Number(exp.amountCents) || 0);
      buckets[day - 1] += amount;
      totalCents += amount;
    }
  });

  let maxCents = 0;
  let peakDay = null;
  const days = buckets.map((cents, idx) => {
    const day = idx + 1;
    if (cents > maxCents) {
      maxCents = cents;
      peakDay = day;
    }
    return {
      day,
      dateIso: `${monthIso}-${String(day).padStart(2, '0')}`,
      cents
    };
  });

  return { days, maxCents, totalCents, peakDay };
}

/** Повертає 6-місячну динаміку витрат (опційно по одній категорії) */
export function computeSixMonthTrend(expenses, endMonthIso, categoryNameFilter = '') {
  const list = (Array.isArray(expenses) ? expenses : []).filter(isExpenseRecord);
  const filterName = String(categoryNameFilter || '').trim();
  const months = [];
  let maxCents = 0;

  for (let delta = -5; delta <= 0; delta++) {
    const mIso = shiftMonthISO(endMonthIso, delta);
    let cents = 0;
    list.forEach((exp) => {
      if (!String(exp.date || '').startsWith(mIso)) return;
      if (!filterName) {
        cents += Math.round(Number(exp.amountCents) || 0);
      } else {
        (exp.items || []).forEach((it) => {
          if ((it.categoryName || 'Інше') === filterName) {
            cents += Math.round(Number(it.amountCents) || 0);
          }
        });
      }
    });
    if (cents > maxCents) maxCents = cents;
    months.push({
      monthIso: mIso,
      labelShort: formatMonthShort(mIso),
      cents
    });
  }

  return { months, maxCents };
}

/** Аналітика витрат за #тегами (за вибраний місяць або за весь час) */
export function computeTagAnalytics(expenses, monthIsoOrNull = null) {
  const map = new Map();
  (Array.isArray(expenses) ? expenses : []).forEach((exp) => {
    if (!isExpenseRecord(exp) || !exp.comment) return;
    if (monthIsoOrNull && !String(exp.date || '').startsWith(monthIsoOrNull)) return;
    const tags = extractTags(exp.comment);
    const seen = new Set();
    tags.forEach((tag) => {
      const key = tag.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      if (map.has(key)) {
        const entry = map.get(key);
        entry.totalCents += Math.round(Number(exp.amountCents) || 0);
        entry.count += 1;
      } else {
        map.set(key, {
          tag,
          totalCents: Math.round(Number(exp.amountCents) || 0),
          count: 1
        });
      }
    });
  });

  return Array.from(map.values()).sort((a, b) => b.totalCents - a.totalCents);
}

/** Збалансована монохромно-м'ятна палітра для сегментів кільцевої діаграми */
export const CHART_PALETTE = [
  '#26a665',
  '#1f2933',
  '#52b788',
  '#64748b',
  '#157347',
  '#94a3b8',
  '#34d399',
  '#334155'
];

/**
 * Групує витрати місяця по окремих категоріях або по користувацьких групах.
 * Кожна категорія входить не більше ніж в одну групу (без подвійного підрахунку).
 */
export function computeGroupedCategoryBreakdown(monthExpenses, categories, categoryGroups) {
  const cats = Array.isArray(categories) ? categories : [];
  const nameToId = new Map(cats.map((c) => [c.name, c.id]));
  const catMap = new Map();

  (Array.isArray(monthExpenses) ? monthExpenses : []).forEach((exp) => {
    if (!isExpenseRecord(exp)) return;
    (exp.items || []).forEach((item) => {
      const catName = item.categoryName || 'Інше';
      const resolvedId = cats.some((c) => c.id === item.categoryId)
        ? item.categoryId
        : (nameToId.get(catName) || item.categoryId || 'cat_other');
      const key = catName;
      if (!catMap.has(key)) {
        catMap.set(key, {
          id: resolvedId,
          name: catName,
          totalCents: 0,
          subcategories: new Map()
        });
      }
      const entry = catMap.get(key);
      entry.totalCents += Math.round(Number(item.amountCents) || 0);
      const subKey = item.subcategory || '';
      entry.subcategories.set(subKey, (entry.subcategories.get(subKey) || 0) + Math.round(Number(item.amountCents) || 0));
    });
  });

  const sortedCats = Array.from(catMap.values()).sort((a, b) => b.totalCents - a.totalCents);
  const groups = Array.isArray(categoryGroups) ? categoryGroups : [];

  const catIdToGroup = new Map();
  groups.forEach((g, idx) => {
    if (!g || !g.name) return;
    const color = g.color || CHART_PALETTE[idx % CHART_PALETTE.length];
    (Array.isArray(g.categoryIds) ? g.categoryIds : []).forEach((cid) => {
      if (cid && !catIdToGroup.has(cid)) {
        catIdToGroup.set(cid, { id: g.id, name: g.name, color });
      }
    });
  });

  const groupMap = new Map();
  sortedCats.forEach((cat) => {
    const grp = catIdToGroup.get(cat.id) || {
      id: '__ungrouped__',
      name: 'Без групи',
      color: '#9ca3af'
    };
    if (!groupMap.has(grp.id)) {
      groupMap.set(grp.id, {
        id: grp.id,
        name: grp.name,
        color: grp.color,
        isUngrouped: grp.id === '__ungrouped__',
        totalCents: 0,
        categories: []
      });
    }
    const gEntry = groupMap.get(grp.id);
    gEntry.totalCents += cat.totalCents;
    gEntry.categories.push(cat);
  });

  const sortedGroups = Array.from(groupMap.values())
    .sort((a, b) => b.totalCents - a.totalCents)
    .map((g, idx) => Object.assign({}, g, {
      color: g.isUngrouped ? '#9ca3af' : (g.color || CHART_PALETTE[idx % CHART_PALETTE.length])
    }));

  return { sortedCats, sortedGroups };
}
