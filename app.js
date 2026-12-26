/**
 * Основний модуль-координатор PWA-додатку «Витрати» (ES-модулі, Local-first).
 */
import ExpenseDB from './js/db.js';
import { HISTORY_PAGE_SIZE } from './js/constants.js';
import {
  getLocalTodayISO,
  getLocalDateWithOffset,
  shiftMonthISO,
  formatMoney,
  debounce
} from './js/utils.js';
import { state, getCategoryById } from './js/state.js';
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
  bindToastEvents
} from './js/ui.js';
import {
  renderInputTab,
  renderSplitPanel,
  renderCategoryAndSubcategory,
  renderWallets,
  renderQuickDates,
  renderPopularTags,
  renderInputBudgetBar,
  enterSplitMode,
  exitSplitMode,
  addSplitPart,
  removeSplitPart,
  getActiveSplitPartIndexForCategory,
  handleTogglePopularTag,
  handleKeypadPress,
  handleFillRemainder,
  resetInputForm,
  startEditingExpense,
  duplicateExpenseToForm,
  handleSaveExpense
} from './js/views/input.js';
import { renderHistoryTab } from './js/views/history.js';
import {
  renderReportTab,
  handleExportCsv,
  handleExportJson,
  handleImportFileSelected,
  executeImport
} from './js/views/report.js';
import { renderSettingsModal } from './js/views/settings.js';

let swRefreshing = false;

/* ==================== ТЕМА ТА НАВІГАЦІЯ ==================== */

async function setTheme(themeSetting) {
  state.settings.theme = themeSetting;
  applyTheme(themeSetting);
  await ExpenseDB.saveSetting('theme', themeSetting);
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.tab-view').forEach((section) => {
    const match = section.id === `view-${tabName}`;
    section.hidden = !match;
    section.classList.toggle('is-active', match);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const match = btn.dataset.tab === tabName;
    btn.classList.toggle('is-active', match);
    if (match) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  if (tabName === 'input') renderInputBudgetBar();
  if (tabName === 'history') renderHistoryTab();
  if (tabName === 'report') renderReportTab();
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

  applyTheme(settings.theme);
  renderInputTab();
  renderHistoryTab();
  renderReportTab();
}

/* ==================== ВИДАЛЕННЯ З UNDO ==================== */

function promptDeleteExpense(id, triggerEl) {
  const exp = state.expenses.find((e) => e.id === id);
  if (!exp) return;

  const summaryLabel = exp.isSplit
    ? `Спліт чека (${formatMoney(exp.amountCents)}) за ${exp.date}`
    : `${(exp.items[0] && exp.items[0].categoryName) || 'Інше'} — ${formatMoney(exp.amountCents)} (${exp.date})`;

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
        renderInputBudgetBar();
        renderPopularTags();
        renderHistoryTab();
        renderReportTab();

        showToast('Запис видалено', {
          duration: 5000,
          actionLabel: 'Повернути',
          onAction: async () => {
            await ExpenseDB.saveExpense(snapshot);
            state.expenses = await ExpenseDB.getAllExpenses();
            renderInputBudgetBar();
            renderPopularTags();
            renderHistoryTab();
            renderReportTab();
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

async function handleBudgetSave() {
  const input = document.getElementById('monthlyBudgetInput');
  if (!input) return;
  const raw = input.value.trim().replace(',', '.');
  let cents = 0;

  if (raw !== '') {
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) {
      showToast('Вкажіть коректну суму бюджету.');
      return;
    }
    cents = Math.round(val * 100);
  }

  state.settings.monthlyBudgetCents = cents;
  await ExpenseDB.saveSetting('monthlyBudgetCents', cents);
  renderSettingsModal();
  renderInputBudgetBar();
  renderReportTab();
  showToast(cents > 0 ? `Бюджет збережено: ${formatMoney(cents)}` : 'Ліміт бюджету вимкнено');
}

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
  renderWallets();
  showToast('Рахунок додано');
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
  } catch (_err) {
    showToast('Не вдалося змінити порядок категорій.');
  }
}

/* ==================== ОБРОБНИКИ ПОДІЙ ==================== */

function bindEvents() {
  bindToastEvents();

  // Навігація по нижній панелі
  document.querySelector('.bottom-nav').addEventListener('click', (event) => {
    const btn = event.target.closest('.nav-btn');
    if (!btn) return;
    switchTab(btn.dataset.tab);
  });

  // Кнопка швидкого перемикання теми в хедері
  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    const currentResolved = getResolvedTheme(state.settings.theme);
    setTheme(currentResolved === 'dark' ? 'light' : 'dark');
  });

  // Відкриття налаштувань
  document.getElementById('settingsBtn').addEventListener('click', (event) => {
    state.editingWalletIndex = null;
    renderSettingsModal();
    openModal('settingsModal', event.currentTarget);
  });

  // Встановлення PWA (якщо доступно)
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

  // Оновлення підсвітки швидкої дати та популярних тегів
  document.getElementById('expenseDate').addEventListener('change', renderQuickDates);
  document.getElementById('expenseComment').addEventListener('input', renderPopularTags);

  // Глобальна клавіатура: спочатку модальні вікна (Escape + Tab trap), потім калькулятор
  document.addEventListener('keydown', (event) => {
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
    if (/^\d$/.test(k) || k === '+' || k === '-' || k === '.') {
      event.preventDefault();
      handleKeypadPress(k);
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

  // Керування сплітом та формою
  document.getElementById('splitToggleBtn').addEventListener('click', enterSplitMode);
  document.getElementById('splitExitBtn').addEventListener('click', exitSplitMode);
  document.getElementById('fillRemainderBtn').addEventListener('click', handleFillRemainder);
  document.getElementById('cancelEditBtn').addEventListener('click', resetInputForm);
  document.getElementById('addSplitPartBtn').addEventListener('click', addSplitPart);
  document.getElementById('saveExpenseBtn').addEventListener('click', () => {
    handleSaveExpense(() => {
      renderHistoryTab();
      renderReportTab();
    });
  });

  // Пошук і фільтри історії (з debounce 150 мс)
  const debouncedHistorySearch = debounce((val) => {
    state.historyQuery = val;
    state.historyVisibleLimit = HISTORY_PAGE_SIZE;
    renderHistoryTab();
  }, 150);

  document.getElementById('historySearchInput').addEventListener('input', (event) => {
    const val = event.target.value;
    const clearBtn = document.getElementById('historySearchClearBtn');
    if (clearBtn) clearBtn.hidden = !val;
    debouncedHistorySearch(val);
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

  // Фільтр місяця звіту
  document.getElementById('reportMonthInput').addEventListener('change', (event) => {
    if (event.target.value) {
      state.reportMonth = event.target.value;
      renderReportTab();
    }
  });

  // Експорт та імпорт
  document.getElementById('exportCsvBtn').addEventListener('click', handleExportCsv);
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

  // Підтвердження дій та імпорту
  document.getElementById('confirmDeleteBtn').addEventListener('click', runPendingConfirm);
  document.getElementById('importMergeBtn').addEventListener('click', () => executeImport('merge', reloadAllData));
  document.getElementById('importReplaceBtn').addEventListener('click', () => executeImport('replace', reloadAllData));

  // Налаштування: бюджет і додавання елементів через форми (підтримка Enter)
  document.getElementById('budgetForm').addEventListener('submit', (event) => {
    event.preventDefault();
    handleBudgetSave();
  });
  document.getElementById('clearBudgetBtn').addEventListener('click', async () => {
    state.settings.monthlyBudgetCents = 0;
    await ExpenseDB.saveSetting('monthlyBudgetCents', 0);
    renderSettingsModal();
    renderInputBudgetBar();
    renderReportTab();
    showToast('Ліміт бюджету вимкнено');
  });

  document.getElementById('toggleWalletsBtn').addEventListener('click', async () => {
    state.settings.walletsEnabled = !state.settings.walletsEnabled;
    await ExpenseDB.saveSetting('walletsEnabled', state.settings.walletsEnabled);
    renderSettingsModal();
    renderWallets();
    renderReportTab();
  });

  document.getElementById('addWalletForm').addEventListener('submit', (event) => {
    event.preventDefault();
    handleAddWallet();
  });

  document.getElementById('addCategoryForm').addEventListener('submit', (event) => {
    event.preventDefault();
    handleAddCategory();
  });

  // Делегована обробка submit для динамічних форм у налаштуваннях
  document.body.addEventListener('submit', handleDelegatedSubmit);

  // Єдиний делегований обробник кліків по data-action
  document.body.addEventListener('click', handleDelegatedAction);

  // Реакція на зміну системної теми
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
    case 'save-wallet-rename': {
      const idx = Number(form.dataset.index);
      const input = document.getElementById(`editWalletInput_${idx}`);
      const newName = input ? input.value.trim() : '';
      if (!newName) return;
      try {
        const res = await ExpenseDB.renameWallet(idx, newName);
        if (state.selectedWallet === res.oldName) state.selectedWallet = res.newName;
        state.editingWalletIndex = null;
        await reloadAllData();
        renderSettingsModal();
        showToast('Рахунок оновлено');
      } catch (err) {
        showToast(err && err.message ? err.message : 'Помилка перейменування рахунку.');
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

    case 'go-to-report':
      switchTab('report');
      return;

    case 'set-quick-date': {
      const offset = Number(el.dataset.offset) || 0;
      const dateInput = document.getElementById('expenseDate');
      if (dateInput) dateInput.value = getLocalDateWithOffset(offset);
      renderQuickDates();
      return;
    }

    case 'toggle-popular-tag':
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
      }
      renderCategoryAndSubcategory();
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
      return;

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
      renderHistoryTab();
      showToast(`Фільтр: ${tag}`);
      return;
    }

    case 'report-prev-month':
      state.reportMonth = shiftMonthISO(state.reportMonth, -1);
      renderReportTab();
      return;

    case 'report-next-month':
      state.reportMonth = shiftMonthISO(state.reportMonth, 1);
      renderReportTab();
      return;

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
      state.historyMonth = state.reportMonth;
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
        description: 'Існуючі витрати збережуть свою назву рахунку в історії.',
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
          renderWallets();

          showToast(`Рахунок «${removed}» видалено`, {
            duration: 5000,
            actionLabel: 'Повернути',
            onAction: async () => {
              state.settings.wallets = prevWallets;
              state.settings.defaultWallet = prevDefault;
              await ExpenseDB.saveSetting('wallets', prevWallets);
              await ExpenseDB.saveSetting('defaultWallet', prevDefault);
              renderSettingsModal();
              renderWallets();
              showToast('Рахунок відновлено');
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

async function bootstrap() {
  registerServiceWorker();
  requestPersistentStorage();
  bindEvents();

  document.getElementById('expenseDate').value = getLocalTodayISO();
  document.getElementById('historyMonthInput').value = state.historyMonth;
  document.getElementById('reportMonthInput').value = state.reportMonth;

  try {
    await ExpenseDB.init();
    await reloadAllData();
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
