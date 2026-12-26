import { HISTORY_PAGE_SIZE } from './constants.js';
import { getLocalMonthISO, getLocalTodayISO, shiftMonthISO, getDaysInMonth } from './utils.js';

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
    monthlyBudgetCents: 0,
    lastBackupAt: 0
  },

  // Форма вводу
  editingId: null,
  editingCreatedAt: null,
  expression: '0',
  selectedCategoryId: null,
  selectedSubcategory: '',
  selectedWallet: 'Картка',

  // Режим «Спліт чека»
  isSplit: false,
  splitTotalExpr: '0',
  splitParts: [], // [{ uid, expr, categoryId, subcategory }]
  splitTarget: 'total', // 'total' або індекс частини 0..2

  // Історія
  historyMonth: getLocalMonthISO(),
  historyAllMonths: false,
  historyQuery: '',
  historyVisibleLimit: HISTORY_PAGE_SIZE,
  historyFilter: null, // null | { type: 'category'|'subcategory'|'wallet', ... }

  // Звіт
  reportMonth: getLocalMonthISO(),
  openReportCategories: new Set(),
  csvExportScope: 'month', // 'month' | 'all'
  backupReminderDismissed: false,

  // Модальні вікна / налаштування
  pendingImportPayload: null,
  openSettingsCatId: null,
  editingWalletIndex: null,

  // PWA встановлення
  deferredInstallPrompt: null
};

/** Повертає об'єкт категорії за її id */
export function getCategoryById(id, categories = state.categories) {
  return (Array.isArray(categories) ? categories : []).find((c) => c.id === id) || null;
}

/** Перевіряє, чи відповідає запис витрати активному фільтру історії */
export function matchesHistoryFilter(exp, filter) {
  if (!filter) return true;
  if (!exp) return false;

  if (filter.type === 'wallet') {
    return (exp.wallet || '') === (filter.wallet || '');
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
  if (!filter || filter.type === 'wallet') {
    return Number(exp.amountCents) || 0;
  }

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

/** Повертає відфільтровані витрати для вкладки «Історія» */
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
      ...(exp.items || []).map((it) => `${it.categoryName || ''} ${it.subcategory || ''}`)
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

/**
 * Чесне порівняння поточного/вибраного місяця з попереднім.
 * Для незавершеного поточного місяця порівнюються дні 1..todayDay проти 1..min(todayDay, daysInPrevMonth).
 */
export function computeMonthComparison(expenses, reportMonth, todayIso = getLocalTodayISO()) {
  const list = Array.isArray(expenses) ? expenses : [];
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

/**
 * Обчислює метрики місячного бюджету (або null, якщо ліміт не задано).
 */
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
