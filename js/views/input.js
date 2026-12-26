import ExpenseDB from '../db.js';
import { MAX_SPLIT_PARTS, MIN_SPLIT_PARTS } from '../constants.js';
import {
  escapeHtml,
  getLocalTodayISO,
  getLocalDateWithOffset,
  getLocalMonthISO,
  formatMoney,
  centsToExpr,
  formatExpressionDisplay,
  extractTags,
  getPopularTags,
  toggleTagInText
} from '../utils.js';
import { evaluateExpression, applyKeypadKey, computeSplitSummary } from '../calculator.js';
import { state, getCategoryById, computeBudgetMetrics } from '../state.js';
import { showToast } from '../ui.js';
import { getCategoryIllustrationSvg, CARD_ARROW_SVG, CARD_CHECK_SVG } from '../illustrations.js';

function createEmptySplitPart() {
  return {
    uid: ExpenseDB.generateId('sp'),
    expr: '0',
    categoryId: null,
    subcategory: ''
  };
}

export function getSplitSummary() {
  return computeSplitSummary(state.splitTotalExpr, state.splitParts);
}

export function enterSplitMode() {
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

export function exitSplitMode() {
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

export function addSplitPart() {
  if (state.splitParts.length >= MAX_SPLIT_PARTS) return;
  state.splitParts.push(createEmptySplitPart());
  state.splitTarget = state.splitParts.length - 1;
  renderSplitPanel();
  renderCategoryAndSubcategory();
}

export function removeSplitPart(index) {
  if (state.splitParts.length <= MIN_SPLIT_PARTS) return;
  state.splitParts.splice(index, 1);
  if (typeof state.splitTarget === 'number' && state.splitTarget >= state.splitParts.length) {
    state.splitTarget = state.splitParts.length - 1;
  }
  renderSplitPanel();
  renderCategoryAndSubcategory();
}

export function getActiveSplitPartIndexForCategory() {
  if (typeof state.splitTarget === 'number' && state.splitParts[state.splitTarget]) {
    return state.splitTarget;
  }
  const unassignedIdx = state.splitParts.findIndex((p) => !p.categoryId);
  return unassignedIdx !== -1 ? unassignedIdx : 0;
}

export function renderInputBudgetBar() {
  const bar = document.getElementById('inputBudgetBar');
  if (!bar) return;

  const currentMonth = getLocalMonthISO();
  const monthTotalCents = state.expenses
    .filter((e) => String(e.date || '').startsWith(currentMonth))
    .reduce((sum, e) => sum + (e.amountCents || 0), 0);

  const metrics = computeBudgetMetrics(monthTotalCents, state.settings.monthlyBudgetCents, currentMonth);
  if (!metrics) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }

  bar.hidden = false;
  bar.classList.toggle('is-over', metrics.isOver);
  const clampedPct = Math.max(0, Math.min(100, metrics.usedPct));
  const labelText = metrics.isOver
    ? `Перевищення: ${formatMoney(Math.abs(metrics.remainingCents))}`
    : `Залишок бюджету: ${formatMoney(metrics.remainingCents)}`;
  const dailyText = metrics.isCurrentMonth && !metrics.isOver
    ? `~${formatMoney(metrics.safeDailyCents)}/день`
    : `${metrics.usedPct.toFixed(0)}%`;

  bar.innerHTML = `
    <span class="budget-pill__row">
      <span>${escapeHtml(labelText)}</span>
      <span>${escapeHtml(dailyText)}</span>
    </span>
    <span class="progress-track progress-track--thin">
      <span class="progress-fill ${metrics.isOver ? 'progress-fill--over' : ''}" style="display:block;width:${clampedPct.toFixed(1)}%"></span>
    </span>
  `;
}

export function renderInputTab() {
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

  renderInputBudgetBar();
  renderCategoryAndSubcategory();
  renderWallets();
  renderQuickDates();
  renderPopularTags();
}

export function renderSplitPanel() {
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

export function renderCategoryAndSubcategory() {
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
    hintEl.textContent = "Прив'язка до активної частини";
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
          class="cat-card ${selected ? 'is-selected' : ''}"
          data-action="select-category"
          data-id="${escapeHtml(cat.id)}"
          aria-pressed="${selected ? 'true' : 'false'}"
        >
          <span class="cat-card__title">${escapeHtml(cat.name)}</span>
          <span class="cat-card__arrow" aria-hidden="true">${selected ? CARD_CHECK_SVG : CARD_ARROW_SVG}</span>
          <span class="cat-card__art" aria-hidden="true">${getCategoryIllustrationSvg(cat)}</span>
        </button>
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

export function renderWallets() {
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

export function renderQuickDates() {
  const dateInput = document.getElementById('expenseDate');
  const todayBtn = document.getElementById('quickDateTodayBtn');
  const yesterdayBtn = document.getElementById('quickDateYesterdayBtn');
  if (!dateInput || !todayBtn || !yesterdayBtn) return;

  const val = dateInput.value;
  const today = getLocalDateWithOffset(0);
  const yesterday = getLocalDateWithOffset(-1);

  todayBtn.classList.toggle('is-selected', val === today);
  todayBtn.setAttribute('aria-pressed', val === today ? 'true' : 'false');
  yesterdayBtn.classList.toggle('is-selected', val === yesterday);
  yesterdayBtn.setAttribute('aria-pressed', val === yesterday ? 'true' : 'false');
}

export function renderPopularTags() {
  const container = document.getElementById('popularTagsRow');
  const commentInput = document.getElementById('expenseComment');
  if (!container || !commentInput) return;

  const popular = getPopularTags(state.expenses, 6);
  if (popular.length === 0) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const activeSet = new Set(extractTags(commentInput.value).map((t) => t.toLowerCase()));
  container.hidden = false;
  container.innerHTML = popular
    .map((tag) => {
      const isSelected = activeSet.has(tag.toLowerCase());
      return `
        <button
          type="button"
          class="tag-chip ${isSelected ? 'is-selected' : ''}"
          data-action="toggle-popular-tag"
          data-tag="${escapeHtml(tag)}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
        >${escapeHtml(tag)}</button>
      `;
    })
    .join('');
}

export function handleTogglePopularTag(tag) {
  const input = document.getElementById('expenseComment');
  if (!input) return;
  const result = toggleTagInText(input.value, tag, Number(input.maxLength) || 120);
  if (result.limitReached) {
    showToast('Досягнуто ліміту довжини коментаря (120 символів).');
    return;
  }
  input.value = result.text;
  renderPopularTags();
}

export function handleKeypadPress(key) {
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

export function handleFillRemainder() {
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

export function resetInputForm() {
  state.editingId = null;
  state.editingCreatedAt = null;
  state.expression = '0';
  state.isSplit = false;
  state.splitTotalExpr = '0';
  state.splitParts = [];
  state.splitTarget = 'total';
  state.selectedSubcategory = '';
  state.selectedWallet = state.settings.defaultWallet || (state.settings.wallets[0] || '');

  const dateEl = document.getElementById('expenseDate');
  const commentEl = document.getElementById('expenseComment');
  if (dateEl) dateEl.value = getLocalTodayISO();
  if (commentEl) commentEl.value = '';
  renderInputTab();
}

function populateFormFromExpense(exp, { asCopy = false } = {}) {
  state.editingId = asCopy ? null : exp.id;
  state.editingCreatedAt = asCopy ? null : exp.createdAt;
  document.getElementById('expenseDate').value = asCopy ? getLocalTodayISO() : exp.date;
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
        uid: ExpenseDB.generateId('sp'),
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
    state.selectedCategoryId = matchedCat
      ? matchedCat.id
      : (state.categories[0] ? state.categories[0].id : null);
    state.selectedSubcategory = first ? (first.subcategory || '') : '';
  }
}

export function startEditingExpense(id, switchTabFn) {
  const exp = state.expenses.find((item) => item.id === id);
  if (!exp) return;

  populateFormFromExpense(exp, { asCopy: false });
  if (typeof switchTabFn === 'function') switchTabFn('input');
  renderInputTab();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function duplicateExpenseToForm(id, switchTabFn) {
  const exp = state.expenses.find((item) => item.id === id);
  if (!exp) return;

  populateFormFromExpense(exp, { asCopy: true });
  if (typeof switchTabFn === 'function') switchTabFn('input');
  renderInputTab();
  showToast('Дані скопійовано у форму');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export async function handleSaveExpense(onSavedCallback) {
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
    id: isEditing ? state.editingId : ExpenseDB.generateId('exp'),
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
    await ExpenseDB.saveExpense(record);
    state.expenses = await ExpenseDB.getAllExpenses();
    resetInputForm();
    if (typeof onSavedCallback === 'function') onSavedCallback();
    showToast(isEditing ? 'Запис оновлено' : `Збережено: ${formatMoney(totalCents)}`);
  } catch (err) {
    showToast(err && err.message ? err.message : 'Не вдалося зберегти запис.');
  }
}
