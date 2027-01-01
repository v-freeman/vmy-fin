/**
 * Основний модуль-координатор PWA-додатку «Витрати» (ES-модулі, Local-first).
 */
import ExpenseDB from './js/db.js';
import { HISTORY_PAGE_SIZE, PRIVACY_STORAGE_KEY, DEFAULT_FX_RATES, DEBT_ACTION_META } from './js/constants.js';
import {
  getLocalTodayISO,
  getLocalDateWithOffset,
  shiftMonthISO,
  formatMoney,
  debounce
} from './js/utils.js';
import { state, getCategoryById, normalizePersonKey, CHART_PALETTE } from './js/state.js';
import {
  getResolvedTheme,
  applyTheme,
  openModal,
  closeModal,
  closeTopModal,
  trapModalTabKey,
  getTopModalId,
  openConfirmModal,
  runPendingConfirm,
  showToast,
  bindToastEvents,
  attachTagAutocomplete
} from './js/ui.js';
import {
  hashPin,
  syncLockFlag,
  registerBiometric,
  initLockScreen,
  lockApp
} from './js/security.js';
import {
  renderInputTab,
  renderSplitPanel,
  renderCategoryAndSubcategory,
  renderWallets,
  renderQuickDates,
  renderPopularTags,
  renderInputBalanceCard,
  renderInputBudgetBar,
  openQuickBalanceModal,
  updateQuickBalanceModalTotal,
  handleSaveQuickBalance,
  enterSplitMode,
  exitSplitMode,
  addSplitPart,
  removeSplitPart,
  getActiveSplitPartIndexForCategory,
  setTxType,
  setDebtAction,
  selectDebtPerson,
  handleDebtPersonInput,
  fillDebtRemainingCents,
  toggleDebtSkipWallet,
  prefillDebtForm,
  cycleCurrency,
  handleTogglePopularTag,
  handleKeypadPress,
  handleFillRemainder,
  saveCurrentAsTemplate,
  applyQuickTemplate,
  deleteQuickTemplate,
  resetInputForm,
  startEditingExpense,
  duplicateExpenseToForm,
  handleSaveExpense
} from './js/views/input.js';
import { renderHistoryTab } from './js/views/history.js';
import { renderDebtsTab } from './js/views/debts.js';
import {
  renderBudgetTab,
  saveTotalBudget,
  saveCategoryBudget,
  equalizeBudgetToCategories,
  resetMonthBudgetOverride,
  autofillBudgetFromPrevMonth,
  addRecurringItem,
  payRecurringItem,
  deleteRecurringItem
} from './js/views/budget.js';
import {
  renderReportTab,
  handleExportCsv,
  handleExportJson,
  handleShareBackup,
  handleImportFileSelected,
  executeImport
} from './js/views/report.js';
import { renderSettingsModal } from './js/views/settings.js';

let swRefreshing = false;
let commentTagAutocomplete = null;
let historyTagAutocomplete = null;

function hideTagAutocompletes() {
  if (commentTagAutocomplete) commentTagAutocomplete.hide();
  if (historyTagAutocomplete) historyTagAutocomplete.hide();
}

/* ==================== ТЕМА, ПРИВАТНІСТЬ ТА НАВІГАЦІЯ ==================== */

async function setTheme(themeSetting) {
  state.settings.theme = themeSetting;
  applyTheme(themeSetting);
  await ExpenseDB.saveSetting('theme', themeSetting);
}

function applyPrivacyUI() {
  const masked = Boolean(state.settings.privacyMask);
  const btn = document.getElementById('privacyToggleBtn');
  if (btn) {
    btn.setAttribute('aria-pressed', masked ? 'true' : 'false');
    btn.title = masked ? 'Показати суми' : 'Приховати суми';
  }
  if (masked) {
    document.documentElement.setAttribute('data-privacy', 'masked');
  } else {
    document.documentElement.removeAttribute('data-privacy');
  }
  try {
    if (masked) localStorage.setItem(PRIVACY_STORAGE_KEY, '1');
    else localStorage.removeItem(PRIVACY_STORAGE_KEY);
  } catch (_err) {
    // Ігноруємо помилки доступу до localStorage
  }
}

async function togglePrivacyMask() {
  state.settings.privacyMask = !state.settings.privacyMask;
  applyPrivacyUI();
  await ExpenseDB.saveSetting('privacyMask', state.settings.privacyMask);
  renderInputTab();
  renderHistoryTab();
  renderDebtsTab();
  renderBudgetTab();
  renderReportTab();
}

function switchTab(tabName) {
  hideTagAutocompletes();
  const valid = ['input', 'history', 'debts', 'budget', 'report'].includes(tabName) ? tabName : 'input';
  state.activeTab = valid;
  document.querySelectorAll('.tab-view').forEach((section) => {
    const match = section.id === `view-${valid}`;
    section.hidden = !match;
    section.classList.toggle('is-active', match);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const match = btn.dataset.tab === valid;
    btn.classList.toggle('is-active', match);
    if (match) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  if (valid === 'input') renderInputTab();
  if (valid === 'history') renderHistoryTab();
  if (valid === 'debts') renderDebtsTab();
  if (valid === 'budget') renderBudgetTab();
  if (valid === 'report') renderReportTab();
  window.scrollTo({ top: 0 });
}

/* ==================== ПЕРЕЗАВАНТАЖЕННЯ ДАНИХ ==================== */

async function reloadAllData() {
  const [expenses, categories, settings] = await Promise.all([
    ExpenseDB.getAllExpenses(),
    ExpenseDB.getCategories(),
    ExpenseDB.getSettings()
  ]);

  state.expenses = expenses;
  state.categories = categories;
  state.settings = settings;

  if (!state.selectedCategoryId || !getCategoryById(state.selectedCategoryId)) {
    state.selectedCategoryId = categories[0] ? categories[0].id : null;
    state.selectedSubcategory = '';
  }
  if (!settings.wallets.includes(state.selectedWallet)) {
    state.selectedWallet = settings.defaultWallet || (settings.wallets[0] || '');
  }
  if (!settings.wallets.includes(state.transferToWallet) || state.transferToWallet === state.selectedWallet) {
    state.transferToWallet = settings.wallets.find((w) => w !== state.selectedWallet) || (settings.wallets[0] || '');
  }
  const incSources = Array.isArray(settings.incomeSources) && settings.incomeSources.length > 0
    ? settings.incomeSources
    : ['Зарплата'];
  if (!incSources.includes(state.selectedIncomeSource)) {
    state.selectedIncomeSource = settings.defaultIncomeSource || incSources[0];
  }

  syncLockFlag(Boolean(settings.securityConfig && settings.securityConfig.pinHash));
  applyTheme(settings.theme);
  applyPrivacyUI();
  renderInputTab();
  renderHistoryTab();
  renderDebtsTab();
  renderBudgetTab();
  renderReportTab();
}

function rerenderDependentViews() {
  renderInputTab();
  renderHistoryTab();
  renderDebtsTab();
  renderBudgetTab();
  renderReportTab();
}

/* ==================== ВИДАЛЕННЯ З UNDO ==================== */

function promptDeleteExpense(id, triggerEl) {
  const exp = state.expenses.find((e) => e.id === id);
  if (!exp) return;

  const debtMeta = exp.type === 'debt' ? (DEBT_ACTION_META[exp.debtAction] || DEBT_ACTION_META.lend) : null;
  const summaryLabel = exp.type === 'income'
    ? `Дохід: ${exp.incomeSource || 'Дохід'} (+${formatMoney(exp.amountCents)}) за ${exp.date}`
    : (exp.type === 'transfer'
      ? `Переказ ${exp.wallet} → ${exp.toWallet} (${formatMoney(exp.amountCents)}) за ${exp.date}`
      : (exp.type === 'debt'
        ? `Борг (${debtMeta.label}): ${exp.debtPerson || '—'} — ${formatMoney(exp.amountCents)} за ${exp.date}`
        : (exp.isSplit
          ? `Спліт чека (${formatMoney(exp.amountCents)}) за ${exp.date}`
          : `${(exp.items[0] && exp.items[0].categoryName) || 'Інше'} — ${formatMoney(exp.amountCents)} (${exp.date})`)));

  openConfirmModal({
    title: 'Видалити цей запис?',
    description: `${summaryLabel}.`,
    confirmLabel: 'Видалити',
    triggerEl,
    onConfirm: async () => {
      const snapshot = JSON.parse(JSON.stringify(exp));
      try {
        await ExpenseDB.deleteExpense(snapshot.id);
        if (state.editingId === snapshot.id) {
          resetInputForm();
        }
        state.expenses = await ExpenseDB.getAllExpenses();
        rerenderDependentViews();

        showToast('Запис видалено', {
          duration: 5000,
          actionLabel: 'Повернути',
          onAction: async () => {
            await ExpenseDB.saveExpense(snapshot);
            state.expenses = await ExpenseDB.getAllExpenses();
            rerenderDependentViews();
            showToast('Запис відновлено');
          }
        });
      } catch (_err) {
        showToast('Помилка видалення запису.');
      }
    }
  });
}

/* ==================== ДІЇ НАЛАШТУВАНЬ ==================== */

async function handleAddWallet() {
  const input = document.getElementById('newWalletInput');
  if (!input) return;
  const name = input.value.trim();
  if (!name) return;

  if (state.settings.wallets.some((w) => w.toLowerCase() === name.toLowerCase())) {
    showToast('Такий рахунок уже існує.');
    return;
  }

  state.settings.wallets.push(name);
  await ExpenseDB.saveSetting('wallets', state.settings.wallets);
  input.value = '';
  renderSettingsModal();
  rerenderDependentViews();
  showToast('Рахунок додано');
}

async function handleAddIncomeSource() {
  const input = document.getElementById('newIncomeSourceInput');
  if (!input) return;
  const name = input.value.trim();
  if (!name) return;

  const current = Array.isArray(state.settings.incomeSources) ? state.settings.incomeSources : [];
  if (current.some((s) => s.toLowerCase() === name.toLowerCase())) {
    showToast('Таке джерело доходу вже існує.');
    return;
  }

  state.settings.incomeSources = current.concat(name);
  await ExpenseDB.saveSetting('incomeSources', state.settings.incomeSources);
  input.value = '';
  renderSettingsModal();
  renderInputTab();
  showToast('Джерело доходу додано');
}

async function handleMoveIncomeSource(idx, direction) {
  const list = Array.isArray(state.settings.incomeSources) ? state.settings.incomeSources : [];
  if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= list.length) return;

  const nextList = list.slice();
  const tmp = nextList[idx];
  nextList[idx] = nextList[targetIdx];
  nextList[targetIdx] = tmp;

  state.settings.incomeSources = nextList;
  await ExpenseDB.saveSetting('incomeSources', nextList);
  renderSettingsModal();
  renderInputTab();
}

async function handleAddCategoryGroup() {
  const input = document.getElementById('newCategoryGroupInput');
  if (!input) return;
  const name = input.value.trim();
  if (!name) return;

  const groups = Array.isArray(state.settings.categoryGroups) ? state.settings.categoryGroups.slice() : [];
  if (groups.some((g) => String(g.name || '').toLowerCase() === name.toLowerCase())) {
    showToast('Така група вже існує.');
    return;
  }

  const newGroup = {
    id: ExpenseDB.generateId('grp'),
    name: name.slice(0, 40),
    categoryIds: [],
    color: CHART_PALETTE[groups.length % CHART_PALETTE.length]
  };
  groups.push(newGroup);
  state.settings.categoryGroups = groups;
  state.openSettingsGroupId = newGroup.id;
  await ExpenseDB.saveSetting('categoryGroups', groups);
  input.value = '';
  renderSettingsModal();
  renderReportTab();
  showToast('Групу створено');
}

async function handleAddCategory() {
  const input = document.getElementById('newCategoryInput');
  if (!input) return;
  const name = input.value.trim();
  if (!name) return;

  try {
    const created = await ExpenseDB.saveCategory({
      id: ExpenseDB.generateId('cat'),
      name,
      subcategories: []
    });
    state.categories = await ExpenseDB.getCategories();
    state.openSettingsCatId = created.id;
    input.value = '';
    renderSettingsModal();
    renderCategoryAndSubcategory();
    renderBudgetTab();
    showToast('Категорію додано');
  } catch (err) {
    showToast(err && err.message ? err.message : 'Не вдалося додати категорію.');
  }
}

async function handleMoveCategory(catId, direction) {
  const idx = state.categories.findIndex((c) => c.id === catId);
  if (idx === -1) return;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= state.categories.length) return;

  const orderedIds = state.categories.map((c) => c.id);
  const tmp = orderedIds[idx];
  orderedIds[idx] = orderedIds[targetIdx];
  orderedIds[targetIdx] = tmp;

  try {
    state.categories = await ExpenseDB.reorderCategories(orderedIds);
    renderSettingsModal();
    renderCategoryAndSubcategory();
    renderBudgetTab();
  } catch (_err) {
    showToast('Не вдалося змінити порядок категорій.');
  }
}

async function handleSaveFxSettings() {
  const usdVal = Number(document.getElementById('fxUsdInput').value.replace(',', '.'));
  const eurVal = Number(document.getElementById('fxEurInput').value.replace(',', '.'));
  if (!Number.isFinite(usdVal) || usdVal <= 0 || !Number.isFinite(eurVal) || eurVal <= 0) {
    showToast('Вкажіть коректні курси валют.');
    return;
  }
  const nextFx = {
    USD: Math.round(usdVal * 100),
    EUR: Math.round(eurVal * 100)
  };
  state.settings.fxRates = nextFx;
  await ExpenseDB.saveSetting('fxRates', nextFx);
  renderInputTab();
  showToast('Курси валют збережено');
}

async function handleSavePin() {
  const input = document.getElementById('newPinInput');
  if (!input) return;
  const pin = input.value.trim();
  if (!/^\d{4}$/.test(pin)) {
    showToast('PIN-код має містити рівно 4 цифри.');
    return;
  }
  try {
    const pinHash = await hashPin(pin);
    const nextSec = Object.assign({}, state.settings.securityConfig || {}, { pinHash });
    state.settings.securityConfig = nextSec;
    await ExpenseDB.saveSetting('securityConfig', nextSec);
    syncLockFlag(true);
    input.value = '';
    await renderSettingsModal();
    showToast('PIN-код встановлено');
  } catch (err) {
    showToast(err && err.message ? err.message : 'Не вдалося зберегти PIN.');
  }
}

/* ==================== СВАЙП ПО МІСЯЦЯХ ==================== */

function bindMonthSwipeGestures() {
  document.querySelectorAll('.month-nav[data-swipe-target]').forEach((nav) => {
    let startX = null;
    nav.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) startX = e.touches[0].clientX;
    }, { passive: true });

    nav.addEventListener('touchend', (e) => {
      if (startX === null || !e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) < 55) return;
      const delta = dx < 0 ? 1 : -1;
      const target = nav.dataset.swipeTarget;
      if (target === 'history') {
        state.historyMonth = shiftMonthISO(state.historyMonth, delta);
        state.historyAllMonths = false;
        state.historyVisibleLimit = HISTORY_PAGE_SIZE;
        renderHistoryTab();
      } else if (target === 'budget') {
        state.budgetMonth = shiftMonthISO(state.budgetMonth, delta);
        renderBudgetTab();
      } else if (target === 'report') {
        state.reportMonth = shiftMonthISO(state.reportMonth, delta);
        renderReportTab();
      }
    }, { passive: true });
  });
}

/* ==================== ОБРОБНИКИ ПОДІЙ ==================== */

function bindEvents() {
  bindToastEvents();
  bindMonthSwipeGestures();

  // Логотип у шапці -> головна вкладка «Ввід»
  const homeLogoLink = document.getElementById('homeLogoLink');
  if (homeLogoLink) {
    homeLogoLink.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      if (window.location.search && window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', window.location.pathname);
      }
      switchTab('input');
    });
  }

  // Навігація по нижній панелі
  document.querySelector('.bottom-nav').addEventListener('click', (event) => {
    const btn = event.target.closest('.nav-btn');
    if (!btn) return;
    switchTab(btn.dataset.tab);
  });

  // Конфіденційність
  document.getElementById('privacyToggleBtn').addEventListener('click', togglePrivacyMask);

  // Тема
  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    const currentResolved = getResolvedTheme(state.settings.theme);
    setTheme(currentResolved === 'dark' ? 'light' : 'dark');
  });

  // Налаштування
  document.getElementById('settingsBtn').addEventListener('click', async (event) => {
    state.editingWalletIndex = null;
    state.editingIncomeSourceIndex = null;
    state.openSettingsWalletIcon = null;
    await renderSettingsModal();
    openModal('settingsModal', event.currentTarget);
  });

  // Встановлення PWA
  document.getElementById('installBtn').addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    document.getElementById('installBtn').hidden = true;
  });

  // Клавіатура вводу
  document.getElementById('keypad').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-key]');
    if (!btn) return;
    handleKeypadPress(btn.dataset.key);
  });

  // Курс валюти на екрані вводу
  const fxInput = document.getElementById('fxRateInput');
  if (fxInput) {
    fxInput.addEventListener('change', async () => {
      const code = state.inputCurrency;
      if (code !== 'USD' && code !== 'EUR') return;
      const val = Number(fxInput.value.replace(',', '.'));
      if (!Number.isFinite(val) || val <= 0) return;
      const nextRates = Object.assign({}, DEFAULT_FX_RATES, state.settings.fxRates);
      nextRates[code] = Math.round(val * 100);
      state.settings.fxRates = nextRates;
      await ExpenseDB.saveSetting('fxRates', nextRates);
      renderInputTab();
    });
  }

  document.getElementById('expenseDate').addEventListener('change', renderQuickDates);
  const expenseCommentInput = document.getElementById('expenseComment');
  expenseCommentInput.addEventListener('input', renderPopularTags);
  commentTagAutocomplete = attachTagAutocomplete({
    inputEl: expenseCommentInput,
    listEl: document.getElementById('commentTagSuggestions'),
    getExpenses: () => state.expenses,
    getExtraTexts: () => (state.settings.quickTemplates || []).map((t) => t.comment),
    maxLength: 120,
    appendSpace: true,
    onApplied: () => {
      renderPopularTags();
    }
  });

  const debtPersonInput = document.getElementById('debtPersonInput');
  if (debtPersonInput) {
    debtPersonInput.addEventListener('input', (event) => {
      handleDebtPersonInput(event.target.value);
    });
  }

  // Глобальна клавіатура (ігнорується, коли відкритий lockScreen)
  document.addEventListener('keydown', (event) => {
    const lockEl = document.getElementById('lockScreen');
    if (lockEl && !lockEl.hidden) return;

    const topModal = getTopModalId();
    if (topModal) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeTopModal();
        return;
      }
      trapModalTabKey(event);
      return;
    }

    if (state.activeTab !== 'input') return;

    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const k = event.key;
    if (/^\d$/.test(k) || k === '+' || k === '-' || k === '*' || k === '.') {
      event.preventDefault();
      handleKeypadPress(k);
    } else if (k === 'x' || k === 'X' || k === '×') {
      event.preventDefault();
      handleKeypadPress('*');
    } else if (k === ',') {
      event.preventDefault();
      handleKeypadPress('.');
    } else if (k === 'Backspace') {
      event.preventDefault();
      handleKeypadPress('backspace');
    } else if (k === 'Escape') {
      event.preventDefault();
      handleKeypadPress('clear');
    } else if (k === '=' || k === 'Enter') {
      event.preventDefault();
      handleKeypadPress('=');
    }
  });

  // Спліт, збереження та шаблон
  document.getElementById('splitToggleBtn').addEventListener('click', enterSplitMode);
  document.getElementById('splitExitBtn').addEventListener('click', exitSplitMode);
  document.getElementById('fillRemainderBtn').addEventListener('click', handleFillRemainder);
  document.getElementById('cancelEditBtn').addEventListener('click', () => {
    hideTagAutocompletes();
    resetInputForm();
  });
  document.getElementById('addSplitPartBtn').addEventListener('click', addSplitPart);
  document.getElementById('saveTemplateBtn').addEventListener('click', saveCurrentAsTemplate);
  document.getElementById('saveExpenseBtn').addEventListener('click', () => {
    handleSaveExpense(() => {
      hideTagAutocompletes();
      renderHistoryTab();
      renderDebtsTab();
      renderBudgetTab();
      renderReportTab();
    });
  });

  // Пошук у вкладці «Борги»
  const debouncedDebtsSearch = debounce((val) => {
    state.debtsQuery = val;
    renderDebtsTab();
  }, 150);

  const debtsSearchInput = document.getElementById('debtsSearchInput');
  if (debtsSearchInput) {
    debtsSearchInput.addEventListener('input', (event) => {
      const val = event.target.value;
      const clearBtn = document.getElementById('debtsSearchClearBtn');
      if (clearBtn) clearBtn.hidden = !val;
      debouncedDebtsSearch(val);
    });
  }

  // Пошук і фільтри історії
  const debouncedHistorySearch = debounce((val) => {
    state.historyQuery = val;
    state.historyVisibleLimit = HISTORY_PAGE_SIZE;
    renderHistoryTab();
  }, 150);

  const historySearchInput = document.getElementById('historySearchInput');
  historySearchInput.addEventListener('input', (event) => {
    const val = event.target.value;
    const clearBtn = document.getElementById('historySearchClearBtn');
    if (clearBtn) clearBtn.hidden = !val;
    debouncedHistorySearch(val);
  });
  historyTagAutocomplete = attachTagAutocomplete({
    inputEl: historySearchInput,
    listEl: document.getElementById('historyTagSuggestions'),
    getExpenses: () => state.expenses,
    getExtraTexts: () => (state.settings.quickTemplates || []).map((t) => t.comment),
    maxLength: 0,
    appendSpace: false,
    onApplied: (val) => {
      const clearBtn = document.getElementById('historySearchClearBtn');
      if (clearBtn) clearBtn.hidden = !val;
      state.historyQuery = val;
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      renderHistoryTab();
    }
  });

  document.getElementById('historyMonthInput').addEventListener('change', (event) => {
    if (event.target.value) {
      state.historyMonth = event.target.value;
      state.historyAllMonths = false;
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      renderHistoryTab();
    }
  });

  document.getElementById('historyAllMonthsBtn').addEventListener('click', () => {
    state.historyAllMonths = !state.historyAllMonths;
    state.historyVisibleLimit = HISTORY_PAGE_SIZE;
    renderHistoryTab();
  });

  // Місяць бюджету
  document.getElementById('budgetMonthInput').addEventListener('change', (event) => {
    if (event.target.value) {
      state.budgetMonth = event.target.value;
      renderBudgetTab();
    }
  });

  document.getElementById('addRecurringForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    await addRecurringItem(() => renderInputTab());
  });

  // Місяць звіту і фільтр тренду
  document.getElementById('reportMonthInput').addEventListener('change', (event) => {
    if (event.target.value) {
      state.reportMonth = event.target.value;
      renderReportTab();
    }
  });

  document.getElementById('trendCategorySelect').addEventListener('change', (event) => {
    state.trendCategoryFilter = event.target.value || '';
    renderReportTab();
  });

  // Експорт, шеринг та імпорт
  document.getElementById('exportCsvBtn').addEventListener('click', handleExportCsv);
  document.getElementById('shareJsonBtn').addEventListener('click', handleShareBackup);
  document.getElementById('exportJsonBtn').addEventListener('click', handleExportJson);
  document.getElementById('importJsonBtn').addEventListener('click', () => {
    const input = document.getElementById('importFileInput');
    input.value = '';
    input.click();
  });
  document.getElementById('importFileInput').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    handleImportFileSelected(file);
  });

  // Підтвердження
  document.getElementById('confirmDeleteBtn').addEventListener('click', runPendingConfirm);
  document.getElementById('importMergeBtn').addEventListener('click', () => executeImport('merge', reloadAllData));
  document.getElementById('importReplaceBtn').addEventListener('click', () => executeImport('replace', reloadAllData));

  // Налаштування: форми
  document.getElementById('fxSettingsForm').addEventListener('submit', (event) => {
    event.preventDefault();
    handleSaveFxSettings();
  });

  document.getElementById('toggleWalletsBtn').addEventListener('click', async () => {
    state.settings.walletsEnabled = !state.settings.walletsEnabled;
    await ExpenseDB.saveSetting('walletsEnabled', state.settings.walletsEnabled);
    renderSettingsModal();
    rerenderDependentViews();
  });

  const quickBalanceForm = document.getElementById('quickBalanceForm');
  if (quickBalanceForm) {
    quickBalanceForm.addEventListener('input', () => {
      updateQuickBalanceModalTotal();
    });
    quickBalanceForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      await handleSaveQuickBalance(rerenderDependentViews);
    });
  }

  document.getElementById('addWalletForm').addEventListener('submit', (event) => {
    event.preventDefault();
    handleAddWallet();
  });

  document.getElementById('addCategoryForm').addEventListener('submit', (event) => {
    event.preventDefault();
    handleAddCategory();
  });

  const addIncomeSourceForm = document.getElementById('addIncomeSourceForm');
  if (addIncomeSourceForm) {
    addIncomeSourceForm.addEventListener('submit', (event) => {
      event.preventDefault();
      handleAddIncomeSource();
    });
  }

  const addCategoryGroupForm = document.getElementById('addCategoryGroupForm');
  if (addCategoryGroupForm) {
    addCategoryGroupForm.addEventListener('submit', (event) => {
      event.preventDefault();
      handleAddCategoryGroup();
    });
  }

  document.getElementById('toggleHapticsBtn').addEventListener('click', async () => {
    state.settings.hapticsEnabled = state.settings.hapticsEnabled === false;
    await ExpenseDB.saveSetting('hapticsEnabled', state.settings.hapticsEnabled);
    renderSettingsModal();
  });

  document.getElementById('pinSetupForm').addEventListener('submit', (event) => {
    event.preventDefault();
    handleSavePin();
  });

  document.getElementById('disablePinBtn').addEventListener('click', async () => {
    const nextSec = { pinHash: '', credentialId: '' };
    state.settings.securityConfig = nextSec;
    await ExpenseDB.saveSetting('securityConfig', nextSec);
    syncLockFlag(false);
    await renderSettingsModal();
    showToast('PIN-код вимкнено');
  });

  document.getElementById('toggleBiometricBtn').addEventListener('click', async () => {
    const sec = Object.assign({}, state.settings.securityConfig || { pinHash: '', credentialId: '' });
    if (sec.credentialId) {
      sec.credentialId = '';
      state.settings.securityConfig = sec;
      await ExpenseDB.saveSetting('securityConfig', sec);
      await renderSettingsModal();
      showToast('Біометрію вимкнено');
      return;
    }
    try {
      const credentialId = await registerBiometric();
      sec.credentialId = credentialId;
      state.settings.securityConfig = sec;
      await ExpenseDB.saveSetting('securityConfig', sec);
      await renderSettingsModal();
      showToast('Біометрію увімкнено');
    } catch (_err) {
      showToast('Не вдалося налаштувати біометрію.');
    }
  });

  document.body.addEventListener('submit', handleDelegatedSubmit);
  document.body.addEventListener('click', handleDelegatedAction);

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (state.settings.theme === 'system') applyTheme('system');
    });
  }
}

async function handleDelegatedSubmit(event) {
  const form = event.target.closest('form[data-form-action]');
  if (!form) return;
  event.preventDefault();

  const action = form.dataset.formAction;

  switch (action) {
    case 'save-total-budget': {
      const input = form.querySelector('#budgetTotalLimitInput');
      await saveTotalBudget(input ? input.value : '', () => {
        renderInputTab();
        renderReportTab();
      });
      return;
    }

    case 'save-cat-budget': {
      const input = form.querySelector('.budget-cat-input');
      await saveCategoryBudget(form.dataset.catId, input ? input.value : '', () => {
        renderInputTab();
        renderReportTab();
      });
      return;
    }

    case 'save-wallet-balance': {
      const walletName = form.dataset.name;
      const input = form.querySelector('.wallet-init-input');
      if (!walletName || !input) return;
      const raw = input.value.trim().replace(',', '.');
      const val = raw === '' ? 0 : Number(raw);
      if (!Number.isFinite(val)) {
        showToast('Вкажіть коректний баланс.');
        return;
      }
      const nextBalances = Object.assign({}, state.settings.walletInitialBalances);
      nextBalances[walletName] = Math.round(val * 100);
      state.settings.walletInitialBalances = nextBalances;
      await ExpenseDB.saveSetting('walletInitialBalances', nextBalances);
      rerenderDependentViews();
      showToast('Початковий баланс збережено');
      return;
    }

    case 'save-debt-person-rename': {
      const oldName = form.dataset.oldName || '';
      const input = form.querySelector('[data-rename-debt-input]');
      const newName = input ? input.value.trim() : '';
      if (!oldName || !newName) return;
      try {
        const res = await ExpenseDB.renameDebtPerson(oldName, newName);
        const oldKey = normalizePersonKey(res.oldName);
        const newKey = normalizePersonKey(res.newName);
        if (state.openDebtPeople.has(oldKey)) {
          state.openDebtPeople.delete(oldKey);
          state.openDebtPeople.add(newKey);
        }
        if (normalizePersonKey(state.debtPerson) === oldKey) {
          state.debtPerson = res.newName;
        }
        state.editingDebtPersonKey = null;
        await reloadAllData();
        showToast('Ім’я оновлено');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Не вдалося перейменувати контакт.');
      }
      return;
    }

    case 'save-wallet-rename': {
      const idx = Number(form.dataset.index);
      const input = document.getElementById(`editWalletInput_${idx}`);
      const newName = input ? input.value.trim() : '';
      if (!newName) return;
      try {
        const res = await ExpenseDB.renameWallet(idx, newName);
        if (state.selectedWallet === res.oldName) state.selectedWallet = res.newName;
        if (state.transferToWallet === res.oldName) state.transferToWallet = res.newName;
        state.editingWalletIndex = null;
        await reloadAllData();
        renderSettingsModal();
        showToast('Рахунок оновлено');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Помилка перейменування рахунку.');
      }
      return;
    }

    case 'save-income-source-rename': {
      const idx = Number(form.dataset.index);
      const input = document.getElementById(`editIncomeSourceInput_${idx}`);
      const newName = input ? input.value.trim() : '';
      if (!newName) return;
      try {
        const res = await ExpenseDB.renameIncomeSource(idx, newName);
        if (state.selectedIncomeSource === res.oldName) {
          state.selectedIncomeSource = res.newName;
        }
        state.editingIncomeSourceIndex = null;
        await reloadAllData();
        await renderSettingsModal();
        showToast('Джерело доходу оновлено');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Помилка перейменування.');
      }
      return;
    }

    case 'rename-category': {
      const id = form.dataset.id;
      const cat = getCategoryById(id);
      const input = document.getElementById(`renameCatInput_${id}`);
      const newName = input ? input.value.trim() : '';
      if (!cat || !newName) return;
      try {
        await ExpenseDB.saveCategory({
          id: cat.id,
          name: newName,
          subcategories: cat.subcategories.slice(),
          order: cat.order
        });
        await reloadAllData();
        renderSettingsModal();
        showToast('Категорію перейменовано');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Помилка перейменування.');
      }
      return;
    }

    case 'rename-category-group': {
      const id = form.dataset.id;
      const input = document.getElementById(`renameGroupInput_${id}`);
      const newName = input ? input.value.trim() : '';
      if (!newName) return;
      const groups = (state.settings.categoryGroups || []).slice();
      if (groups.some((g) => g.id !== id && String(g.name || '').toLowerCase() === newName.toLowerCase())) {
        showToast('Група з такою назвою вже існує.');
        return;
      }
      const nextGroups = groups.map((g) => (g.id === id ? Object.assign({}, g, { name: newName.slice(0, 40) }) : g));
      state.settings.categoryGroups = nextGroups;
      await ExpenseDB.saveSetting('categoryGroups', nextGroups);
      renderSettingsModal();
      renderReportTab();
      showToast('Групу перейменовано');
      return;
    }

    case 'add-subcategory': {
      const id = form.dataset.id;
      const cat = getCategoryById(id);
      const input = document.getElementById(`newSubInput_${id}`);
      const name = input ? input.value.trim() : '';
      if (!cat || !name) return;
      if (cat.subcategories.some((s) => s.toLowerCase() === name.toLowerCase())) {
        showToast('Така підкатегорія вже існує.');
        return;
      }
      try {
        await ExpenseDB.saveCategory({
          id: cat.id,
          name: cat.name,
          subcategories: cat.subcategories.concat(name),
          order: cat.order
        });
        state.categories = await ExpenseDB.getCategories();
        renderSettingsModal();
        renderCategoryAndSubcategory();
        showToast('Підкатегорію додано');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Не вдалося додати підкатегорію.');
      }
      return;
    }

    case 'rename-subcategory': {
      const catId = form.dataset.catId;
      const subIdx = Number(form.dataset.subIndex);
      const input = form.querySelector('[data-sub-input]');
      const newName = input ? input.value.trim() : '';
      if (!newName) return;
      try {
        const res = await ExpenseDB.renameSubcategory(catId, subIdx, newName);
        if (state.selectedCategoryId === catId && state.selectedSubcategory === res.oldName) {
          state.selectedSubcategory = res.newName;
        }
        state.splitParts.forEach((p) => {
          if (p.categoryId === catId && p.subcategory === res.oldName) {
            p.subcategory = res.newName;
          }
        });
        await reloadAllData();
        renderSettingsModal();
        showToast('Підкатегорію оновлено');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Не вдалося оновити підкатегорію.');
      }
      return;
    }
  }
}

async function handleDelegatedAction(event) {
  const el = event.target.closest('[data-action]');
  if (!el) return;

  const action = el.dataset.action;

  switch (action) {
    case 'close-modal':
      closeModal(el.dataset.modal);
      return;

    case 'set-theme':
      await setTheme(el.dataset.theme);
      return;

    case 'go-to-budget':
      switchTab('budget');
      return;

    case 'go-to-debts':
      switchTab('debts');
      return;

    case 'open-debt-input':
      resetInputForm();
      setTxType('debt');
      switchTab('input');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;

    case 'select-debt-action':
      setDebtAction(el.dataset.debtAction);
      return;

    case 'select-debt-person':
      selectDebtPerson(el.dataset.name);
      return;

    case 'fill-debt-remaining':
      fillDebtRemainingCents(el.dataset.cents);
      return;

    case 'toggle-debt-skip-wallet':
      toggleDebtSkipWallet();
      return;

    case 'set-debts-filter':
      state.debtsFilter = el.dataset.filter || 'active';
      renderDebtsTab();
      return;

    case 'clear-debts-search': {
      state.debtsQuery = '';
      const input = document.getElementById('debtsSearchInput');
      if (input) {
        input.value = '';
        input.focus();
      }
      renderDebtsTab();
      return;
    }

    case 'toggle-debt-person': {
      const key = el.dataset.key;
      if (!key) return;
      if (state.openDebtPeople.has(key)) {
        state.openDebtPeople.delete(key);
        if (state.editingDebtPersonKey === key) state.editingDebtPersonKey = null;
      } else {
        state.openDebtPeople.add(key);
      }
      renderDebtsTab();
      return;
    }

    case 'quick-debt-op':
      prefillDebtForm({
        person: el.dataset.person || '',
        debtAction: el.dataset.debtAction || 'lend',
        amountCents: Number(el.dataset.cents) || 0
      });
      switchTab('input');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;

    case 'start-debt-person-rename': {
      const key = el.dataset.key || '';
      if (!key) return;
      state.editingDebtPersonKey = key;
      state.openDebtPeople.add(key);
      renderDebtsTab();
      requestAnimationFrame(() => {
        const inp = document.querySelector('#debtsPeopleList [data-rename-debt-input]');
        if (inp) {
          inp.focus();
          inp.select();
        }
      });
      return;
    }

    case 'cancel-debt-person-rename':
      state.editingDebtPersonKey = null;
      renderDebtsTab();
      return;

    case 'delete-debt-contact': {
      const name = el.dataset.name || '';
      if (!name) return;
      openConfirmModal({
        title: `Видалити контакт «${name}»?`,
        description: 'У цього контакту немає збережених операцій боргів.',
        confirmLabel: 'Видалити',
        triggerEl: el,
        onConfirm: async () => {
          await ExpenseDB.deleteDebtContact(name);
          state.openDebtPeople.delete(normalizePersonKey(name));
          await reloadAllData();
          showToast('Контакт видалено');
        }
      });
      return;
    }

    case 'open-balance-modal':
      openQuickBalanceModal(el);
      return;

    case 'quick-add-income':
      setTxType('income');
      return;

    case 'select-hero-wallet':
      state.selectedWallet = el.dataset.name;
      if (state.txType === 'transfer' && state.transferToWallet === state.selectedWallet) {
        state.transferToWallet = state.settings.wallets.find((w) => w !== state.selectedWallet) || '';
      }
      renderInputTab();
      return;

    case 'open-budget-from-settings':
      closeModal('settingsModal');
      switchTab('budget');
      return;

    case 'set-tx-type':
      setTxType(el.dataset.type);
      return;

    case 'cycle-currency':
      cycleCurrency();
      return;

    case 'apply-template':
      applyQuickTemplate(el.dataset.id);
      return;

    case 'delete-template':
      await deleteQuickTemplate(el.dataset.id);
      return;

    case 'select-income-source':
      state.selectedIncomeSource = el.dataset.name;
      renderInputTab();
      return;

    case 'select-transfer-from':
      state.selectedWallet = el.dataset.name;
      if (state.transferToWallet === state.selectedWallet) {
        state.transferToWallet = state.settings.wallets.find((w) => w !== state.selectedWallet) || '';
      }
      renderInputTab();
      return;

    case 'select-transfer-to':
      state.transferToWallet = el.dataset.name;
      if (state.selectedWallet === state.transferToWallet) {
        state.selectedWallet = state.settings.wallets.find((w) => w !== state.transferToWallet) || '';
      }
      renderInputTab();
      return;

    case 'set-quick-date': {
      const offset = Number(el.dataset.offset) || 0;
      const dateInput = document.getElementById('expenseDate');
      if (dateInput) dateInput.value = getLocalDateWithOffset(offset);
      renderQuickDates();
      return;
    }

    case 'toggle-popular-tag':
      hideTagAutocompletes();
      handleTogglePopularTag(el.dataset.tag);
      return;

    case 'select-split-target':
      state.splitTarget = el.dataset.target === 'total' ? 'total' : Number(el.dataset.target);
      renderSplitPanel();
      renderCategoryAndSubcategory();
      return;

    case 'remove-split-part':
      removeSplitPart(Number(el.dataset.index));
      return;

    case 'select-category': {
      const catId = el.dataset.id;
      if (!state.isSplit) {
        if (state.selectedCategoryId !== catId) {
          state.selectedCategoryId = catId;
          state.selectedSubcategory = '';
        }
        renderInputTab();
      } else {
        const partIdx = getActiveSplitPartIndexForCategory();
        const part = state.splitParts[partIdx];
        if (part) {
          if (part.categoryId !== catId) {
            part.categoryId = catId;
            part.subcategory = '';
          }
          state.splitTarget = partIdx;
        }
        renderSplitPanel();
        renderCategoryAndSubcategory();
      }
      return;
    }

    case 'select-subcategory': {
      const subName = el.dataset.name;
      if (!state.isSplit) {
        state.selectedSubcategory = state.selectedSubcategory === subName ? '' : subName;
      } else {
        const partIdx = getActiveSplitPartIndexForCategory();
        const part = state.splitParts[partIdx];
        if (part) {
          part.subcategory = part.subcategory === subName ? '' : subName;
        }
        renderSplitPanel();
      }
      renderCategoryAndSubcategory();
      return;
    }

    case 'select-wallet':
      state.selectedWallet = el.dataset.name;
      renderWallets();
      renderInputBalanceCard();
      return;

    /* Історія */
    case 'history-prev-month':
      state.historyMonth = shiftMonthISO(state.historyMonth, -1);
      state.historyAllMonths = false;
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      renderHistoryTab();
      return;

    case 'history-next-month':
      state.historyMonth = shiftMonthISO(state.historyMonth, 1);
      state.historyAllMonths = false;
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      renderHistoryTab();
      return;

    case 'history-load-more':
      state.historyVisibleLimit += HISTORY_PAGE_SIZE;
      renderHistoryTab();
      return;

    case 'clear-history-search': {
      hideTagAutocompletes();
      state.historyQuery = '';
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      const input = document.getElementById('historySearchInput');
      if (input) {
        input.value = '';
        input.focus();
      }
      renderHistoryTab();
      return;
    }

    case 'clear-history-filter':
      state.historyFilter = null;
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      renderHistoryTab();
      return;

    case 'filter-by-tag': {
      const tag = el.dataset.tag || '';
      if (!tag) return;
      state.historyQuery = tag;
      state.historyFilter = null;
      state.historyAllMonths = true;
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      const input = document.getElementById('historySearchInput');
      if (input) input.value = tag;
      if (el.dataset.openHistory === 'true') {
        switchTab('history');
      } else {
        renderHistoryTab();
      }
      showToast(`Фільтр: ${tag}`);
      return;
    }

    /* Бюджет */
    case 'budget-prev-month':
      state.budgetMonth = shiftMonthISO(state.budgetMonth, -1);
      renderBudgetTab();
      return;

    case 'budget-next-month':
      state.budgetMonth = shiftMonthISO(state.budgetMonth, 1);
      renderBudgetTab();
      return;

    case 'set-budget-scope':
      state.budgetEditScope = el.dataset.scope === 'month' ? 'month' : 'base';
      renderBudgetTab();
      return;

    case 'equalize-budget-total':
      await equalizeBudgetToCategories(() => {
        renderInputTab();
        renderReportTab();
      });
      return;

    case 'reset-budget-override':
      await resetMonthBudgetOverride(() => {
        renderInputTab();
        renderReportTab();
      });
      return;

    case 'autofill-budget-prev-month':
      await autofillBudgetFromPrevMonth(() => {
        renderInputTab();
        renderReportTab();
      });
      return;

    case 'pay-recurring':
      await payRecurringItem(el.dataset.id, el.dataset.month, () => {
        renderInputTab();
        renderHistoryTab();
        renderDebtsTab();
        renderReportTab();
      });
      return;

    case 'delete-recurring':
      deleteRecurringItem(el.dataset.id, el, () => renderInputTab());
      return;

    /* Звіт */
    case 'report-prev-month':
      state.reportMonth = shiftMonthISO(state.reportMonth, -1);
      renderReportTab();
      return;

    case 'report-next-month':
      state.reportMonth = shiftMonthISO(state.reportMonth, 1);
      renderReportTab();
      return;

    case 'set-tag-scope':
      state.tagReportScope = el.dataset.scope === 'all' ? 'all' : 'month';
      renderReportTab();
      return;

    case 'set-report-mode':
      state.reportBreakdownMode = el.dataset.mode === 'groups' ? 'groups' : 'categories';
      renderReportTab();
      return;

    case 'toggle-report-group': {
      const gid = el.dataset.id;
      if (state.openReportGroups.has(gid)) {
        state.openReportGroups.delete(gid);
      } else {
        state.openReportGroups.add(gid);
      }
      renderReportTab();
      return;
    }

    case 'open-groups-settings':
      state.editingWalletIndex = null;
      state.editingIncomeSourceIndex = null;
      state.openSettingsWalletIcon = null;
      await renderSettingsModal();
      openModal('settingsModal', el);
      requestAnimationFrame(() => {
        const blk = document.getElementById('settingsGroupsBlock');
        if (blk) blk.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return;

    case 'toggle-wallet-icon-picker': {
      const walletName = el.dataset.name;
      state.openSettingsWalletIcon = state.openSettingsWalletIcon === walletName ? null : walletName;
      renderSettingsModal();
      return;
    }

    case 'set-wallet-icon': {
      const walletName = el.dataset.name;
      const iconKey = el.dataset.icon || '';
      if (!walletName || !iconKey) return;
      const nextIcons = Object.assign({}, state.settings.walletIcons || {});
      nextIcons[walletName] = iconKey;
      state.settings.walletIcons = nextIcons;
      await ExpenseDB.saveSetting('walletIcons', nextIcons);
      renderSettingsModal();
      rerenderDependentViews();
      showToast('Іконку картки оновлено');
      return;
    }

    case 'toggle-settings-group': {
      const id = el.dataset.id;
      state.openSettingsGroupId = state.openSettingsGroupId === id ? null : id;
      renderSettingsModal();
      return;
    }

    case 'toggle-cat-in-group': {
      const groupId = el.dataset.groupId;
      const catId = el.dataset.catId;
      if (!groupId || !catId) return;
      const groups = (state.settings.categoryGroups || []).map((g) => Object.assign({}, g, {
        categoryIds: Array.isArray(g.categoryIds) ? g.categoryIds.slice() : []
      }));
      const target = groups.find((g) => g.id === groupId);
      if (!target) return;
      const alreadyIn = target.categoryIds.includes(catId);
      // Гарантуємо, що категорія належить лише одній групі (без подвійного підрахунку)
      groups.forEach((g) => {
        g.categoryIds = g.categoryIds.filter((cid) => cid !== catId);
      });
      if (!alreadyIn) {
        target.categoryIds.push(catId);
      }
      state.settings.categoryGroups = groups;
      await ExpenseDB.saveSetting('categoryGroups', groups);
      renderSettingsModal();
      renderReportTab();
      return;
    }

    case 'delete-category-group': {
      const id = el.dataset.id;
      const groups = state.settings.categoryGroups || [];
      const target = groups.find((g) => g.id === id);
      if (!target) return;
      openConfirmModal({
        title: `Видалити групу «${target.name}»?`,
        description: 'Категорії залишаться в додатку, зміниться лише групування на діаграмах.',
        confirmLabel: 'Видалити',
        triggerEl: el,
        onConfirm: async () => {
          const prevGroups = groups.slice();
          const nextGroups = prevGroups.filter((g) => g.id !== id);
          state.settings.categoryGroups = nextGroups;
          if (state.openSettingsGroupId === id) state.openSettingsGroupId = null;
          state.openReportGroups.delete(id);
          await ExpenseDB.saveSetting('categoryGroups', nextGroups);
          renderSettingsModal();
          renderReportTab();
          showToast(`Групу «${target.name}» видалено`, {
            duration: 5000,
            actionLabel: 'Повернути',
            onAction: async () => {
              state.settings.categoryGroups = prevGroups;
              await ExpenseDB.saveSetting('categoryGroups', prevGroups);
              renderSettingsModal();
              renderReportTab();
              showToast('Групу відновлено');
            }
          });
        }
      });
      return;
    }

    case 'set-csv-scope':
      state.csvExportScope = el.dataset.scope === 'all' ? 'all' : 'month';
      renderReportTab();
      return;

    case 'quick-backup-json':
      await handleExportJson();
      return;

    case 'dismiss-backup-reminder':
      state.backupReminderDismissed = true;
      renderReportTab();
      return;

    case 'drilldown-history': {
      const type = el.dataset.filterType;
      state.historyMonth = el.dataset.sourceMonth || state.reportMonth;
      state.historyAllMonths = false;
      state.historyQuery = '';
      state.historyVisibleLimit = HISTORY_PAGE_SIZE;
      const input = document.getElementById('historySearchInput');
      if (input) input.value = '';

      if (type === 'category') {
        state.historyFilter = { type: 'category', categoryName: el.dataset.category || '' };
      } else if (type === 'subcategory') {
        state.historyFilter = {
          type: 'subcategory',
          categoryName: el.dataset.category || '',
          subcategory: el.dataset.subcategory || ''
        };
      } else if (type === 'wallet') {
        state.historyFilter = { type: 'wallet', wallet: el.dataset.wallet || '' };
      } else if (type === 'date') {
        state.historyFilter = { type: 'date', date: el.dataset.date || '' };
      } else if (type === 'debtPerson') {
        state.historyAllMonths = true;
        state.historyFilter = { type: 'debtPerson', person: el.dataset.person || '' };
      } else {
        state.historyFilter = null;
      }

      switchTab('history');
      return;
    }

    case 'edit-expense':
      startEditingExpense(el.dataset.id, switchTab);
      return;

    case 'duplicate-expense':
      duplicateExpenseToForm(el.dataset.id, switchTab);
      return;

    case 'delete-expense':
      promptDeleteExpense(el.dataset.id, el);
      return;

    case 'toggle-report-cat': {
      const catName = el.dataset.name;
      if (state.openReportCategories.has(catName)) {
        state.openReportCategories.delete(catName);
      } else {
        state.openReportCategories.add(catName);
      }
      renderReportTab();
      return;
    }

    /* Налаштування: гаманці */
    case 'set-default-wallet': {
      const walletName = el.dataset.name;
      if (!walletName || !state.settings.wallets.includes(walletName)) return;
      state.settings.defaultWallet = walletName;
      state.selectedWallet = walletName;
      await ExpenseDB.saveSetting('defaultWallet', walletName);
      renderSettingsModal();
      renderWallets();
      showToast(`За замовчуванням: ${walletName}`);
      return;
    }

    case 'start-wallet-rename':
      state.editingWalletIndex = Number(el.dataset.index);
      renderSettingsModal();
      return;

    case 'cancel-wallet-rename':
      state.editingWalletIndex = null;
      renderSettingsModal();
      return;

    case 'delete-wallet': {
      if (state.settings.wallets.length <= 1) {
        showToast('Залиште щонайменше один рахунок або вимкніть функцію.');
        return;
      }
      const idx = Number(el.dataset.index);
      const removed = state.settings.wallets[idx];
      if (!removed) return;

      openConfirmModal({
        title: `Видалити рахунок «${removed}»?`,
        description: 'Існуючі операції збережуть свою назву рахунку в історії.',
        confirmLabel: 'Видалити',
        triggerEl: el,
        onConfirm: async () => {
          const prevWallets = state.settings.wallets.slice();
          const prevDefault = state.settings.defaultWallet;
          const nextWallets = prevWallets.filter((_w, i) => i !== idx);
          const nextDefault = prevDefault === removed ? nextWallets[0] : prevDefault;

          state.settings.wallets = nextWallets;
          state.settings.defaultWallet = nextDefault;
          if (state.selectedWallet === removed) {
            state.selectedWallet = nextDefault;
          }
          await ExpenseDB.saveSetting('wallets', nextWallets);
          await ExpenseDB.saveSetting('defaultWallet', nextDefault);
          renderSettingsModal();
          rerenderDependentViews();

          showToast(`Рахунок «${removed}» видалено`, {
            duration: 5000,
            actionLabel: 'Повернути',
            onAction: async () => {
              state.settings.wallets = prevWallets;
              state.settings.defaultWallet = prevDefault;
              await ExpenseDB.saveSetting('wallets', prevWallets);
              await ExpenseDB.saveSetting('defaultWallet', prevDefault);
              renderSettingsModal();
              rerenderDependentViews();
              showToast('Рахунок відновлено');
            }
          });
        }
      });
      return;
    }

    /* Налаштування: джерела доходу */
    case 'open-income-settings':
      state.editingWalletIndex = null;
      state.editingIncomeSourceIndex = null;
      await renderSettingsModal();
      openModal('settingsModal', el);
      requestAnimationFrame(() => {
        const blk = document.getElementById('settingsIncomeBlock');
        if (blk) blk.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return;

    case 'set-default-income-source': {
      const name = el.dataset.name;
      const list = Array.isArray(state.settings.incomeSources) ? state.settings.incomeSources : [];
      if (!name || !list.includes(name)) return;
      state.settings.defaultIncomeSource = name;
      state.selectedIncomeSource = name;
      await ExpenseDB.saveSetting('defaultIncomeSource', name);
      renderSettingsModal();
      renderInputTab();
      showToast(`За замовчуванням: ${name}`);
      return;
    }

    case 'start-income-source-rename': {
      const idx = Number(el.dataset.index);
      state.editingIncomeSourceIndex = idx;
      await renderSettingsModal();
      requestAnimationFrame(() => {
        const inp = document.getElementById(`editIncomeSourceInput_${idx}`);
        if (inp) {
          inp.focus();
          inp.select();
        }
      });
      return;
    }

    case 'cancel-income-source-rename':
      state.editingIncomeSourceIndex = null;
      renderSettingsModal();
      return;

    case 'move-income-source':
      await handleMoveIncomeSource(Number(el.dataset.index), el.dataset.dir);
      return;

    case 'delete-income-source': {
      const list = Array.isArray(state.settings.incomeSources) ? state.settings.incomeSources : [];
      if (list.length <= 1) {
        showToast('Залиште щонайменше одне джерело доходу.');
        return;
      }
      const idx = Number(el.dataset.index);
      const removed = list[idx];
      if (!removed) return;

      openConfirmModal({
        title: `Видалити джерело «${removed}»?`,
        description: 'Існуючі записи доходів збережуть цю назву в історії.',
        confirmLabel: 'Видалити',
        triggerEl: el,
        onConfirm: async () => {
          const prevSources = state.settings.incomeSources.slice();
          const prevDefault = state.settings.defaultIncomeSource;
          const nextSources = prevSources.filter((_s, i) => i !== idx);
          const nextDefault = prevDefault === removed ? nextSources[0] : prevDefault;

          state.settings.incomeSources = nextSources;
          state.settings.defaultIncomeSource = nextDefault;
          if (state.selectedIncomeSource === removed) {
            state.selectedIncomeSource = nextDefault;
          }
          await ExpenseDB.saveSetting('incomeSources', nextSources);
          await ExpenseDB.saveSetting('defaultIncomeSource', nextDefault);
          renderSettingsModal();
          rerenderDependentViews();

          showToast(`Джерело «${removed}» видалено`, {
            duration: 5000,
            actionLabel: 'Повернути',
            onAction: async () => {
              state.settings.incomeSources = prevSources;
              state.settings.defaultIncomeSource = prevDefault;
              await ExpenseDB.saveSetting('incomeSources', prevSources);
              await ExpenseDB.saveSetting('defaultIncomeSource', prevDefault);
              renderSettingsModal();
              rerenderDependentViews();
              showToast('Джерело відновлено');
            }
          });
        }
      });
      return;
    }

    /* Налаштування: категорії та підкатегорії */
    case 'toggle-settings-cat': {
      const id = el.dataset.id;
      state.openSettingsCatId = state.openSettingsCatId === id ? null : id;
      renderSettingsModal();
      return;
    }

    case 'move-category':
      await handleMoveCategory(el.dataset.id, el.dataset.dir);
      return;

    case 'set-category-icon': {
      const catId = el.dataset.id;
      const iconKey = el.dataset.icon || '';
      const cat = getCategoryById(catId);
      if (!cat || !iconKey) return;
      try {
        await ExpenseDB.saveCategory({
          id: cat.id,
          name: cat.name,
          subcategories: (cat.subcategories || []).slice(),
          order: cat.order,
          icon: iconKey
        });
        state.categories = await ExpenseDB.getCategories();
        renderSettingsModal();
        renderCategoryAndSubcategory();
        renderBudgetTab();
        showToast('Ілюстрацію оновлено');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Не вдалося оновити ілюстрацію.');
      }
      return;
    }

    case 'delete-category': {
      const id = el.dataset.id;
      const cat = getCategoryById(id);
      if (!cat) return;
      if (state.categories.length <= 1) {
        showToast('Повинна залишатися щонайменше одна категорія.');
        return;
      }

      openConfirmModal({
        title: `Видалити категорію «${cat.name}»?`,
        description: 'Існуючі витрати збережуть свою назву категорії в історії та звітах.',
        confirmLabel: 'Видалити',
        triggerEl: el,
        onConfirm: async () => {
          const snapshot = JSON.parse(JSON.stringify(cat));
          try {
            await ExpenseDB.deleteCategory(snapshot.id);
            if (state.openSettingsCatId === snapshot.id) state.openSettingsCatId = null;
            await reloadAllData();
            renderSettingsModal();

            showToast(`Категорію «${snapshot.name}» видалено`, {
              duration: 5000,
              actionLabel: 'Повернути',
              onAction: async () => {
                await ExpenseDB.saveCategory(snapshot);
                await reloadAllData();
                renderSettingsModal();
                showToast('Категорію відновлено');
              }
            });
          } catch (err) {
            showToast(err && err.message ? err.message : 'Не вдалося видалити категорію.');
          }
        }
      });
      return;
    }

    case 'toggle-sub-icon-picker': {
      const key = `${el.dataset.catId}:${el.dataset.subIndex}`;
      state.openSettingsSubIcon = state.openSettingsSubIcon === key ? null : key;
      renderSettingsModal();
      return;
    }

    case 'set-sub-icon': {
      const cat = getCategoryById(el.dataset.catId);
      const subName = cat ? cat.subcategories[Number(el.dataset.subIndex)] : '';
      if (!cat || !subName) return;
      const iconKey = el.dataset.icon || '';
      const nextIcons = Object.assign({}, cat.subIcons || {});
      if (iconKey) nextIcons[subName] = iconKey;
      else delete nextIcons[subName];
      try {
        await ExpenseDB.saveCategory({
          id: cat.id,
          name: cat.name,
          subcategories: cat.subcategories.slice(),
          order: cat.order,
          subIcons: nextIcons
        });
        state.categories = await ExpenseDB.getCategories();
        state.openSettingsSubIcon = null;
        renderSettingsModal();
        rerenderDependentViews();
      } catch (err) {
        showToast(err && err.message ? err.message : 'Не вдалося зберегти іконку.');
      }
      return;
    }

    case 'delete-subcategory': {
      const catId = el.dataset.catId;
      const subIdx = Number(el.dataset.subIndex);
      const cat = getCategoryById(catId);
      if (!cat) return;
      const removed = cat.subcategories[subIdx];
      const nextSubs = cat.subcategories.filter((_s, i) => i !== subIdx);
      try {
        await ExpenseDB.saveCategory({
          id: cat.id,
          name: cat.name,
          subcategories: nextSubs,
          order: cat.order
        });
        if (state.selectedCategoryId === catId && state.selectedSubcategory === removed) {
          state.selectedSubcategory = '';
        }
        state.categories = await ExpenseDB.getCategories();
        renderSettingsModal();
        renderCategoryAndSubcategory();
        showToast('Підкатегорію видалено');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Не вдалося видалити підкатегорію.');
      }
      return;
    }
  }
}

/* ==================== PWA, ОНОВЛЕННЯ ТА PERSISTENCE ==================== */

function promptServiceWorkerUpdate(worker) {
  if (!worker) return;
  showToast('Доступна нова версія додатку', {
    duration: 0,
    dismissible: true,
    actionLabel: 'Оновити',
    onAction: () => {
      worker.postMessage({ type: 'SKIP_WAITING' });
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js')
        .then((registration) => {
          if (registration.waiting) {
            promptServiceWorkerUpdate(registration.waiting);
          }

          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                promptServiceWorkerUpdate(newWorker);
              }
            });
          });
        })
        .catch((err) => {
          console.warn('Не вдалося зареєструвати Service Worker:', err);
        });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swRefreshing) return;
        swRefreshing = true;
        window.location.reload();
      });
    });
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    const btn = document.getElementById('installBtn');
    if (btn) btn.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    const btn = document.getElementById('installBtn');
    if (btn) btn.hidden = true;
    showToast('Додаток встановлено');
  });
}

function requestPersistentStorage() {
  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => {});
  }
}

function getInitialTabFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab && ['input', 'history', 'debts', 'budget', 'report'].includes(tab)) {
      return tab;
    }
  } catch (_err) {
    // Ігноруємо помилки URLSearchParams
  }
  return 'input';
}

async function bootstrap() {
  registerServiceWorker();
  requestPersistentStorage();
  initLockScreen();
  bindEvents();

  document.getElementById('expenseDate').value = getLocalTodayISO();
  document.getElementById('historyMonthInput').value = state.historyMonth;
  document.getElementById('budgetMonthInput').value = state.budgetMonth;
  document.getElementById('reportMonthInput').value = state.reportMonth;

  try {
    await ExpenseDB.init();
    await reloadAllData();

    const initialTab = getInitialTabFromUrl();
    if (initialTab !== 'input') {
      switchTab(initialTab);
    }

    const sec = state.settings.securityConfig;
    if (sec && sec.pinHash) {
      await lockApp(sec, {
        tryBio: Boolean(sec.credentialId),
        onUnlock: () => {
          state.isUnlocked = true;
        }
      });
    } else {
      state.isUnlocked = true;
      document.documentElement.removeAttribute('data-locked');
    }
  } catch (err) {
    console.error('Помилка ініціалізації додатку:', err);
    showToast('Помилка відкриття локальної бази даних.');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
