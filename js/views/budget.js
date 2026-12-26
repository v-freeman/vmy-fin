import ExpenseDB from '../db.js';
import {
  escapeHtml,
  getLocalTodayISO,
  getDaysInMonth,
  shiftMonthISO,
  formatMonthLabel,
  formatSensitiveMoney,
  centsToExpr
} from '../utils.js';
import {
  state,
  isExpenseRecord,
  computeFullBudgetOverview,
  getCategoryById
} from '../state.js';
import { getCategoryIllustrationSvg } from '../illustrations.js';
import { showToast, openConfirmModal } from '../ui.js';

function getPaceBadgeHtml(paceStatus) {
  if (paceStatus === 'on_track') {
    return '<span class="pace-badge pace-badge--ok">У межах темпу</span>';
  }
  if (paceStatus === 'fast') {
    return '<span class="pace-badge pace-badge--fast">Швидше за темп</span>';
  }
  if (paceStatus === 'over') {
    return '<span class="pace-badge pace-badge--over">Бюджет перевищено</span>';
  }
  return '';
}

function renderBudgetOverview(overview, masked) {
  const card = document.getElementById('budgetOverviewCard');
  if (!card) return;

  const isMonthScope = state.budgetEditScope === 'month';
  const cfg = state.settings.budgetConfig || { baseTotalCents: 0, baseCategories: {}, monthlyOverrides: {} };
  const monthOv = cfg.monthlyOverrides && cfg.monthlyOverrides[state.budgetMonth];
  const editedTotalCents = isMonthScope && monthOv && monthOv.totalCents !== null && monthOv.totalCents !== undefined
    ? monthOv.totalCents
    : (isMonthScope ? overview.rawTotalCents : cfg.baseTotalCents);

  const clampedPct = Math.max(0, Math.min(100, overview.usedPct));
  const fillClass = overview.isOver
    ? 'progress-fill--over'
    : (overview.usedPct >= 85 ? 'progress-fill--warn' : 'progress-fill--ok');

  const remainLabel = overview.effectiveTotalCents > 0
    ? (overview.isOver
      ? `Перевищення: ${formatSensitiveMoney(Math.abs(overview.remainingCents), masked)}`
      : `Залишок: ${formatSensitiveMoney(overview.remainingCents, masked)}`)
    : 'Ліміт не задано';

  const unallocText = overview.rawTotalCents > 0
    ? (overview.unallocatedCents >= 0
      ? `Вільний резерв: ${formatSensitiveMoney(overview.unallocatedCents, masked)}`
      : `Категорії перевищують загальний ліміт на ${formatSensitiveMoney(Math.abs(overview.unallocatedCents), masked)}`)
    : (overview.allocatedCents > 0
      ? `Загальний = сума категорій (${formatSensitiveMoney(overview.allocatedCents, masked)})`
      : 'Вкажіть загальний ліміт або ліміти по категоріях');

  const showEqualizeBtn = overview.rawTotalCents > 0 && overview.unallocatedCents < 0;
  const scopeHint = isMonthScope
    ? `Ліміт лише на ${formatMonthLabel(state.budgetMonth)}`
    : 'Базовий ліміт на кожен місяць';

  card.innerHTML = `
    <div class="budget-card__head">
      <span class="metric-card__label">${escapeHtml(scopeHint)}</span>
      ${getPaceBadgeHtml(overview.paceStatus)}
    </div>
    <form class="budget-total-form" data-form-action="save-total-budget">
      <input
        type="number"
        id="budgetTotalLimitInput"
        class="text-input"
        min="0"
        max="999999999"
        step="1"
        inputmode="numeric"
        value="${editedTotalCents > 0 ? escapeHtml(centsToExpr(editedTotalCents)) : ''}"
        placeholder="Загальний бюджет (₴)"
        aria-label="Загальний місячний бюджет у гривнях"
      >
      <button type="submit" class="btn btn--solid btn--compact">OK</button>
    </form>
    ${overview.effectiveTotalCents > 0 ? `
      <div class="budget-card__head">
        <strong class="metric-card__value metric-card__value--sm">${escapeHtml(remainLabel)}</strong>
        <span class="budget-card__pct">${overview.usedPct.toFixed(0)}%</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill ${fillClass}" style="width:${clampedPct.toFixed(1)}%"></div>
      </div>
      <div class="budget-meta-grid">
        <div class="budget-meta-item">
          <span class="budget-meta-item__label">Витрачено</span>
          <span class="budget-meta-item__val">${escapeHtml(formatSensitiveMoney(overview.totalSpentCents, masked))}</span>
        </div>
        <div class="budget-meta-item">
          <span class="budget-meta-item__label">${overview.isCurrentMonth ? `Доступно (${overview.daysLeft} дн.)` : 'План'}</span>
          <span class="budget-meta-item__val">${escapeHtml(
            overview.isCurrentMonth && !overview.isOver
              ? `~${formatSensitiveMoney(overview.safeDailyCents, masked)}/д`
              : formatSensitiveMoney(overview.effectiveTotalCents, masked)
          )}</span>
        </div>
      </div>
    ` : ''}
    <span class="metric-card__meta">${escapeHtml(unallocText)}</span>
    ${showEqualizeBtn ? `
      <button type="button" class="btn btn--outline btn--compact btn--block" data-action="equalize-budget-total">
        Дорівняти загальний до суми категорій (${escapeHtml(formatSensitiveMoney(overview.allocatedCents, masked))})
      </button>
    ` : ''}
  `;
}

function renderBudgetCategories(overview, masked) {
  const listEl = document.getElementById('budgetCategoriesList');
  if (!listEl) return;

  listEl.innerHTML = overview.categoryRows
    .map((row) => {
      const catObj = { id: row.categoryId, name: row.name, icon: row.icon };
      const clampedPct = Math.max(0, Math.min(100, row.usedPct));
      const fillClass = row.status === 'over'
        ? 'progress-fill--over'
        : (row.status === 'warn' ? 'progress-fill--warn' : 'progress-fill--ok');

      const statsText = row.limitCents > 0
        ? `${formatSensitiveMoney(row.spentCents, masked)} / ${formatSensitiveMoney(row.limitCents, masked)} (${row.usedPct.toFixed(0)}%)`
        : `Витрачено: ${formatSensitiveMoney(row.spentCents, masked)}`;

      const statusText = row.limitCents > 0
        ? (row.status === 'over'
          ? `Перевищення: ${formatSensitiveMoney(Math.abs(row.remainingCents), masked)}`
          : `Залишок: ${formatSensitiveMoney(row.remainingCents, masked)}`)
        : 'Без ліміту';

      return `
        <div class="budget-cat-card ${row.status === 'over' ? 'is-over' : ''}">
          <div class="budget-cat-card__top">
            <span class="budget-cat-card__art" aria-hidden="true">${getCategoryIllustrationSvg(catObj)}</span>
            <div class="budget-cat-card__info">
              <span class="budget-cat-card__name">${escapeHtml(row.name)}</span>
              <span class="budget-cat-card__stats">${escapeHtml(statsText)}</span>
            </div>
            <form class="budget-cat-card__form" data-form-action="save-cat-budget" data-cat-id="${escapeHtml(row.categoryId)}">
              <input
                type="number"
                class="budget-cat-input"
                min="0"
                max="999999999"
                step="1"
                inputmode="numeric"
                value="${row.limitCents > 0 ? escapeHtml(centsToExpr(row.limitCents)) : ''}"
                placeholder="Ліміт"
                aria-label="Ліміт для категорії ${escapeHtml(row.name)}"
              >
              <button type="submit" class="btn btn--outline btn--compact" style="min-height:38px;padding:0 10px;">OK</button>
            </form>
          </div>
          ${row.limitCents > 0 ? `
            <div class="progress-track progress-track--thin">
              <div class="progress-fill ${fillClass}" style="width:${clampedPct.toFixed(1)}%"></div>
            </div>
          ` : ''}
          <div class="budget-cat-card__foot">
            <span>${escapeHtml(statusText)}</span>
            <button
              type="button"
              class="link-btn"
              data-action="drilldown-history"
              data-filter-type="category"
              data-category="${escapeHtml(row.name)}"
              data-source-month="${escapeHtml(state.budgetMonth)}"
            >Чеки →</button>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderRecurringSection(overview, masked) {
  const listEl = document.getElementById('budgetRecurringList');
  const hintEl = document.getElementById('recurringSummaryHint');
  const catSel = document.getElementById('recCategorySelect');
  const walletSel = document.getElementById('recWalletSelect');
  if (!listEl) return;

  if (hintEl) {
    hintEl.textContent = overview.unpaidRecurringCents > 0
      ? `Очікує: ${formatSensitiveMoney(overview.unpaidRecurringCents, masked)}`
      : (overview.recurringRows.length > 0 ? 'Усі оплачено ✓' : '');
  }

  if (overview.recurringRows.length === 0) {
    listEl.innerHTML = '<div class="empty-state" style="padding:18px 12px;font-size:13.5px;">Додайте щомісячні підписки, інтернет або комунальні платежі для контролю в 1 дотик.</div>';
  } else {
    listEl.innerHTML = overview.recurringRows
      .map((rec) => `
        <div class="recurring-card ${rec.isPaid ? 'is-paid' : ''}">
          <div class="recurring-card__info">
            <span class="recurring-card__title">${escapeHtml(rec.title)}</span>
            <span class="recurring-card__meta">
              ${escapeHtml(formatSensitiveMoney(rec.amountCents, masked))} · ${rec.dayOfMonth}-го числа · ${escapeHtml(rec.categoryName)}${rec.wallet ? ` · ${escapeHtml(rec.wallet)}` : ''}
            </span>
          </div>
          <div class="recurring-card__actions">
            ${rec.isPaid
              ? '<span class="badge badge--income">Оплачено ✓</span>'
              : `<button type="button" class="pending-rec-btn" data-action="pay-recurring" data-id="${escapeHtml(rec.id)}" data-month="${escapeHtml(state.budgetMonth)}">Провести ✓</button>`}
            <button type="button" class="icon-btn" style="min-width:36px;min-height:36px;padding:0;font-size:14px;" data-action="delete-recurring" data-id="${escapeHtml(rec.id)}" aria-label="Видалити платіж ${escapeHtml(rec.title)}">✕</button>
          </div>
        </div>
      `)
      .join('');
  }

  if (catSel) {
    const prev = catSel.value;
    catSel.innerHTML = state.categories
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
      .join('');
    if (prev && state.categories.some((c) => c.id === prev)) catSel.value = prev;
  }

  if (walletSel) {
    const prev = walletSel.value;
    const wallets = state.settings.wallets || [];
    walletSel.innerHTML = wallets
      .map((w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`)
      .join('');
    if (prev && wallets.includes(prev)) walletSel.value = prev;
    else if (state.settings.defaultWallet) walletSel.value = state.settings.defaultWallet;
  }
}

export function renderBudgetTab() {
  const monthLabelEl = document.getElementById('budgetMonthLabel');
  const monthInputEl = document.getElementById('budgetMonthInput');
  const resetOvBtn = document.getElementById('resetBudgetOverrideBtn');
  if (monthInputEl) monthInputEl.value = state.budgetMonth;
  if (monthLabelEl) monthLabelEl.textContent = formatMonthLabel(state.budgetMonth);

  document.querySelectorAll('#budgetScopeSegmented .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.scope === state.budgetEditScope);
  });

  const overview = computeFullBudgetOverview(
    state.expenses,
    state.categories,
    state.settings.budgetConfig,
    state.settings.recurringItems,
    state.budgetMonth
  );

  if (resetOvBtn) {
    resetOvBtn.hidden = !overview.hasOverride;
  }

  const masked = Boolean(state.settings.privacyMask);
  renderBudgetOverview(overview, masked);
  renderBudgetCategories(overview, masked);
  renderRecurringSection(overview, masked);
}

/* ==================== ОБРОБНИКИ БЮДЖЕТУ ==================== */

function getMutableBudgetConfig() {
  const cfg = state.settings.budgetConfig || {};
  return {
    baseTotalCents: Math.max(0, Math.round(Number(cfg.baseTotalCents) || 0)),
    baseCategories: Object.assign({}, cfg.baseCategories || {}),
    monthlyOverrides: JSON.parse(JSON.stringify(cfg.monthlyOverrides || {}))
  };
}

export async function saveTotalBudget(rawValue, onUpdated) {
  const clean = String(rawValue || '').trim().replace(',', '.');
  let cents = 0;
  if (clean !== '') {
    const val = Number(clean);
    if (!Number.isFinite(val) || val < 0) {
      showToast('Вкажіть коректну суму бюджету.');
      return;
    }
    cents = Math.round(val * 100);
  }

  const nextCfg = getMutableBudgetConfig();
  if (state.budgetEditScope === 'month') {
    if (!nextCfg.monthlyOverrides[state.budgetMonth]) {
      nextCfg.monthlyOverrides[state.budgetMonth] = { totalCents: cents, categories: {} };
    } else {
      nextCfg.monthlyOverrides[state.budgetMonth].totalCents = cents;
    }
  } else {
    nextCfg.baseTotalCents = cents;
  }

  const saved = await ExpenseDB.saveBudgetConfig(nextCfg);
  state.settings.budgetConfig = saved;
  state.settings.monthlyBudgetCents = saved.baseTotalCents;
  renderBudgetTab();
  if (typeof onUpdated === 'function') onUpdated();
  showToast(cents > 0 ? 'Бюджет збережено' : 'Загальний ліміт очищено');
}

export async function saveCategoryBudget(catId, rawValue, onUpdated) {
  const clean = String(rawValue || '').trim().replace(',', '.');
  let cents = 0;
  if (clean !== '') {
    const val = Number(clean);
    if (!Number.isFinite(val) || val < 0) {
      showToast('Вкажіть коректний ліміт.');
      return;
    }
    cents = Math.round(val * 100);
  }

  const nextCfg = getMutableBudgetConfig();
  if (state.budgetEditScope === 'month') {
    if (!nextCfg.monthlyOverrides[state.budgetMonth]) {
      nextCfg.monthlyOverrides[state.budgetMonth] = { totalCents: null, categories: {} };
    }
    nextCfg.monthlyOverrides[state.budgetMonth].categories[catId] = cents;
  } else {
    if (cents > 0) {
      nextCfg.baseCategories[catId] = cents;
    } else {
      delete nextCfg.baseCategories[catId];
    }
  }

  const saved = await ExpenseDB.saveBudgetConfig(nextCfg);
  state.settings.budgetConfig = saved;
  state.settings.monthlyBudgetCents = saved.baseTotalCents;
  renderBudgetTab();
  if (typeof onUpdated === 'function') onUpdated();
  showToast(cents > 0 ? 'Ліміт категорії оновлено' : 'Ліміт категорії знято');
}

export async function equalizeBudgetToCategories(onUpdated) {
  const overview = computeFullBudgetOverview(
    state.expenses,
    state.categories,
    state.settings.budgetConfig,
    state.settings.recurringItems,
    state.budgetMonth
  );
  if (overview.allocatedCents <= 0) return;

  const nextCfg = getMutableBudgetConfig();
  if (state.budgetEditScope === 'month') {
    if (!nextCfg.monthlyOverrides[state.budgetMonth]) {
      nextCfg.monthlyOverrides[state.budgetMonth] = { totalCents: overview.allocatedCents, categories: {} };
    } else {
      nextCfg.monthlyOverrides[state.budgetMonth].totalCents = overview.allocatedCents;
    }
  } else {
    nextCfg.baseTotalCents = overview.allocatedCents;
  }

  const saved = await ExpenseDB.saveBudgetConfig(nextCfg);
  state.settings.budgetConfig = saved;
  state.settings.monthlyBudgetCents = saved.baseTotalCents;
  renderBudgetTab();
  if (typeof onUpdated === 'function') onUpdated();
  showToast('Загальний бюджет вирівняно');
}

export async function resetMonthBudgetOverride(onUpdated) {
  const nextCfg = getMutableBudgetConfig();
  delete nextCfg.monthlyOverrides[state.budgetMonth];
  const saved = await ExpenseDB.saveBudgetConfig(nextCfg);
  state.settings.budgetConfig = saved;
  state.settings.monthlyBudgetCents = saved.baseTotalCents;
  renderBudgetTab();
  if (typeof onUpdated === 'function') onUpdated();
  showToast('Перевизначення місяця скинуто');
}

export async function autofillBudgetFromPrevMonth(onUpdated) {
  const prevMonth = shiftMonthISO(state.budgetMonth, -1);
  const prevExpenses = state.expenses.filter(
    (e) => isExpenseRecord(e) && String(e.date || '').startsWith(prevMonth)
  );
  if (prevExpenses.length === 0) {
    showToast(`За ${formatMonthLabel(prevMonth)} немає витрат.`);
    return;
  }

  const nameToId = new Map(state.categories.map((c) => [c.name, c.id]));
  const catSums = {};
  let total = 0;

  prevExpenses.forEach((exp) => {
    (exp.items || []).forEach((it) => {
      const id = state.categories.some((c) => c.id === it.categoryId)
        ? it.categoryId
        : (nameToId.get(it.categoryName) || '');
      if (!id) return;
      catSums[id] = (catSums[id] || 0) + (it.amountCents || 0);
      total += it.amountCents || 0;
    });
  });

  const nextCfg = getMutableBudgetConfig();
  if (state.budgetEditScope === 'month') {
    nextCfg.monthlyOverrides[state.budgetMonth] = {
      totalCents: total,
      categories: catSums
    };
  } else {
    nextCfg.baseTotalCents = total;
    nextCfg.baseCategories = catSums;
  }

  const saved = await ExpenseDB.saveBudgetConfig(nextCfg);
  state.settings.budgetConfig = saved;
  state.settings.monthlyBudgetCents = saved.baseTotalCents;
  renderBudgetTab();
  if (typeof onUpdated === 'function') onUpdated();
  showToast(`Заповнено за ${formatMonthLabel(prevMonth)}`);
}

export async function addRecurringItem(onUpdated) {
  const title = document.getElementById('recTitleInput').value.trim();
  const amountVal = Number(document.getElementById('recAmountInput').value.replace(',', '.'));
  const dayVal = Math.max(1, Math.min(31, Math.round(Number(document.getElementById('recDayInput').value) || 1)));
  const catId = document.getElementById('recCategorySelect').value;
  const wallet = document.getElementById('recWalletSelect').value || '';

  if (!title || !Number.isFinite(amountVal) || amountVal <= 0) {
    showToast('Вкажіть назву і суму платежу.');
    return;
  }

  const cat = getCategoryById(catId) || state.categories[0];
  const item = {
    id: ExpenseDB.generateId('rec'),
    title,
    amountCents: Math.round(amountVal * 100),
    dayOfMonth: dayVal,
    categoryId: cat ? cat.id : 'cat_subs',
    categoryName: cat ? cat.name : 'Підписки',
    subcategory: '',
    wallet,
    comment: '#регулярний',
    active: true
  };

  const nextList = (state.settings.recurringItems || []).concat(item);
  state.settings.recurringItems = nextList;
  await ExpenseDB.saveSetting('recurringItems', nextList);

  document.getElementById('recTitleInput').value = '';
  document.getElementById('recAmountInput').value = '';
  renderBudgetTab();
  if (typeof onUpdated === 'function') onUpdated();
  showToast('Регулярний платіж додано');
}

export async function payRecurringItem(recId, monthIso, onPaid) {
  const rec = (state.settings.recurringItems || []).find((r) => r.id === recId);
  if (!rec) return;

  const targetMonth = monthIso || state.budgetMonth;
  const maxDay = getDaysInMonth(targetMonth);
  const payDay = Math.min(rec.dayOfMonth || 1, maxDay);
  const dateIso = `${targetMonth}-${String(payDay).padStart(2, '0')}`;
  const today = getLocalTodayISO();
  const finalDate = targetMonth === today.slice(0, 7) ? today : dateIso;
  const cat = getCategoryById(rec.categoryId) || state.categories.find((c) => c.name === rec.categoryName);

  const record = {
    id: ExpenseDB.generateId('exp'),
    type: 'expense',
    date: finalDate,
    amountCents: rec.amountCents,
    amount: rec.amountCents / 100,
    isSplit: false,
    items: [
      {
        categoryId: cat ? cat.id : rec.categoryId,
        categoryName: cat ? cat.name : rec.categoryName,
        subcategory: rec.subcategory || '',
        amountCents: rec.amountCents,
        amount: rec.amountCents / 100
      }
    ],
    wallet: rec.wallet || state.settings.defaultWallet || '',
    comment: rec.comment || rec.title,
    recurringId: rec.id,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  await ExpenseDB.saveExpense(record);
  state.expenses = await ExpenseDB.getAllExpenses();
  renderBudgetTab();
  if (typeof onPaid === 'function') onPaid();
  showToast(`Проведено: ${rec.title}`);
}

export function deleteRecurringItem(recId, triggerEl, onUpdated) {
  const rec = (state.settings.recurringItems || []).find((r) => r.id === recId);
  if (!rec) return;

  openConfirmModal({
    title: `Видалити платіж «${rec.title}»?`,
    description: 'Вже проведені операції залишаться в історії.',
    confirmLabel: 'Видалити',
    triggerEl,
    onConfirm: async () => {
      const nextList = (state.settings.recurringItems || []).filter((r) => r.id !== recId);
      state.settings.recurringItems = nextList;
      await ExpenseDB.saveSetting('recurringItems', nextList);
      renderBudgetTab();
      if (typeof onUpdated === 'function') onUpdated();
      showToast('Платіж видалено');
    }
  });
}
