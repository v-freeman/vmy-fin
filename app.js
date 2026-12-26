/**
 * Основний модуль логіки PWA-додатку «Витрати» (Vanilla JS, Local-first).
 * Відповідає за калькулятор з арифметикою (+/−), режим «Спліт чека»,
 * історію витрат, аналітичний звіт, експорт/імпорт та налаштування.
 */
(function () {
  'use strict';

  /* ==================== КОНСТАНТИ ТА УКРАЇНСЬКІ НАЗВИ ==================== */
  const MONTHS_NOMINATIVE = [
    'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
    'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
  ];

  const MONTHS_GENITIVE = [
    'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
    'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'
  ];

  const MAX_SPLIT_PARTS = 3;
  const MIN_SPLIT_PARTS = 2;

  /* ==================== СТАН ДОДАТКУ ==================== */
  const state = {
    activeTab: 'input',
    expenses: [],
    categories: [],
    settings: {
      theme: 'light',
      walletsEnabled: true,
      wallets: ['Картка', 'Готівка'],
      defaultWallet: 'Картка'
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

    // Звіт
    reportMonth: getLocalMonthISO(),
    openReportCategories: new Set(),

    // Модальні вікна / налаштування
    pendingDeleteId: null,
    pendingImportPayload: null,
    openSettingsCatId: null,
    editingWalletIndex: null,

    // PWA встановлення
    deferredInstallPrompt: null,
    toastTimer: null
  };

  /* ==================== ДОПОМІЖНІ ФУНКЦІЇ ==================== */

  /** Екранує текст перед вставкою в HTML (захист від XSS) */
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Повертає локальну дату у форматі YYYY-MM-DD (без зміщення UTC) */
  function getLocalTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /** Повертає локальний місяць у форматі YYYY-MM */
  function getLocalMonthISO(dateObj) {
    const d = dateObj || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  /** Зміщує YYYY-MM на delta місяців */
  function shiftMonthISO(monthIso, delta) {
    const parts = monthIso.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1 + delta, 1);
    return getLocalMonthISO(d);
  }

  /** Форматує YYYY-MM у вигляд «Грудень 2026» */
  function formatMonthLabel(monthIso) {
    const match = /^(\d{4})-(\d{2})$/.exec(monthIso || '');
    if (!match) return monthIso || '';
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex < 0 || monthIndex > 11) return monthIso;
    return `${MONTHS_NOMINATIVE[monthIndex]} ${year}`;
  }

  /** Форматує дату YYYY-MM-DD для заголовка дня в історії */
  function formatDayHeading(dateIso) {
    const today = getLocalTodayISO();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso || '');
    if (!match) return dateIso || '';
    const year = Number(match[1]);
    const monthIdx = Number(match[2]) - 1;
    const day = Number(match[3]);
    const base = `${day} ${MONTHS_GENITIVE[monthIdx] || ''}`;

    if (dateIso === today) return `Сьогодні, ${base}`;
    if (dateIso === yesterday) return `Вчора, ${base}`;
    const currentYear = new Date().getFullYear();
    return year === currentYear ? base : `${base} ${year}`;
  }

  /** Форматує копійки у зручний грошовий рядок без зайвих нулів */
  function formatMoney(cents, withSymbol) {
    const safeCents = Math.round(Number(cents) || 0);
    const sign = safeCents < 0 ? '−' : '';
    const abs = Math.abs(safeCents);
    const uah = Math.floor(abs / 100);
    const kop = abs % 100;
    const intPart = uah.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
    const numStr = kop === 0 ? intPart : `${intPart}.${String(kop).padStart(2, '0')}`;
    return withSymbol === false ? `${sign}${numStr}` : `${sign}${numStr} ₴`;
  }

  /** Перетворює копійки в числовий рядок для редактора виразу */
  function centsToExpr(cents) {
    const safe = Math.max(0, Math.round(Number(cents) || 0));
    if (safe === 0) return '0';
    if (safe % 100 === 0) return String(safe / 100);
    return (safe / 100).toFixed(2).replace(/0+$/, '');
  }

  /** Відображає вираз із пробілами навколо + та − */
  function formatExpressionDisplay(expr) {
    const raw = String(expr || '0');
    return raw.replace(/([+-])/g, (op, _p, offset) => {
      if (offset === 0) return op === '-' ? '−' : '';
      return op === '-' ? ' − ' : ' + ';
    });
  }

  /** Підсвічує #теги у коментарі без використання небеспечного HTML */
  function formatCommentHtml(comment) {
    const safe = escapeHtml(comment);
    return safe.replace(/(^|\s)(#[\p{L}\p{N}_-]+)/gu, '$1<span class="tag">$2</span>');
  }

  /** Повертає об'єкт категорії за її id */
  function getCategoryById(id) {
    return state.categories.find((c) => c.id === id) || null;
  }

  /** Показує коротке toast-повідомлення */
  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toast.hidden = true;
      state.toastTimer = null;
    }, 2600);
  }

  /** Завантажує файл у браузері через Blob */
  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ==================== ПАРСЕР АРИФМЕТИКИ (БЕЗ eval) ==================== */

  /**
   * Безпечно обчислює вираз із операторами + та − у цілих копійках.
   * Наприклад: "45+120+35" -> { totalCents: 20000, hasOperator: true, isValid: true }.
   * Якщо вираз закінчується оператором (напр. "45+120+"), ігнорує хвостовий оператор.
   */
  function evaluateExpression(rawExpr) {
    const normalized = String(rawExpr || '')
      .replace(/\s+/g, '')
      .replace(/,/g, '.')
      .replace(/−/g, '-');

    if (!normalized || normalized === '-') {
      return { expression: '0', totalCents: 0, isValid: true, hasOperator: false };
    }

    // Видаляємо хвостові оператори лише для попереднього підрахунку
    const stripped = normalized.replace(/[+-]+$/, '');
    if (!stripped) {
      return { expression: normalized, totalCents: 0, isValid: true, hasOperator: false };
    }

    // Розбиваємо на токени зі знаком: [+-]?\d*(\.\d*)?
    const tokens = stripped.match(/[+-]?(\d+\.?\d*|\.\d+)/g);
    if (!tokens || tokens.join('') !== stripped) {
      return { expression: normalized, totalCents: 0, isValid: false, hasOperator: /[+-]/.test(stripped.slice(1)) };
    }

    let totalCents = 0;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const num = Number(token);
      if (!Number.isFinite(num)) {
        return { expression: normalized, totalCents: 0, isValid: false, hasOperator: true };
      }
      totalCents += Math.round(num * 100);
    }

    const hasOperator = /[+-]/.test(stripped.slice(1)) || /[+-]$/.test(normalized);
    return {
      expression: normalized,
      totalCents,
      isValid: true,
      hasOperator
    };
  }

  /** Застосовує натискання клавіші калькулятора до поточного рядка виразу */
  function applyKeypadKey(currentExpr, key) {
    let expr = String(currentExpr || '0');

    if (key === 'clear') return '0';

    if (key === 'backspace') {
      if (expr.length <= 1) return '0';
      const next = expr.slice(0, -1);
      return next === '' || next === '-' ? '0' : next;
    }

    if (key === '=') {
      const result = evaluateExpression(expr);
      if (!result.isValid) return expr;
      return result.totalCents <= 0 ? '0' : centsToExpr(result.totalCents);
    }

    if (key === '+' || key === '-') {
      if (expr === '0' && key === '+') return '0';
      if (expr === '0' && key === '-') return '0';
      // Якщо останній символ уже оператор — замінюємо його
      if (/[+-]$/.test(expr)) {
        return expr.slice(0, -1) + key;
      }
      // Прибираємо висячу крапку перед оператором
      if (expr.endsWith('.')) {
        expr = expr.slice(0, -1);
      }
      return expr + key;
    }

    if (key === '.') {
      const parts = expr.split(/[+-]/);
      const lastTerm = parts[parts.length - 1];
      if (lastTerm.includes('.')) return expr;
      if (lastTerm === '' || /[+-]$/.test(expr)) {
        return expr + '0.';
      }
      return expr + '.';
    }

    // Цифри 0–9
    if (/^\d$/.test(key)) {
      const match = /([^+-]*)$/.exec(expr);
      const lastTerm = match ? match[1] : expr;

      // Обмеження до 2 цифр після крапки
      const dotIdx = lastTerm.indexOf('.');
      if (dotIdx !== -1 && lastTerm.length - dotIdx > 2) {
        return expr;
      }

      // Обмеження довжини одного числа до 9 цілих цифр
      if (dotIdx === -1 && lastTerm.length >= 9) {
        return expr;
      }

      if (expr === '0') {
        return key;
      }

      if (lastTerm === '0' && /[+-]0$/.test(expr)) {
        return expr.slice(0, -1) + key;
      }

      return expr + key;
    }

    return expr;
  }

  /* ==================== ТЕМА ==================== */

  function getResolvedTheme(themeSetting) {
    if (themeSetting === 'dark') return 'dark';
    if (themeSetting === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return 'light';
  }

  function applyTheme(themeSetting) {
    const resolved = getResolvedTheme(themeSetting);
    document.documentElement.setAttribute('data-theme', resolved);

    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#0a0a0a' : '#ffffff');
    }

    const toggleIcon = document.getElementById('themeToggleIcon');
    if (toggleIcon) {
      toggleIcon.textContent = resolved === 'dark' ? '☀' : '☾';
    }

    document.querySelectorAll('#themeSegmented .seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.theme === themeSetting);
    });
  }

  async function setTheme(themeSetting) {
    state.settings.theme = themeSetting;
    applyTheme(themeSetting);
    await window.ExpenseDB.saveSetting('theme', themeSetting);
  }

  /* ==================== СПЛІТ-ДОПОМІЖНІ ==================== */

  function createEmptySplitPart() {
    return {
      uid: window.ExpenseDB.generateId('sp'),
      expr: '0',
      categoryId: null,
      subcategory: ''
    };
  }

  function getSplitSummary() {
    const totalEval = evaluateExpression(state.splitTotalExpr);
    const totalCents = Math.max(0, totalEval.totalCents);
    let partsSumCents = 0;
    const partEvals = state.splitParts.map((part) => {
      const ev = evaluateExpression(part.expr);
      partsSumCents += Math.max(0, ev.totalCents);
      return ev;
    });
    return {
      totalEval,
      totalCents,
      partEvals,
      partsSumCents,
      remainderCents: totalCents - partsSumCents
    };
  }

  function enterSplitMode() {
    const currentEval = evaluateExpression(state.expression);
    state.isSplit = true;
    state.splitTotalExpr = currentEval.totalCents > 0 ? centsToExpr(currentEval.totalCents) : '0';

    const first = createEmptySplitPart();
    first.categoryId = state.selectedCategoryId;
    first.subcategory = state.selectedSubcategory;
    const second = createEmptySplitPart();

    state.splitParts = [first, second];
    state.splitTarget = currentEval.totalCents > 0 ? 0 : 'total';
    renderInputTab();
  }

  function exitSplitMode() {
    const summary = getSplitSummary();
    state.isSplit = false;
    state.expression = summary.totalCents > 0 ? centsToExpr(summary.totalCents) : '0';
    if (state.splitParts[0] && state.splitParts[0].categoryId) {
      state.selectedCategoryId = state.splitParts[0].categoryId;
      state.selectedSubcategory = state.splitParts[0].subcategory || '';
    }
    state.splitParts = [];
    state.splitTarget = 'total';
    renderInputTab();
  }

  /** Повертає активну частину спліту для прив'язки категорії */
  function getActiveSplitPartIndexForCategory() {
    if (typeof state.splitTarget === 'number' && state.splitParts[state.splitTarget]) {
      return state.splitTarget;
    }
    const unassignedIdx = state.splitParts.findIndex((p) => !p.categoryId);
    return unassignedIdx !== -1 ? unassignedIdx : 0;
  }

  /* ==================== РЕНДЕР: ВКЛАДКА «ВВІД» ==================== */

  function renderInputTab() {
    const editBanner = document.getElementById('editBanner');
    const singleAmountBox = document.getElementById('singleAmountBox');
    const splitContainer = document.getElementById('splitContainer');
    const splitToggleBtn = document.getElementById('splitToggleBtn');
    const saveBtn = document.getElementById('saveExpenseBtn');

    editBanner.hidden = !state.editingId;
    saveBtn.textContent = state.editingId ? 'Оновити запис' : 'Зберегти';

    singleAmountBox.hidden = state.isSplit;
    splitContainer.hidden = !state.isSplit;
    splitToggleBtn.setAttribute('aria-pressed', state.isSplit ? 'true' : 'false');

    if (!state.isSplit) {
      const ev = evaluateExpression(state.expression);
      document.getElementById('amountExpression').textContent = formatExpressionDisplay(state.expression);
      const previewEl = document.getElementById('amountPreview');
      if (ev.hasOperator && ev.isValid) {
        previewEl.textContent = `= ${formatMoney(ev.totalCents)}`;
        previewEl.hidden = false;
      } else {
        previewEl.hidden = true;
      }
    } else {
      renderSplitPanel();
    }

    renderCategoryAndSubcategory();
    renderWallets();
  }

  function renderSplitPanel() {
    const summary = getSplitSummary();
    const totalTargetEl = document.getElementById('splitTotalTarget');
    totalTargetEl.classList.toggle('is-active', state.splitTarget === 'total');

    document.getElementById('splitTotalValue').textContent =
      `${formatExpressionDisplay(state.splitTotalExpr)} ₴`;

    const totalPreview = document.getElementById('splitTotalPreview');
    if (summary.totalEval.hasOperator && summary.totalEval.isValid) {
      totalPreview.textContent = `= ${formatMoney(summary.totalEval.totalCents)}`;
      totalPreview.hidden = false;
    } else {
      totalPreview.hidden = true;
    }

    const listEl = document.getElementById('splitPartsList');
    const canRemove = state.splitParts.length > MIN_SPLIT_PARTS;
    listEl.innerHTML = state.splitParts
      .map((part, idx) => {
        const cat = getCategoryById(part.categoryId);
        const catText = cat
          ? (part.subcategory ? `${cat.name} · ${part.subcategory}` : cat.name)
          : 'Оберіть категорію';
        const ev = summary.partEvals[idx];
        const previewHtml = ev.hasOperator && ev.isValid
          ? `<span>= ${escapeHtml(formatMoney(ev.totalCents))}</span>`
          : '';
        const isActive = state.splitTarget === idx;
        return `
          <div class="split-part-row">
            <button
              type="button"
              class="split-part-card ${isActive ? 'is-active' : ''}"
              data-action="select-split-target"
              data-target="${idx}"
            >
              <span class="split-part-card__top">
                <span class="split-part-card__title">Частина ${idx + 1}</span>
                <span class="split-part-card__amount">${escapeHtml(formatExpressionDisplay(part.expr))} ₴</span>
              </span>
              <span class="split-part-card__meta">
                <span>${escapeHtml(catText)}</span>
                ${previewHtml}
              </span>
            </button>
            ${canRemove
              ? `<button type="button" class="split-part-remove" data-action="remove-split-part" data-index="${idx}" aria-label="Видалити частину ${idx + 1}">✕</button>`
              : ''}
          </div>
        `;
      })
      .join('');

    const addPartBtn = document.getElementById('addSplitPartBtn');
    addPartBtn.hidden = state.splitParts.length >= MAX_SPLIT_PARTS;

    const remBar = document.getElementById('splitRemainderBar');
    const remText = document.getElementById('splitRemainderText');
    const fillBtn = document.getElementById('fillRemainderBtn');

    remBar.classList.remove('is-ok', 'is-error');
    if (summary.totalCents === 0) {
      remText.textContent = 'Вкажіть загальну суму чека';
      fillBtn.hidden = true;
    } else if (summary.remainderCents === 0) {
      remText.textContent = 'Залишок: 0 ₴ — розподілено повністю ✓';
      remBar.classList.add('is-ok');
      fillBtn.hidden = true;
    } else if (summary.remainderCents > 0) {
      remText.textContent = `Залишок до розподілу: ${formatMoney(summary.remainderCents)}`;
      fillBtn.hidden = false;
    } else {
      remText.textContent = `Перевищення суми чека: ${formatMoney(summary.remainderCents)}`;
      remBar.classList.add('is-error');
      fillBtn.hidden = true;
    }
  }

  function renderCategoryAndSubcategory() {
    const labelEl = document.getElementById('categorySectionLabel');
    const hintEl = document.getElementById('splitActiveHint');

    let activeCategoryId = state.selectedCategoryId;
    let activeSubcategory = state.selectedSubcategory;

    if (state.isSplit) {
      const partIdx = getActiveSplitPartIndexForCategory();
      const part = state.splitParts[partIdx];
      activeCategoryId = part ? part.categoryId : null;
      activeSubcategory = part ? part.subcategory : '';
      labelEl.textContent = `Категорія (Частина ${partIdx + 1})`;
      hintEl.textContent = 'Прив\'язка до активної частини';
      hintEl.hidden = false;
    } else {
      labelEl.textContent = 'Категорія';
      hintEl.hidden = true;
    }

    const gridEl = document.getElementById('categoryGrid');
    gridEl.innerHTML = state.categories
      .map((cat) => {
        const selected = cat.id === activeCategoryId;
        return `
          <button
            type="button"
            class="tile-btn ${selected ? 'is-selected' : ''}"
            data-action="select-category"
            data-id="${escapeHtml(cat.id)}"
            aria-pressed="${selected ? 'true' : 'false'}"
          >${escapeHtml(cat.name)}</button>
        `;
      })
      .join('');

    const subSection = document.getElementById('subcategorySection');
    const subGrid = document.getElementById('subcategoryGrid');
    const selectedCat = getCategoryById(activeCategoryId);

    if (selectedCat && selectedCat.subcategories && selectedCat.subcategories.length > 0) {
      subSection.hidden = false;
      subGrid.innerHTML = selectedCat.subcategories
        .map((sub) => {
          const selected = sub === activeSubcategory;
          return `
            <button
              type="button"
              class="chip-btn ${selected ? 'is-selected' : ''}"
              data-action="select-subcategory"
              data-name="${escapeHtml(sub)}"
              aria-pressed="${selected ? 'true' : 'false'}"
            >${escapeHtml(sub)}</button>
          `;
        })
        .join('');
    } else {
      subSection.hidden = true;
      subGrid.innerHTML = '';
    }
  }

  function renderWallets() {
    const section = document.getElementById('walletSection');
    const grid = document.getElementById('walletGrid');
    if (!state.settings.walletsEnabled) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    const wallets = state.settings.wallets || [];
    if (!wallets.includes(state.selectedWallet)) {
      state.selectedWallet = wallets[0] || '';
    }

    grid.innerHTML = wallets
      .map((wallet) => {
        const selected = wallet === state.selectedWallet;
        return `
          <button
            type="button"
            class="tile-btn ${selected ? 'is-selected' : ''}"
            data-action="select-wallet"
            data-name="${escapeHtml(wallet)}"
            aria-pressed="${selected ? 'true' : 'false'}"
          >${escapeHtml(wallet)}</button>
        `;
      })
      .join('');
  }

  /** Скидає форму вводу після збереження або скасування редагування */
  function resetInputForm() {
    state.editingId = null;
    state.editingCreatedAt = null;
    state.expression = '0';
    state.isSplit = false;
    state.splitTotalExpr = '0';
    state.splitParts = [];
    state.splitTarget = 'total';
    state.selectedSubcategory = '';
    state.selectedWallet = state.settings.defaultWallet || (state.settings.wallets[0] || '');

    document.getElementById('expenseDate').value = getLocalTodayISO();
    document.getElementById('expenseComment').value = '';
    renderInputTab();
  }

  /* ==================== ЗБЕРЕЖЕННЯ / РЕДАГУВАННЯ ==================== */

  async function handleSaveExpense() {
    const dateVal = document.getElementById('expenseDate').value || getLocalTodayISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      showToast('Оберіть коректну дату.');
      return;
    }

    const comment = document.getElementById('expenseComment').value.trim();
    const wallet = state.settings.walletsEnabled ? (state.selectedWallet || '') : '';
    let items = [];

    if (!state.isSplit) {
      const ev = evaluateExpression(state.expression);
      if (!ev.isValid || ev.totalCents <= 0) {
        showToast('Введіть суму більше 0.');
        return;
      }
      const cat = getCategoryById(state.selectedCategoryId);
      if (!cat) {
        showToast('Оберіть категорію.');
        return;
      }
      items = [
        {
          categoryId: cat.id,
          categoryName: cat.name,
          subcategory: state.selectedSubcategory || '',
          amountCents: ev.totalCents,
          amount: ev.totalCents / 100
        }
      ];
    } else {
      const summary = getSplitSummary();
      if (summary.totalCents <= 0) {
        showToast('Вкажіть загальну суму чека.');
        return;
      }
      if (summary.remainderCents !== 0) {
        showToast('Залишок має дорівнювати 0 ₴.');
        return;
      }
      for (let i = 0; i < state.splitParts.length; i++) {
        const part = state.splitParts[i];
        const partCents = summary.partEvals[i].totalCents;
        if (partCents <= 0) {
          showToast(`Вкажіть суму для частини ${i + 1}.`);
          return;
        }
        const cat = getCategoryById(part.categoryId);
        if (!cat) {
          showToast(`Оберіть категорію для частини ${i + 1}.`);
          return;
        }
        items.push({
          categoryId: cat.id,
          categoryName: cat.name,
          subcategory: part.subcategory || '',
          amountCents: partCents,
          amount: partCents / 100
        });
      }
    }

    const totalCents = items.reduce((sum, item) => sum + item.amountCents, 0);
    const now = Date.now();
    const isEditing = Boolean(state.editingId);
    const record = {
      id: isEditing ? state.editingId : window.ExpenseDB.generateId('exp'),
      date: dateVal,
      amountCents: totalCents,
      amount: totalCents / 100,
      isSplit: items.length > 1,
      items,
      wallet,
      comment,
      createdAt: isEditing && state.editingCreatedAt ? state.editingCreatedAt : now,
      updatedAt: now
    };

    try {
      await window.ExpenseDB.saveExpense(record);
      state.expenses = await window.ExpenseDB.getAllExpenses();
      resetInputForm();
      renderHistoryTab();
      renderReportTab();
      showToast(isEditing ? 'Запис оновлено' : `Збережено: ${formatMoney(totalCents)}`);
    } catch (err) {
      showToast(err && err.message ? err.message : 'Не вдалося зберегти запис.');
    }
  }

  function startEditingExpense(id) {
    const exp = state.expenses.find((item) => item.id === id);
    if (!exp) return;

    state.editingId = exp.id;
    state.editingCreatedAt = exp.createdAt;
    document.getElementById('expenseDate').value = exp.date;
    document.getElementById('expenseComment').value = exp.comment || '';
    state.selectedWallet = exp.wallet || state.settings.defaultWallet || (state.settings.wallets[0] || '');

    if (exp.isSplit && Array.isArray(exp.items) && exp.items.length > 1) {
      state.isSplit = true;
      state.splitTotalExpr = centsToExpr(exp.amountCents);
      state.splitParts = exp.items.slice(0, MAX_SPLIT_PARTS).map((item) => {
        const matchedCat =
          getCategoryById(item.categoryId) ||
          state.categories.find((c) => c.name === item.categoryName) ||
          null;
        return {
          uid: window.ExpenseDB.generateId('sp'),
          expr: centsToExpr(item.amountCents),
          categoryId: matchedCat ? matchedCat.id : null,
          subcategory: item.subcategory || ''
        };
      });
      state.splitTarget = 0;
    } else {
      const first = exp.items && exp.items[0] ? exp.items[0] : null;
      const matchedCat = first
        ? (getCategoryById(first.categoryId) || state.categories.find((c) => c.name === first.categoryName) || null)
        : null;
      state.isSplit = false;
      state.splitParts = [];
      state.expression = centsToExpr(exp.amountCents);
      state.selectedCategoryId = matchedCat ? matchedCat.id : (state.categories[0] ? state.categories[0].id : null);
      state.selectedSubcategory = first ? (first.subcategory || '') : '';
    }

    switchTab('input');
    renderInputTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ==================== ВКЛАДКА «ІСТОРІЯ» ==================== */

  function getFilteredHistoryExpenses() {
    const query = state.historyQuery.trim().toLowerCase();
    return state.expenses.filter((exp) => {
      if (!state.historyAllMonths && !exp.date.startsWith(state.historyMonth)) {
        return false;
      }
      if (!query) return true;

      const haystack = [
        exp.comment || '',
        exp.wallet || '',
        ...(exp.items || []).map((it) => `${it.categoryName} ${it.subcategory || ''}`)
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }

  function renderHistoryTab() {
    const monthLabelEl = document.getElementById('historyMonthLabel');
    const monthInputEl = document.getElementById('historyMonthInput');
    const allBtn = document.getElementById('historyAllMonthsBtn');
    const summaryEl = document.getElementById('historySummary');
    const listEl = document.getElementById('historyList');

    monthInputEl.value = state.historyMonth;
    monthLabelEl.textContent = state.historyAllMonths ? 'Усі місяці' : formatMonthLabel(state.historyMonth);
    allBtn.setAttribute('aria-pressed', state.historyAllMonths ? 'true' : 'false');

    const filtered = getFilteredHistoryExpenses();

    if (filtered.length === 0) {
      summaryEl.hidden = true;
      listEl.innerHTML = `<div class="empty-state">${
        state.historyQuery.trim()
          ? 'За вашим запитом нічого не знайдено.'
          : 'За вибраний період витрат ще немає.'
      }</div>`;
      return;
    }

    const periodTotalCents = filtered.reduce((sum, e) => sum + e.amountCents, 0);
    summaryEl.hidden = false;
    summaryEl.innerHTML = `
      <span>Записів: ${filtered.length}</span>
      <span>Разом: ${escapeHtml(formatMoney(periodTotalCents))}</span>
    `;

    // Групування за днем
    const groups = new Map();
    filtered.forEach((exp) => {
      if (!groups.has(exp.date)) groups.set(exp.date, []);
      groups.get(exp.date).push(exp);
    });

    const html = [];
    groups.forEach((dayItems, dateIso) => {
      const dayTotalCents = dayItems.reduce((sum, e) => sum + e.amountCents, 0);
      const cardsHtml = dayItems.map((exp) => renderExpenseCardHtml(exp)).join('');
      html.push(`
        <section class="day-group">
          <div class="day-header">
            <span class="day-header__date">${escapeHtml(formatDayHeading(dateIso))}</span>
            <span class="day-header__total">${escapeHtml(formatMoney(dayTotalCents))}</span>
          </div>
          ${cardsHtml}
        </section>
      `);
    });

    listEl.innerHTML = html.join('');
  }

  function renderExpenseCardHtml(exp) {
    const isSplit = exp.isSplit && exp.items.length > 1;
    let bodyHtml = '';

    if (isSplit) {
      const lines = exp.items
        .map((it) => {
          const title = it.subcategory ? `${it.categoryName} · ${it.subcategory}` : it.categoryName;
          return `
            <div class="split-item-line">
              <span>${escapeHtml(title)}</span>
              <span class="split-item-line__sum">${escapeHtml(formatMoney(it.amountCents))}</span>
            </div>
          `;
        })
        .join('');
      bodyHtml = `
        <div class="expense-card__main">
          <div class="expense-card__info">
            <div class="expense-card__title">Спліт чека</div>
            <div class="expense-card__sub">${exp.items.length} категорії</div>
          </div>
          <div class="expense-card__amount">${escapeHtml(formatMoney(exp.amountCents))}</div>
        </div>
        <div class="split-items-list">${lines}</div>
      `;
    } else {
      const first = exp.items[0] || { categoryName: 'Інше', subcategory: '' };
      bodyHtml = `
        <div class="expense-card__main">
          <div class="expense-card__info">
            <div class="expense-card__title">${escapeHtml(first.categoryName)}</div>
            ${first.subcategory ? `<div class="expense-card__sub">${escapeHtml(first.subcategory)}</div>` : ''}
          </div>
          <div class="expense-card__amount">${escapeHtml(formatMoney(exp.amountCents))}</div>
        </div>
      `;
    }

    const badges = [];
    if (exp.wallet) badges.push(`<span class="badge">${escapeHtml(exp.wallet)}</span>`);
    if (isSplit) badges.push('<span class="badge badge--strong">Спліт</span>');

    return `
      <article class="expense-card" data-id="${escapeHtml(exp.id)}">
        ${bodyHtml}
        ${exp.comment ? `<div class="expense-card__comment">${formatCommentHtml(exp.comment)}</div>` : ''}
        ${badges.length > 0 ? `<div class="expense-card__badges">${badges.join('')}</div>` : ''}
        <div class="expense-card__actions">
          <button type="button" class="btn btn--outline btn--compact" data-action="edit-expense" data-id="${escapeHtml(exp.id)}">Редагувати</button>
          <button type="button" class="btn btn--ghost btn--compact" data-action="delete-expense" data-id="${escapeHtml(exp.id)}">Видалити</button>
        </div>
      </article>
    `;
  }

  function openDeleteModal(id) {
    const exp = state.expenses.find((e) => e.id === id);
    if (!exp) return;
    state.pendingDeleteId = id;
    const summaryLabel = exp.isSplit
      ? `Спліт чека (${formatMoney(exp.amountCents)}) за ${exp.date}`
      : `${(exp.items[0] && exp.items[0].categoryName) || 'Інше'} — ${formatMoney(exp.amountCents)} (${exp.date})`;
    document.getElementById('deleteModalDesc').textContent =
      `${summaryLabel}. Дію неможливо скасувати.`;
    openModal('deleteModal');
  }

  async function confirmDeleteExpense() {
    if (!state.pendingDeleteId) return;
    const idToDelete = state.pendingDeleteId;
    state.pendingDeleteId = null;
    closeModal('deleteModal');
    try {
      await window.ExpenseDB.deleteExpense(idToDelete);
      if (state.editingId === idToDelete) {
        resetInputForm();
      }
      state.expenses = await window.ExpenseDB.getAllExpenses();
      renderHistoryTab();
      renderReportTab();
      showToast('Запис видалено');
    } catch (err) {
      showToast('Помилка видалення запису.');
    }
  }

  /* ==================== ВКЛАДКА «ЗВІТ» ==================== */

  function renderReportTab() {
    document.getElementById('reportMonthInput').value = state.reportMonth;
    document.getElementById('reportMonthLabel').textContent = formatMonthLabel(state.reportMonth);

    const monthExpenses = state.expenses.filter((e) => e.date.startsWith(state.reportMonth));
    const prevMonthIso = shiftMonthISO(state.reportMonth, -1);
    const prevExpenses = state.expenses.filter((e) => e.date.startsWith(prevMonthIso));

    const monthTotalCents = monthExpenses.reduce((sum, e) => sum + e.amountCents, 0);
    const prevTotalCents = prevExpenses.reduce((sum, e) => sum + e.amountCents, 0);
    const receiptCount = monthExpenses.length;
    const avgCents = receiptCount > 0 ? Math.round(monthTotalCents / receiptCount) : 0;

    document.getElementById('reportTotalValue').textContent = formatMoney(monthTotalCents);
    document.getElementById('reportCountMeta').textContent = `Чеків: ${receiptCount}`;
    document.getElementById('reportAvgValue').textContent = formatMoney(avgCents);

    const diffValEl = document.getElementById('reportDiffValue');
    const diffMetaEl = document.getElementById('reportDiffMeta');
    if (prevTotalCents === 0) {
      diffValEl.textContent = '—';
      diffMetaEl.textContent = 'Немає витрат за мин. місяць';
    } else {
      const pct = ((monthTotalCents - prevTotalCents) / prevTotalCents) * 100;
      const absPct = Math.abs(pct).toFixed(1);
      if (monthTotalCents === prevTotalCents) {
        diffValEl.textContent = '0%';
        diffMetaEl.textContent = 'без змін';
      } else if (pct > 0) {
        diffValEl.textContent = `+${absPct}%`;
        diffMetaEl.textContent = `більше (${formatMoney(prevTotalCents)})`;
      } else {
        diffValEl.textContent = `−${absPct}%`;
        diffMetaEl.textContent = `менше (${formatMoney(prevTotalCents)})`;
      }
    }

    // Агрегація по категоріях та підкатегоріях
    const catMap = new Map();
    monthExpenses.forEach((exp) => {
      (exp.items || []).forEach((item) => {
        const key = item.categoryName || 'Інше';
        if (!catMap.has(key)) {
          catMap.set(key, { name: key, totalCents: 0, subcategories: new Map() });
        }
        const entry = catMap.get(key);
        entry.totalCents += item.amountCents;

        const subKey = item.subcategory || 'Без підкатегорії';
        entry.subcategories.set(subKey, (entry.subcategories.get(subKey) || 0) + item.amountCents);
      });
    });

    const catListEl = document.getElementById('reportCategoriesList');
    const sortedCats = Array.from(catMap.values()).sort((a, b) => b.totalCents - a.totalCents);

    if (sortedCats.length === 0) {
      catListEl.innerHTML = '<div class="empty-state">За вибраний місяць ще немає даних для звіту.</div>';
      return;
    }

    catListEl.innerHTML = sortedCats
      .map((cat) => {
        const pct = monthTotalCents > 0 ? (cat.totalCents / monthTotalCents) * 100 : 0;
        const pctText = pct.toFixed(1);
        const isOpen = state.openReportCategories.has(cat.name);

        const subRows = Array.from(cat.subcategories.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([subName, subCents]) => {
            const subPct = cat.totalCents > 0 ? (subCents / cat.totalCents) * 100 : 0;
            return `
              <div class="subcat-row">
                <div class="subcat-row__head">
                  <span>${escapeHtml(subName)}</span>
                  <span class="subcat-row__val">${escapeHtml(formatMoney(subCents))} · ${subPct.toFixed(1)}%</span>
                </div>
                <div class="progress-track progress-track--thin">
                  <div class="progress-fill" style="width:${Math.max(0, Math.min(100, subPct)).toFixed(1)}%"></div>
                </div>
              </div>
            `;
          })
          .join('');

        return `
          <div class="cat-report-card ${isOpen ? 'is-open' : ''}">
            <button
              type="button"
              class="cat-report-btn"
              data-action="toggle-report-cat"
              data-name="${escapeHtml(cat.name)}"
              aria-expanded="${isOpen ? 'true' : 'false'}"
            >
              <span class="cat-report-head">
                <span class="cat-report-name">${escapeHtml(cat.name)}</span>
                <span class="cat-report-stats">
                  ${escapeHtml(formatMoney(cat.totalCents))}<span class="cat-report-pct">${pctText}%</span>
                </span>
              </span>
              <span class="progress-track">
                <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span>
              </span>
            </button>
            ${isOpen ? `<div class="subcat-breakdown">${subRows}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  /* ==================== ЕКСПОРТ CSV / JSON ТА ІМПОРТ ==================== */

  function csvQuote(value) {
    const str = String(value == null ? '' : value);
    return `"${str.replace(/"/g, '""')}"`;
  }

  function handleExportCsv() {
    if (state.expenses.length === 0) {
      showToast('Немає записів для експорту.');
      return;
    }

    const headers = [
      'Дата',
      'ID чека',
      'Категорія',
      'Підкатегорія',
      'Сума (грн)',
      'Рахунок',
      'Коментар',
      'Спліт'
    ];
    const rows = [headers.map(csvQuote).join(',')];

    state.expenses.forEach((exp) => {
      (exp.items || []).forEach((item) => {
        const amountStr = (item.amountCents / 100).toFixed(2);
        rows.push(
          [
            exp.date,
            exp.id,
            item.categoryName,
            item.subcategory || '',
            amountStr,
            exp.wallet || '',
            exp.comment || '',
            exp.isSplit ? 'Так' : 'Ні'
          ]
            .map(csvQuote)
            .join(',')
        );
      });
    });

    // UTF-8 BOM для коректного відображення кирилиці в Excel / Google Sheets
    const csvContent = '\uFEFF' + rows.join('\r\n');
    downloadBlob(csvContent, `vytraty-${getLocalTodayISO()}.csv`, 'text/csv;charset=utf-8');
    showToast('CSV-файл сформовано');
  }

  async function handleExportJson() {
    try {
      const backup = await window.ExpenseDB.exportBackup();
      const jsonText = JSON.stringify(backup, null, 2);
      downloadBlob(jsonText, `vmy-fin-backup-${getLocalTodayISO()}.json`, 'application/json;charset=utf-8');
      showToast('Резервну копію збережено');
    } catch (err) {
      showToast('Не вдалося створити резервну копію.');
    }
  }

  function handleImportFileSelected(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.expenses)) {
          showToast('Некоректний файл резервної копії.');
          return;
        }
        state.pendingImportPayload = parsed;
        const expCount = parsed.expenses.length;
        const catCount = Array.isArray(parsed.categories) ? parsed.categories.length : 0;
        document.getElementById('importModalDesc').textContent =
          `Знайдено записів витрат: ${expCount}` + (catCount > 0 ? `, категорій: ${catCount}` : '') + '. Оберіть спосіб імпорту:';
        openModal('importModal');
      } catch (err) {
        showToast('Помилка читання JSON-файлу.');
      }
    };
    reader.onerror = () => showToast('Не вдалося прочитати файл.');
    reader.readAsText(file, 'utf-8');
  }

  async function executeImport(mode) {
    if (!state.pendingImportPayload) return;
    const payload = state.pendingImportPayload;
    state.pendingImportPayload = null;
    closeModal('importModal');

    try {
      const result = await window.ExpenseDB.importBackup(payload, mode);
      await reloadAllData();
      showToast(`Імпортовано записів: ${result.expensesCount}`);
    } catch (err) {
      showToast(err && err.message ? err.message : 'Помилка імпорту.');
    }
  }

  /* ==================== НАЛАШТУВАННЯ ==================== */

  function renderSettingsModal() {
    applyTheme(state.settings.theme);

    const toggleBtn = document.getElementById('toggleWalletsBtn');
    const walletsArea = document.getElementById('settingsWalletsArea');
    toggleBtn.setAttribute('aria-pressed', state.settings.walletsEnabled ? 'true' : 'false');
    toggleBtn.textContent = state.settings.walletsEnabled ? 'Увімкнено' : 'Вимкнено';
    walletsArea.hidden = !state.settings.walletsEnabled;

    // Список гаманців
    const walletListEl = document.getElementById('settingsWalletsList');
    walletListEl.innerHTML = state.settings.wallets
      .map((wallet, idx) => {
        const isEditing = state.editingWalletIndex === idx;
        if (isEditing) {
          return `
            <div class="manage-item">
              <div class="manage-item__row">
                <input
                  type="text"
                  class="text-input"
                  id="editWalletInput_${idx}"
                  value="${escapeHtml(wallet)}"
                  maxlength="40"
                  aria-label="Нова назва рахунку"
                >
                <button type="button" class="btn btn--solid btn--compact" data-action="save-wallet-rename" data-index="${idx}">OK</button>
                <button type="button" class="btn btn--ghost btn--compact" data-action="cancel-wallet-rename">✕</button>
              </div>
            </div>
          `;
        }
        return `
          <div class="manage-item">
            <div class="manage-item__row">
              <span class="manage-item__title-btn">${escapeHtml(wallet)}</span>
              <button type="button" class="btn btn--outline btn--compact" data-action="start-wallet-rename" data-index="${idx}">Змінити</button>
              <button type="button" class="icon-btn" data-action="delete-wallet" data-index="${idx}" aria-label="Видалити рахунок ${escapeHtml(wallet)}">✕</button>
            </div>
          </div>
        `;
      })
      .join('');

    // Список категорій і підкатегорій
    const catListEl = document.getElementById('settingsCategoriesList');
    catListEl.innerHTML = state.categories
      .map((cat) => {
        const isOpen = state.openSettingsCatId === cat.id;
        const subsHtml = (cat.subcategories || [])
          .map((sub, sIdx) => `
            <div class="sub-manage-row">
              <input
                type="text"
                class="text-input"
                value="${escapeHtml(sub)}"
                maxlength="40"
                data-sub-input="${escapeHtml(cat.id)}:${sIdx}"
                aria-label="Назва підкатегорії"
              >
              <button
                type="button"
                class="btn btn--outline btn--compact"
                data-action="rename-subcategory"
                data-cat-id="${escapeHtml(cat.id)}"
                data-sub-index="${sIdx}"
              >OK</button>
              <button
                type="button"
                class="icon-btn"
                data-action="delete-subcategory"
                data-cat-id="${escapeHtml(cat.id)}"
                data-sub-index="${sIdx}"
                aria-label="Видалити підкатегорію ${escapeHtml(sub)}"
              >✕</button>
            </div>
          `)
          .join('');

        return `
          <div class="manage-item">
            <div class="manage-item__row">
              <button
                type="button"
                class="manage-item__title-btn"
                data-action="toggle-settings-cat"
                data-id="${escapeHtml(cat.id)}"
                aria-expanded="${isOpen ? 'true' : 'false'}"
              >
                <span>${escapeHtml(cat.name)}</span>
                <span class="manage-item__sub-count">${(cat.subcategories || []).length} підкат. ${isOpen ? '▲' : '▼'}</span>
              </button>
            </div>
            ${isOpen ? `
              <div class="manage-item__details">
                <div class="inline-form">
                  <input
                    type="text"
                    class="text-input"
                    id="renameCatInput_${escapeHtml(cat.id)}"
                    value="${escapeHtml(cat.name)}"
                    maxlength="40"
                    aria-label="Перейменувати категорію"
                  >
                  <button type="button" class="btn btn--solid btn--compact" data-action="rename-category" data-id="${escapeHtml(cat.id)}">Зберегти</button>
                </div>
                <div class="field-label">Підкатегорії</div>
                <div class="sub-manage-list">${subsHtml || '<span class="field-hint">Підкатегорій поки немає.</span>'}</div>
                <div class="inline-form">
                  <input
                    type="text"
                    class="text-input"
                    id="newSubInput_${escapeHtml(cat.id)}"
                    maxlength="40"
                    placeholder="Нова підкатегорія"
                    aria-label="Нова підкатегорія"
                  >
                  <button type="button" class="btn btn--outline btn--compact" data-action="add-subcategory" data-id="${escapeHtml(cat.id)}">Додати</button>
                </div>
                <button type="button" class="btn btn--ghost btn--block" data-action="delete-category" data-id="${escapeHtml(cat.id)}">
                  Видалити категорію «${escapeHtml(cat.name)}»
                </button>
              </div>
            ` : ''}
          </div>
        `;
      })
      .join('');
  }

  /* ==================== НАВІГАЦІЯ ТА МОДАЛЬНІ ВІКНА ==================== */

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

    if (tabName === 'history') renderHistoryTab();
    if (tabName === 'report') renderReportTab();
    window.scrollTo({ top: 0 });
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.hidden = false;
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.hidden = true;
  }

  /* ==================== ПЕРЕЗАВАНТАЖЕННЯ ДАНИХ ==================== */

  async function reloadAllData() {
    const [expenses, categories, settings] = await Promise.all([
      window.ExpenseDB.getAllExpenses(),
      window.ExpenseDB.getCategories(),
      window.ExpenseDB.getSettings()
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

  /* ==================== ОБРОБНИКИ ПОДІЙ ==================== */

  function handleKeypadPress(key) {
    if (!state.isSplit) {
      state.expression = applyKeypadKey(state.expression, key);
      renderInputTab();
      return;
    }

    if (state.splitTarget === 'total') {
      state.splitTotalExpr = applyKeypadKey(state.splitTotalExpr, key);
    } else if (typeof state.splitTarget === 'number' && state.splitParts[state.splitTarget]) {
      state.splitParts[state.splitTarget].expr = applyKeypadKey(
        state.splitParts[state.splitTarget].expr,
        key
      );
    }
    renderSplitPanel();
  }

  function handleFillRemainder() {
    const summary = getSplitSummary();
    if (summary.remainderCents <= 0) return;

    let targetIdx = typeof state.splitTarget === 'number' ? state.splitTarget : -1;
    if (targetIdx === -1 || !state.splitParts[targetIdx]) {
      targetIdx = state.splitParts.findIndex((p) => evaluateExpression(p.expr).totalCents === 0);
      if (targetIdx === -1) targetIdx = 0;
    }

    const currentPartCents = Math.max(0, evaluateExpression(state.splitParts[targetIdx].expr).totalCents);
    const nextCents = currentPartCents + summary.remainderCents;
    state.splitParts[targetIdx].expr = centsToExpr(nextCents);
    state.splitTarget = targetIdx;
    renderSplitPanel();
    renderCategoryAndSubcategory();
  }

  function bindEvents() {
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
    document.getElementById('settingsBtn').addEventListener('click', () => {
      state.editingWalletIndex = null;
      renderSettingsModal();
      openModal('settingsModal');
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

    // Фізична клавіатура (коли фокус не в полі тексту/дати/пошуку)
    document.addEventListener('keydown', (event) => {
      if (state.activeTab !== 'input') return;
      const openDialog = document.querySelector('.modal:not([hidden])');
      if (openDialog) {
        if (event.key === 'Escape') {
          openDialog.hidden = true;
        }
        return;
      }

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
    document.getElementById('saveExpenseBtn').addEventListener('click', handleSaveExpense);

    document.getElementById('addSplitPartBtn').addEventListener('click', () => {
      if (state.splitParts.length >= MAX_SPLIT_PARTS) return;
      state.splitParts.push(createEmptySplitPart());
      state.splitTarget = state.splitParts.length - 1;
      renderSplitPanel();
      renderCategoryAndSubcategory();
    });

    // Пошук і фільтри історії
    document.getElementById('historySearchInput').addEventListener('input', (event) => {
      state.historyQuery = event.target.value;
      renderHistoryTab();
    });

    document.getElementById('historyMonthInput').addEventListener('change', (event) => {
      if (event.target.value) {
        state.historyMonth = event.target.value;
        state.historyAllMonths = false;
        renderHistoryTab();
      }
    });

    document.getElementById('historyAllMonthsBtn').addEventListener('click', () => {
      state.historyAllMonths = !state.historyAllMonths;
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

    // Підтвердження видалення та імпорту
    document.getElementById('confirmDeleteBtn').addEventListener('click', confirmDeleteExpense);
    document.getElementById('importMergeBtn').addEventListener('click', () => executeImport('merge'));
    document.getElementById('importReplaceBtn').addEventListener('click', () => executeImport('replace'));

    // Увімкнення/вимкнення рахунків у налаштуваннях
    document.getElementById('toggleWalletsBtn').addEventListener('click', async () => {
      state.settings.walletsEnabled = !state.settings.walletsEnabled;
      await window.ExpenseDB.saveSetting('walletsEnabled', state.settings.walletsEnabled);
      renderSettingsModal();
      renderWallets();
    });

    // Додавання рахунку
    document.getElementById('addWalletBtn').addEventListener('click', async () => {
      const input = document.getElementById('newWalletInput');
      const name = input.value.trim();
      if (!name) return;
      if (state.settings.wallets.includes(name)) {
        showToast('Такий рахунок уже існує.');
        return;
      }
      state.settings.wallets.push(name);
      await window.ExpenseDB.saveSetting('wallets', state.settings.wallets);
      input.value = '';
      renderSettingsModal();
      renderWallets();
      showToast('Рахунок додано');
    });

    // Додавання категорії
    document.getElementById('addCategoryBtn').addEventListener('click', async () => {
      const input = document.getElementById('newCategoryInput');
      const name = input.value.trim();
      if (!name) return;
      if (state.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        showToast('Така категорія вже існує.');
        return;
      }
      try {
        const created = await window.ExpenseDB.saveCategory({
          id: window.ExpenseDB.generateId('cat'),
          name,
          subcategories: []
        });
        state.categories = await window.ExpenseDB.getCategories();
        state.openSettingsCatId = created.id;
        input.value = '';
        renderSettingsModal();
        renderCategoryAndSubcategory();
        showToast('Категорію додано');
      } catch (err) {
        showToast(err.message || 'Не вдалося додати категорію.');
      }
    });

    // Єдиний делегований обробник кліків по data-action
    document.body.addEventListener('click', handleDelegatedAction);

    // Реакція на зміну системної теми
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (state.settings.theme === 'system') applyTheme('system');
      });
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

      case 'select-split-target':
        state.splitTarget = el.dataset.target === 'total' ? 'total' : Number(el.dataset.target);
        renderSplitPanel();
        renderCategoryAndSubcategory();
        return;

      case 'remove-split-part': {
        if (state.splitParts.length <= MIN_SPLIT_PARTS) return;
        const idx = Number(el.dataset.index);
        state.splitParts.splice(idx, 1);
        if (typeof state.splitTarget === 'number' && state.splitTarget >= state.splitParts.length) {
          state.splitTarget = state.splitParts.length - 1;
        }
        renderSplitPanel();
        renderCategoryAndSubcategory();
        return;
      }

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
        renderHistoryTab();
        return;

      case 'history-next-month':
        state.historyMonth = shiftMonthISO(state.historyMonth, 1);
        state.historyAllMonths = false;
        renderHistoryTab();
        return;

      case 'report-prev-month':
        state.reportMonth = shiftMonthISO(state.reportMonth, -1);
        renderReportTab();
        return;

      case 'report-next-month':
        state.reportMonth = shiftMonthISO(state.reportMonth, 1);
        renderReportTab();
        return;

      case 'edit-expense':
        startEditingExpense(el.dataset.id);
        return;

      case 'delete-expense':
        openDeleteModal(el.dataset.id);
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
      case 'start-wallet-rename':
        state.editingWalletIndex = Number(el.dataset.index);
        renderSettingsModal();
        return;

      case 'cancel-wallet-rename':
        state.editingWalletIndex = null;
        renderSettingsModal();
        return;

      case 'save-wallet-rename': {
        const idx = Number(el.dataset.index);
        const input = document.getElementById(`editWalletInput_${idx}`);
        const newName = input ? input.value.trim() : '';
        if (!newName) return;
        const oldName = state.settings.wallets[idx];
        state.settings.wallets[idx] = newName;
        if (state.settings.defaultWallet === oldName) {
          state.settings.defaultWallet = newName;
          await window.ExpenseDB.saveSetting('defaultWallet', newName);
        }
        if (state.selectedWallet === oldName) state.selectedWallet = newName;
        await window.ExpenseDB.saveSetting('wallets', state.settings.wallets);
        state.editingWalletIndex = null;
        renderSettingsModal();
        renderWallets();
        showToast('Рахунок оновлено');
        return;
      }

      case 'delete-wallet': {
        if (state.settings.wallets.length <= 1) {
          showToast('Залиште щонайменше один рахунок або вимкніть функцію.');
          return;
        }
        const idx = Number(el.dataset.index);
        const removed = state.settings.wallets.splice(idx, 1)[0];
        if (state.settings.defaultWallet === removed) {
          state.settings.defaultWallet = state.settings.wallets[0];
          await window.ExpenseDB.saveSetting('defaultWallet', state.settings.defaultWallet);
        }
        if (state.selectedWallet === removed) {
          state.selectedWallet = state.settings.defaultWallet;
        }
        await window.ExpenseDB.saveSetting('wallets', state.settings.wallets);
        renderSettingsModal();
        renderWallets();
        return;
      }

      /* Налаштування: категорії та підкатегорії */
      case 'toggle-settings-cat': {
        const id = el.dataset.id;
        state.openSettingsCatId = state.openSettingsCatId === id ? null : id;
        renderSettingsModal();
        return;
      }

      case 'rename-category': {
        const id = el.dataset.id;
        const cat = getCategoryById(id);
        const input = document.getElementById(`renameCatInput_${id}`);
        const newName = input ? input.value.trim() : '';
        if (!cat || !newName) return;
        try {
          await window.ExpenseDB.saveCategory({
            id: cat.id,
            name: newName,
            subcategories: cat.subcategories.slice(),
            order: cat.order
          });
          await reloadAllData();
          renderSettingsModal();
          showToast('Категорію перейменовано');
        } catch (err) {
          showToast(err.message || 'Помилка перейменування.');
        }
        return;
      }

      case 'delete-category': {
        const id = el.dataset.id;
        try {
          await window.ExpenseDB.deleteCategory(id);
          if (state.openSettingsCatId === id) state.openSettingsCatId = null;
          await reloadAllData();
          renderSettingsModal();
          showToast('Категорію видалено');
        } catch (err) {
          showToast(err.message || 'Не вдалося видалити категорію.');
        }
        return;
      }

      case 'add-subcategory': {
        const id = el.dataset.id;
        const cat = getCategoryById(id);
        const input = document.getElementById(`newSubInput_${id}`);
        const name = input ? input.value.trim() : '';
        if (!cat || !name) return;
        if (cat.subcategories.includes(name)) {
          showToast('Така підкатегорія вже існує.');
          return;
        }
        const nextSubs = cat.subcategories.concat(name);
        await window.ExpenseDB.saveCategory({
          id: cat.id,
          name: cat.name,
          subcategories: nextSubs,
          order: cat.order
        });
        state.categories = await window.ExpenseDB.getCategories();
        renderSettingsModal();
        renderCategoryAndSubcategory();
        showToast('Підкатегорію додано');
        return;
      }

      case 'rename-subcategory': {
        const catId = el.dataset.catId;
        const subIdx = Number(el.dataset.subIndex);
        const cat = getCategoryById(catId);
        const input = Array.from(document.querySelectorAll('[data-sub-input]')).find(
          (node) => node.dataset.subInput === `${catId}:${subIdx}`
        );
        const newName = input ? input.value.trim() : '';
        if (!cat || !newName) return;
        const oldName = cat.subcategories[subIdx];
        const nextSubs = cat.subcategories.slice();
        nextSubs[subIdx] = newName;
        await window.ExpenseDB.saveCategory({
          id: cat.id,
          name: cat.name,
          subcategories: nextSubs,
          order: cat.order
        });
        if (state.selectedCategoryId === catId && state.selectedSubcategory === oldName) {
          state.selectedSubcategory = newName;
        }
        state.categories = await window.ExpenseDB.getCategories();
        renderSettingsModal();
        renderCategoryAndSubcategory();
        showToast('Підкатегорію оновлено');
        return;
      }

      case 'delete-subcategory': {
        const catId = el.dataset.catId;
        const subIdx = Number(el.dataset.subIndex);
        const cat = getCategoryById(catId);
        if (!cat) return;
        const removed = cat.subcategories[subIdx];
        const nextSubs = cat.subcategories.filter((_s, i) => i !== subIdx);
        await window.ExpenseDB.saveCategory({
          id: cat.id,
          name: cat.name,
          subcategories: nextSubs,
          order: cat.order
        });
        if (state.selectedCategoryId === catId && state.selectedSubcategory === removed) {
          state.selectedSubcategory = '';
        }
        state.categories = await window.ExpenseDB.getCategories();
        renderSettingsModal();
        renderCategoryAndSubcategory();
        showToast('Підкатегорію видалено');
        return;
      }
    }
  }

  /* ==================== PWA ТА ЗАПУСК ==================== */

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('Не вдалося зареєструвати Service Worker:', err);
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

  async function bootstrap() {
    registerServiceWorker();
    bindEvents();

    document.getElementById('expenseDate').value = getLocalTodayISO();
    document.getElementById('historyMonthInput').value = state.historyMonth;
    document.getElementById('reportMonthInput').value = state.reportMonth;

    try {
      await window.ExpenseDB.init();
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
})();
