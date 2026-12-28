import ExpenseDB from '../db.js';
import {
  MAX_SPLIT_PARTS,
  MIN_SPLIT_PARTS,
  INCOME_SOURCES,
  SUPPORTED_CURRENCIES,
  CURRENCY_SYMBOLS,
  DEFAULT_FX_RATES,
  DEBT_ACTIONS,
  DEBT_ACTION_META
} from '../constants.js';
import {
  escapeHtml,
  getLocalTodayISO,
  getLocalDateWithOffset,
  getLocalMonthISO,
  formatMoney,
  formatSensitiveMoney,
  centsToExpr,
  signedCentsToExpr,
  formatExpressionDisplay,
  extractTags,
  getPopularTags,
  toggleTagInText,
  triggerHaptic
} from '../utils.js';
import {
  evaluateExpression,
  applyKeypadKey,
  convertCurrencyToUahCents,
  computeSplitSummary
} from '../calculator.js';
import {
  state,
  getCategoryById,
  normalizePersonKey,
  getDebtPersonDeltaCents,
  getRecordWalletNetDeltaCents,
  computeDebtOverview,
  computeFullBudgetOverview,
  computeWalletBalances,
  computeAdjustedInitialBalances
} from '../state.js';
import { openModal, closeModal, showToast } from '../ui.js';
import {
  getCategoryIllustrationSvg,
  getSubcategoryIconSvg,
  getWalletIconSvg,
  CARD_ARROW_SVG,
  CARD_CHECK_SVG
} from '../illustrations.js';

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
  if (state.txType !== 'expense') return;
  const currentEval = evaluateExpression(state.expression);
  const baseUahCents = convertCurrencyToUahCents(
    Math.max(0, currentEval.totalCents),
    state.inputCurrency,
    state.settings.fxRates
  );
  state.inputCurrency = 'UAH';
  state.isSplit = true;
  state.splitTotalExpr = baseUahCents > 0 ? centsToExpr(baseUahCents) : '0';

  const first = createEmptySplitPart();
  first.categoryId = state.selectedCategoryId;
  first.subcategory = state.selectedSubcategory;
  const second = createEmptySplitPart();

  state.splitParts = [first, second];
  state.splitTarget = baseUahCents > 0 ? 0 : 'total';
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

export function setTxType(type) {
  const next = type === 'income' || type === 'transfer' || type === 'debt' ? type : 'expense';
  if (next !== 'expense' && state.isSplit) {
    exitSplitMode();
  }
  state.txType = next;
  if (next === 'transfer') {
    const wallets = state.settings.wallets || [];
    if (!wallets.includes(state.selectedWallet)) state.selectedWallet = wallets[0] || '';
    if (!wallets.includes(state.transferToWallet) || state.transferToWallet === state.selectedWallet) {
      state.transferToWallet = wallets.find((w) => w !== state.selectedWallet) || wallets[0] || '';
    }
  }
  renderInputTab();
}

export function setDebtAction(action) {
  if (!DEBT_ACTIONS.includes(action)) return;
  state.debtAction = action;
  renderInputTab();
}

export function selectDebtPerson(name) {
  const clean = String(name || '').trim().slice(0, 50);
  state.debtPerson = clean;
  const input = document.getElementById('debtPersonInput');
  if (input) input.value = clean;
  renderInputTab();
}

export function handleDebtPersonInput(rawVal) {
  state.debtPerson = String(rawVal || '').slice(0, 50);
  renderDebtPersonLiveWidgets(getCurrentDraftUahCents());
}

export function fillDebtRemainingCents(cents) {
  const safe = Math.max(0, Math.round(Number(cents) || 0));
  if (safe <= 0) return;
  state.inputCurrency = 'UAH';
  state.expression = centsToExpr(safe);
  renderInputTab();
}

export function toggleDebtSkipWallet() {
  state.debtSkipWallet = !state.debtSkipWallet;
  renderInputTab();
}

export function prefillDebtForm({ person = '', debtAction = 'lend', amountCents = 0 } = {}) {
  if (state.isSplit) {
    exitSplitMode();
  }
  state.editingId = null;
  state.editingCreatedAt = null;
  state.txType = 'debt';
  state.inputCurrency = 'UAH';
  state.debtAction = DEBT_ACTIONS.includes(debtAction) ? debtAction : 'lend';
  state.debtPerson = String(person || '').trim().slice(0, 50);
  state.debtSkipWallet = false;
  const safeCents = Math.max(0, Math.round(Number(amountCents) || 0));
  state.expression = safeCents > 0 ? centsToExpr(safeCents) : '0';
  const input = document.getElementById('debtPersonInput');
  if (input) input.value = state.debtPerson;
  const commentEl = document.getElementById('expenseComment');
  if (commentEl) commentEl.value = '';
  const dateEl = document.getElementById('expenseDate');
  if (dateEl) dateEl.value = getLocalTodayISO();
  renderInputTab();
}

function getCurrentDraftUahCents() {
  if (state.isSplit) {
    return Math.max(0, getSplitSummary().totalCents);
  }
  const ev = evaluateExpression(state.expression);
  return ev.isValid && ev.totalCents > 0
    ? convertCurrencyToUahCents(ev.totalCents, state.inputCurrency, state.settings.fxRates)
    : 0;
}

export function cycleCurrency() {
  if (state.isSplit) {
    showToast('Валютний ввід доступний у звичайному режимі.');
    return;
  }
  const idx = SUPPORTED_CURRENCIES.indexOf(state.inputCurrency);
  state.inputCurrency = SUPPORTED_CURRENCIES[(idx + 1) % SUPPORTED_CURRENCIES.length];
  renderInputTab();
}

function getCurrentBudgetOverview() {
  const currentMonth = getLocalMonthISO();
  return computeFullBudgetOverview(
    state.expenses,
    state.categories,
    state.settings.budgetConfig,
    state.settings.recurringItems,
    currentMonth
  );
}

export function renderInputBalanceCard() {
  const card = document.getElementById('inputBalanceCard');
  if (!card) return;

  const { balances, totalBalanceCents } = computeWalletBalances(state.expenses, state.settings);
  const masked = Boolean(state.settings.privacyMask);

  const draftUahCents = getCurrentDraftUahCents();

  let projectedHtml = '';
  if (draftUahCents > 0 && state.txType !== 'transfer') {
    if (state.txType === 'debt' && state.debtSkipWallet) {
      projectedHtml = '<span class="balance-hero__projected">Старий борг: баланс карток не зміниться</span>';
    } else {
      let baseCents = totalBalanceCents;
      if (state.editingId) {
        const oldExp = state.expenses.find((e) => e.id === state.editingId);
        if (oldExp) {
          baseCents -= getRecordWalletNetDeltaCents(oldExp);
        }
      }
      if (state.txType === 'debt') {
        const meta = DEBT_ACTION_META[state.debtAction] || DEBT_ACTION_META.lend;
        const projectedCents = meta.walletInflow
          ? baseCents + draftUahCents
          : baseCents - draftUahCents;
        const prefix = meta.walletInflow ? 'Після зарахування' : 'Після списання';
        projectedHtml = `<span class="balance-hero__projected">${escapeHtml(`${prefix}: ${formatSensitiveMoney(projectedCents, masked)}`)}</span>`;
      } else {
        const projectedCents = state.txType === 'income'
          ? baseCents + draftUahCents
          : baseCents - draftUahCents;
        const prefix = state.txType === 'income' ? 'Після доходу' : 'Після витрати';
        projectedHtml = `<span class="balance-hero__projected">${escapeHtml(`${prefix}: ${formatSensitiveMoney(projectedCents, masked)}`)}</span>`;
      }
    }
  }

  let walletsHtml = '';
  const wallets = state.settings.wallets || [];
  if (state.settings.walletsEnabled && wallets.length > 0) {
    let pills = wallets
      .map((w) => {
        const wBal = balances[w] || 0;
        const isSelected = w === state.selectedWallet;
        const wIcon = getWalletIconSvg(w, state.settings.walletIcons);
        return `
          <button
            type="button"
            class="balance-wallet-pill ${isSelected ? 'is-selected' : ''}"
            data-action="select-hero-wallet"
            data-name="${escapeHtml(w)}"
            aria-pressed="${isSelected ? 'true' : 'false'}"
          >
            <span class="balance-wallet-pill__icon" aria-hidden="true">${wIcon}</span>
            <span class="balance-wallet-pill__name">${escapeHtml(w)}</span>
            <span class="balance-wallet-pill__val">${escapeHtml(formatSensitiveMoney(wBal, masked))}</span>
          </button>
        `;
      })
      .join('');
    const activeSum = wallets.reduce((sum, w) => sum + (balances[w] || 0), 0);
    const otherCents = totalBalanceCents - activeSum;
    if (otherCents !== 0) {
      pills += `
        <span class="balance-wallet-pill balance-wallet-pill--muted">
          <span class="balance-wallet-pill__name">Інші</span>
          <span class="balance-wallet-pill__val">${escapeHtml(formatSensitiveMoney(otherCents, masked))}</span>
        </span>
      `;
    }
    walletsHtml = `<div class="balance-hero__wallets">${pills}</div>`;
  }

  const hasBalanceSetup = Object.values(state.settings.walletInitialBalances || {}).some((v) => Number(v) !== 0) ||
    state.expenses.some((e) => e && e.type === 'income');
  const hintHtml = !hasBalanceSetup
    ? '<div class="balance-hero__hint">Натисніть «Змінити», щоб вказати поточний залишок грошей</div>'
    : '';

  card.innerHTML = `
    <div class="balance-hero__main">
      <div class="balance-hero__summary">
        <span class="balance-hero__label">Залишок на балансі</span>
        <strong class="balance-hero__total ${totalBalanceCents < 0 ? 'is-negative' : ''}" id="inputTotalBalanceValue">${escapeHtml(formatSensitiveMoney(totalBalanceCents, masked))}</strong>
        ${projectedHtml}
      </div>
      <div class="balance-hero__actions">
        <button type="button" class="btn btn--outline btn--compact balance-hero__btn ${state.txType === 'income' ? 'is-active' : ''}" data-action="quick-add-income">+ Дохід</button>
        <button type="button" class="btn btn--outline btn--compact balance-hero__btn" id="openBalanceModalBtn" data-action="open-balance-modal">Змінити</button>
      </div>
    </div>
    ${walletsHtml}
    ${hintHtml}
  `;
}

export function openQuickBalanceModal(triggerEl) {
  const fieldsEl = document.getElementById('quickBalanceFields');
  const totalRow = document.getElementById('quickBalanceTotalRow');
  if (!fieldsEl) return;

  const { balances, totalBalanceCents } = computeWalletBalances(state.expenses, state.settings);
  const wallets = state.settings.wallets || [];

  if (state.settings.walletsEnabled && wallets.length > 0) {
    fieldsEl.innerHTML = wallets
      .map((w, idx) => {
        const bal = balances[w] || 0;
        const val = bal === 0 ? '' : signedCentsToExpr(bal);
        return `
          <div class="balance-modal__field-row">
            <label class="balance-modal__label" for="quickBalInput_${idx}">${escapeHtml(w)}</label>
            <input
              type="number"
              id="quickBalInput_${idx}"
              class="text-input quick-bal-input"
              data-wallet="${escapeHtml(w)}"
              step="0.01"
              inputmode="decimal"
              value="${escapeHtml(val)}"
              placeholder="0"
              aria-label="Поточний баланс ${escapeHtml(w)}"
              ${idx === 0 ? 'data-autofocus' : ''}
            >
          </div>
        `;
      })
      .join('');
    if (totalRow) totalRow.hidden = wallets.length <= 1;
    updateQuickBalanceModalTotal();
  } else {
    const val = totalBalanceCents === 0 ? '' : signedCentsToExpr(totalBalanceCents);
    fieldsEl.innerHTML = `
      <div class="balance-modal__field-row">
        <label class="balance-modal__label" for="quickBalanceSingleInput">Поточний баланс (₴)</label>
        <input
          type="number"
          id="quickBalanceSingleInput"
          class="text-input quick-bal-single-input"
          step="0.01"
          inputmode="decimal"
          value="${escapeHtml(val)}"
          placeholder="0"
          aria-label="Поточний баланс у гривнях"
          data-autofocus
        >
      </div>
    `;
    if (totalRow) totalRow.hidden = true;
  }

  openModal('balanceModal', triggerEl);
}

export function updateQuickBalanceModalTotal() {
  const fieldsEl = document.getElementById('quickBalanceFields');
  const totalValEl = document.getElementById('quickBalanceTotalVal');
  if (!fieldsEl || !totalValEl) return;

  const inputs = fieldsEl.querySelectorAll('.quick-bal-input[data-wallet]');
  if (inputs.length === 0) return;

  let sumCents = 0;
  inputs.forEach((input) => {
    const raw = input.value.trim().replace(',', '.');
    if (raw === '') return;
    const num = Number(raw);
    if (Number.isFinite(num)) {
      sumCents += Math.round(num * 100);
    }
  });
  totalValEl.textContent = formatMoney(sumCents);
}

export async function handleSaveQuickBalance(onSavedCallback) {
  const fieldsEl = document.getElementById('quickBalanceFields');
  if (!fieldsEl) return;

  const inputs = fieldsEl.querySelectorAll('.quick-bal-input[data-wallet]');
  let nextInit = null;

  if (inputs.length > 0) {
    const walletTargets = {};
    for (let i = 0; i < inputs.length; i++) {
      const input = inputs[i];
      const raw = input.value.trim().replace(',', '.');
      const val = raw === '' ? 0 : Number(raw);
      if (!Number.isFinite(val)) {
        showToast('Вкажіть коректну суму балансу.');
        return;
      }
      walletTargets[input.dataset.wallet] = Math.round(val * 100);
    }
    nextInit = computeAdjustedInitialBalances(state.expenses, state.settings, { walletTargets });
  } else {
    const singleInput = document.getElementById('quickBalanceSingleInput');
    if (!singleInput) return;
    const raw = singleInput.value.trim().replace(',', '.');
    const val = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(val)) {
      showToast('Вкажіть коректну суму балансу.');
      return;
    }
    nextInit = computeAdjustedInitialBalances(state.expenses, state.settings, {
      totalTargetCents: Math.round(val * 100)
    });
  }

  state.settings.walletInitialBalances = nextInit;
  await ExpenseDB.saveSetting('walletInitialBalances', nextInit);
  closeModal('balanceModal');
  if (typeof onSavedCallback === 'function') onSavedCallback();
  showToast('Баланс оновлено');
}

export function renderInputBudgetBar() {
  const bar = document.getElementById('inputBudgetBar');
  if (!bar) return;

  const overview = getCurrentBudgetOverview();
  if (!overview || overview.effectiveTotalCents <= 0) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }

  const masked = Boolean(state.settings.privacyMask);
  bar.hidden = false;
  bar.classList.toggle('is-over', overview.isOver);
  const clampedPct = Math.max(0, Math.min(100, overview.usedPct));
  const fillClass = overview.isOver
    ? 'progress-fill--over'
    : (overview.usedPct >= 85 ? 'progress-fill--warn' : 'progress-fill--ok');
  const labelText = overview.isOver
    ? `Перевищення: ${formatSensitiveMoney(Math.abs(overview.remainingCents), masked)}`
    : `Залишок бюджету: ${formatSensitiveMoney(overview.remainingCents, masked)}`;
  const dailyText = overview.isCurrentMonth && !overview.isOver
    ? `~${formatSensitiveMoney(overview.safeDailyCents, masked)}/день`
    : `${overview.usedPct.toFixed(0)}%`;

  bar.innerHTML = `
    <span class="budget-pill__row">
      <span>${escapeHtml(labelText)}</span>
      <span>${escapeHtml(dailyText)}</span>
    </span>
    <span class="progress-track progress-track--thin">
      <span class="progress-fill ${fillClass}" style="display:block;width:${clampedPct.toFixed(1)}%"></span>
    </span>
  `;
}

function renderPendingRecurringBanner() {
  const banner = document.getElementById('pendingRecurringBanner');
  if (!banner) return;

  const today = getLocalTodayISO();
  const currentMonth = today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10)) || 1;
  const overview = getCurrentBudgetOverview();
  const due = overview.recurringRows
    .filter((r) => !r.isPaid && (r.dayOfMonth || 1) <= todayDay)
    .slice(0, 3);

  if (due.length === 0 || state.editingId) {
    banner.hidden = true;
    banner.innerHTML = '';
    return;
  }

  const masked = Boolean(state.settings.privacyMask);
  banner.hidden = false;
  banner.innerHTML = due
    .map(
      (rec) => `
      <div class="pending-rec-row">
        <span>Очікує оплати: ${escapeHtml(rec.title)} (${escapeHtml(formatSensitiveMoney(rec.amountCents, masked))})</span>
        <button type="button" class="pending-rec-btn" data-action="pay-recurring" data-id="${escapeHtml(rec.id)}" data-month="${escapeHtml(currentMonth)}">Провести ✓</button>
      </div>
    `
    )
    .join('');
}

export function renderQuickTemplatesBar() {
  const bar = document.getElementById('quickTemplatesBar');
  if (!bar) return;

  const templates = state.settings.quickTemplates || [];
  if (templates.length === 0 || state.txType !== 'expense' || state.editingId) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }

  bar.hidden = false;
  bar.innerHTML = templates
    .map(
      (tpl) => `
      <div class="tpl-chip-wrap">
        <button type="button" class="tpl-chip" data-action="apply-template" data-id="${escapeHtml(tpl.id)}">
          <span>${escapeHtml(tpl.title)}</span>
          <span class="tpl-chip__amt">${escapeHtml(formatMoney(tpl.amountCents))}</span>
        </button>
        <button type="button" class="tpl-chip-del" data-action="delete-template" data-id="${escapeHtml(tpl.id)}" aria-label="Видалити шаблон ${escapeHtml(tpl.title)}">✕</button>
      </div>
    `
    )
    .join('');
}

function renderFxBar(rawEval) {
  const bar = document.getElementById('fxRateBar');
  const rateCodeEl = document.getElementById('fxRateCode');
  const rateInput = document.getElementById('fxRateInput');
  const convEl = document.getElementById('fxConvertedPreview');
  const curBtn = document.getElementById('currencyCycleBtn');
  const symEl = document.getElementById('amountCurrencySymbol');

  const cur = state.inputCurrency || 'UAH';
  const sym = CURRENCY_SYMBOLS[cur] || '₴';
  if (symEl) symEl.textContent = sym;
  if (curBtn) {
    curBtn.textContent = sym;
    curBtn.classList.toggle('is-fx', cur !== 'UAH');
  }

  if (!bar) return;
  if (cur === 'UAH' || state.isSplit) {
    bar.hidden = true;
    return;
  }

  bar.hidden = false;
  if (rateCodeEl) rateCodeEl.textContent = cur;
  const fxRates = state.settings.fxRates || DEFAULT_FX_RATES;
  const rateCents = Number(fxRates[cur]) || DEFAULT_FX_RATES[cur];
  if (rateInput && document.activeElement !== rateInput) {
    rateInput.value = centsToExpr(rateCents);
  }
  const uahCents = convertCurrencyToUahCents(Math.max(0, rawEval.totalCents), cur, fxRates);
  if (convEl) {
    convEl.textContent = `= ${formatMoney(uahCents)}`;
  }
}

function renderBudgetLiveWarning(uahCents) {
  const warnEl = document.getElementById('budgetLiveWarning');
  if (!warnEl) return;

  if (state.txType !== 'expense' || state.isSplit || uahCents <= 0 || !state.selectedCategoryId) {
    warnEl.hidden = true;
    warnEl.textContent = '';
    return;
  }

  const overview = getCurrentBudgetOverview();
  const row = overview.categoryRows.find((r) => r.categoryId === state.selectedCategoryId);
  if (!row || row.limitCents <= 0) {
    warnEl.hidden = true;
    warnEl.textContent = '';
    return;
  }

  let effectiveSpent = row.spentCents;
  if (state.editingId) {
    const oldExp = state.expenses.find((e) => e.id === state.editingId);
    if (oldExp && (!oldExp.type || oldExp.type === 'expense')) {
      (oldExp.items || []).forEach((it) => {
        if (it.categoryId === state.selectedCategoryId) {
          effectiveSpent -= it.amountCents || 0;
        }
      });
    }
  }

  const projected = effectiveSpent + uahCents;
  if (projected > row.limitCents) {
    const overBy = projected - row.limitCents;
    warnEl.hidden = false;
    warnEl.textContent = `⚠ Ліміт «${row.name}» буде перевищено на ${formatMoney(overBy)}`;
  } else {
    warnEl.hidden = true;
    warnEl.textContent = '';
  }
}

export function renderInputTab() {
  const editBanner = document.getElementById('editBanner');
  const singleAmountBox = document.getElementById('singleAmountBox');
  const splitContainer = document.getElementById('splitContainer');
  const splitToggleBtn = document.getElementById('splitToggleBtn');
  const saveBtn = document.getElementById('saveExpenseBtn');
  const saveTplBtn = document.getElementById('saveTemplateBtn');
  const amountLabel = document.getElementById('amountLabel');

  const isExpense = state.txType === 'expense';
  const isIncome = state.txType === 'income';
  const isTransfer = state.txType === 'transfer';
  const isDebt = state.txType === 'debt';

  document.querySelectorAll('#txTypeSegmented .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.type === state.txType);
  });

  if (editBanner) editBanner.hidden = !state.editingId;
  if (saveBtn) {
    if (state.editingId) saveBtn.textContent = 'Оновити запис';
    else if (isIncome) saveBtn.textContent = 'Зберегти дохід';
    else if (isTransfer) saveBtn.textContent = 'Виконати переказ';
    else if (isDebt) {
      if (state.debtAction === 'repay_in') saveBtn.textContent = 'Записати повернення';
      else if (state.debtAction === 'borrow') saveBtn.textContent = 'Записати отриманий борг';
      else if (state.debtAction === 'repay_out') saveBtn.textContent = 'Записати повернення боргу';
      else saveBtn.textContent = 'Записати видачу боргу';
    } else saveBtn.textContent = 'Зберегти';
  }
  if (saveTplBtn) saveTplBtn.hidden = !isExpense || state.isSplit;

  if (amountLabel) {
    if (isIncome) amountLabel.textContent = 'Сума доходу';
    else if (isTransfer) amountLabel.textContent = 'Сума переказу';
    else if (isDebt) {
      amountLabel.textContent = state.debtAction === 'repay_in' || state.debtAction === 'repay_out'
        ? 'Сума повернення'
        : 'Сума боргу';
    } else amountLabel.textContent = 'Сума';
  }
  if (splitToggleBtn) {
    splitToggleBtn.hidden = !isExpense;
    splitToggleBtn.setAttribute('aria-pressed', state.isSplit ? 'true' : 'false');
  }

  singleAmountBox.hidden = state.isSplit;
  splitContainer.hidden = !state.isSplit;

  let uahCents = 0;
  if (!state.isSplit) {
    const ev = evaluateExpression(state.expression);
    document.getElementById('amountExpression').textContent = formatExpressionDisplay(state.expression);
    const previewEl = document.getElementById('amountPreview');
    const sym = CURRENCY_SYMBOLS[state.inputCurrency] || '₴';
    if (ev.hasOperator && ev.isValid) {
      previewEl.textContent =
        state.inputCurrency === 'UAH'
          ? `= ${formatMoney(ev.totalCents)}`
          : `= ${(ev.totalCents / 100).toFixed(2).replace(/\.00$/, '')} ${sym}`;
      previewEl.hidden = false;
    } else {
      previewEl.hidden = true;
    }
    renderFxBar(ev);
    uahCents = convertCurrencyToUahCents(
      Math.max(0, ev.totalCents),
      state.inputCurrency,
      state.settings.fxRates
    );
    renderBudgetLiveWarning(uahCents);
  } else {
    renderSplitPanel();
    renderFxBar({ totalCents: 0 });
    renderBudgetLiveWarning(0);
  }

  const catSection = document.getElementById('categorySection');
  const subSection = document.getElementById('subcategorySection');
  const incSection = document.getElementById('incomeSourceSection');
  const trSection = document.getElementById('transferWalletsSection');
  const debtSection = document.getElementById('debtSection');
  const walletSection = document.getElementById('walletSection');
  const walletSectionLabel = document.getElementById('walletSectionLabel');

  if (catSection) catSection.hidden = !isExpense;
  if (subSection && !isExpense) subSection.hidden = true;
  if (incSection) incSection.hidden = !isIncome;
  if (trSection) trSection.hidden = !isTransfer;
  if (debtSection) debtSection.hidden = !isDebt;
  if (walletSection) {
    walletSection.hidden = isTransfer || !state.settings.walletsEnabled || (isDebt && state.debtSkipWallet);
  }
  if (walletSectionLabel) {
    if (isDebt) {
      if (state.debtAction === 'repay_in') walletSectionLabel.textContent = 'На яку картку / рахунок повернули';
      else if (state.debtAction === 'borrow') walletSectionLabel.textContent = 'На який рахунок отримав';
      else if (state.debtAction === 'repay_out') walletSectionLabel.textContent = 'З якого рахунку повернув';
      else walletSectionLabel.textContent = 'З якого рахунку дав';
    } else {
      walletSectionLabel.textContent = 'Рахунок';
    }
  }

  renderInputBalanceCard();
  renderInputBudgetBar();
  renderPendingRecurringBanner();
  renderQuickTemplatesBar();

  if (isExpense) renderCategoryAndSubcategory();
  if (isIncome) renderIncomeSources();
  if (isTransfer) renderTransferWallets();
  if (isDebt) renderDebtSection(uahCents);
  if (!isTransfer && !(isDebt && state.debtSkipWallet)) renderWallets();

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
  renderInputBalanceCard();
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

  const overview = getCurrentBudgetOverview();
  const masked = Boolean(state.settings.privacyMask);
  const gridEl = document.getElementById('categoryGrid');
  gridEl.innerHTML = state.categories
    .map((cat) => {
      const selected = cat.id === activeCategoryId;
      const bRow = overview.categoryRows.find((r) => r.categoryId === cat.id);
      let budgetHintHtml = '';
      if (bRow && bRow.limitCents > 0) {
        const txt = bRow.status === 'over'
          ? `−${formatSensitiveMoney(Math.abs(bRow.remainingCents), masked)}`
          : `ще ${formatSensitiveMoney(bRow.remainingCents, masked)}`;
        const cls = bRow.status === 'over' ? 'is-over' : (bRow.status === 'warn' ? 'is-warn' : '');
        budgetHintHtml = `<span class="cat-card__budget ${cls}">${escapeHtml(txt)}</span>`;
      }
      return `
        <button
          type="button"
          class="cat-card ${selected ? 'is-selected' : ''}"
          data-action="select-category"
          data-id="${escapeHtml(cat.id)}"
          aria-pressed="${selected ? 'true' : 'false'}"
        >
          <span class="cat-card__head">
            <span class="cat-card__title">${escapeHtml(cat.name)}</span>
            ${budgetHintHtml}
          </span>
          <span class="cat-card__arrow" aria-hidden="true">${selected ? CARD_CHECK_SVG : CARD_ARROW_SVG}</span>
          <span class="cat-card__art" aria-hidden="true">${getCategoryIllustrationSvg(cat)}</span>
        </button>
      `;
    })
    .join('');

  const subSection = document.getElementById('subcategorySection');
  const subGrid = document.getElementById('subcategoryGrid');
  const selectedCat = getCategoryById(activeCategoryId);

  if (state.txType === 'expense' && selectedCat && selectedCat.subcategories && selectedCat.subcategories.length > 0) {
    subSection.hidden = false;
    subGrid.innerHTML = selectedCat.subcategories
      .map((sub) => {
        const selected = sub === activeSubcategory;
        const subIcon = getSubcategoryIconSvg(selectedCat, sub);
        return `
          <button
            type="button"
            class="chip-btn ${subIcon ? 'chip-btn--icon' : ''} ${selected ? 'is-selected' : ''}"
            data-action="select-subcategory"
            data-name="${escapeHtml(sub)}"
            aria-pressed="${selected ? 'true' : 'false'}"
          >${subIcon ? `<span class="sub-ico" aria-hidden="true">${subIcon}</span>` : ''}${escapeHtml(sub)}</button>
        `;
      })
      .join('');
  } else {
    subSection.hidden = true;
    subGrid.innerHTML = '';
  }
}

function renderIncomeSources() {
  const grid = document.getElementById('incomeSourceGrid');
  if (!grid) return;
  const configured = Array.isArray(state.settings.incomeSources) && state.settings.incomeSources.length > 0
    ? state.settings.incomeSources
    : INCOME_SOURCES;
  const sources = (state.editingId && state.selectedIncomeSource && !configured.includes(state.selectedIncomeSource))
    ? configured.concat(state.selectedIncomeSource)
    : configured;
  if (!sources.includes(state.selectedIncomeSource)) {
    state.selectedIncomeSource = (state.settings.defaultIncomeSource && sources.includes(state.settings.defaultIncomeSource))
      ? state.settings.defaultIncomeSource
      : sources[0];
  }
  grid.innerHTML = sources.map((src) => {
    const selected = src === state.selectedIncomeSource;
    return `
      <button
        type="button"
        class="chip-btn ${selected ? 'is-selected' : ''}"
        data-action="select-income-source"
        data-name="${escapeHtml(src)}"
        aria-pressed="${selected ? 'true' : 'false'}"
      >${escapeHtml(src)}</button>
    `;
  }).join('');
}

function renderTransferWallets() {
  const fromGrid = document.getElementById('transferFromGrid');
  const toGrid = document.getElementById('transferToGrid');
  if (!fromGrid || !toGrid) return;

  const wallets = state.settings.wallets || [];
  const { balances } = computeWalletBalances(state.expenses, state.settings);
  const masked = Boolean(state.settings.privacyMask);

  const renderBtn = (w, selected, action) => {
    const wIcon = getWalletIconSvg(w, state.settings.walletIcons);
    return `
      <button
        type="button"
        class="tile-btn wallet-btn-stacked ${selected ? 'is-selected' : ''}"
        data-action="${action}"
        data-name="${escapeHtml(w)}"
        aria-pressed="${selected ? 'true' : 'false'}"
      >
        <span class="wallet-btn__head">
          <span class="inline-wallet-icon" aria-hidden="true">${wIcon}</span>
          <span>${escapeHtml(w)}</span>
        </span>
        <span class="wallet-btn__bal">${escapeHtml(formatSensitiveMoney(balances[w] || 0, masked))}</span>
      </button>
    `;
  };

  fromGrid.innerHTML = wallets.map((w) => renderBtn(w, w === state.selectedWallet, 'select-transfer-from')).join('');
  toGrid.innerHTML = wallets.map((w) => renderBtn(w, w === state.transferToWallet, 'select-transfer-to')).join('');
}

function renderDebtPersonLiveWidgets(draftUahCents) {
  const chipsEl = document.getElementById('debtPeopleChips');
  const fillBtn = document.getElementById('debtFillRemainingBtn');
  const hintEl = document.getElementById('debtPersonBalanceHint');
  const masked = Boolean(state.settings.privacyMask);
  const overview = computeDebtOverview(state.expenses, state.settings.debtContacts);
  const action = DEBT_ACTIONS.includes(state.debtAction) ? state.debtAction : 'lend';
  const selectedKey = normalizePersonKey(state.debtPerson);

  if (chipsEl) {
    const prioritized = overview.people.slice().sort((a, b) => {
      const aMatch = (action === 'repay_in' && a.netCents > 0) || (action === 'repay_out' && a.netCents < 0);
      const bMatch = (action === 'repay_in' && b.netCents > 0) || (action === 'repay_out' && b.netCents < 0);
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      const aActive = a.netCents !== 0;
      const bActive = b.netCents !== 0;
      if (aActive !== bActive) return aActive ? -1 : 1;
      return b.absNetCents - a.absNetCents;
    }).slice(0, 12);

    if (prioritized.length === 0) {
      chipsEl.hidden = true;
      chipsEl.innerHTML = '';
    } else {
      chipsEl.hidden = false;
      chipsEl.innerHTML = prioritized
        .map((p) => {
          const isSelected = Boolean(selectedKey && p.key === selectedKey);
          const amtText = p.netCents > 0
            ? ` · +${formatSensitiveMoney(p.netCents, masked)}`
            : (p.netCents < 0 ? ` · −${formatSensitiveMoney(Math.abs(p.netCents), masked)}` : '');
          return `
            <button
              type="button"
              class="chip-btn ${isSelected ? 'is-selected' : ''}"
              data-action="select-debt-person"
              data-name="${escapeHtml(p.person)}"
              aria-pressed="${isSelected ? 'true' : 'false'}"
            >${escapeHtml(p.person + amtText)}</button>
          `;
        })
        .join('');
    }
  }

  let baseNetCents = 0;
  let matchedPerson = null;
  if (selectedKey) {
    matchedPerson = overview.people.find((p) => p.key === selectedKey) || null;
    baseNetCents = matchedPerson ? matchedPerson.netCents : 0;
    if (state.editingId) {
      const oldExp = state.expenses.find((e) => e.id === state.editingId);
      if (oldExp && oldExp.type === 'debt' && normalizePersonKey(oldExp.debtPerson) === selectedKey) {
        baseNetCents -= getDebtPersonDeltaCents(oldExp);
      }
    }
  }

  if (fillBtn) {
    if (selectedKey && action === 'repay_in' && baseNetCents > 0) {
      fillBtn.hidden = false;
      fillBtn.dataset.cents = String(baseNetCents);
      fillBtn.textContent = `Увесь борг: ${formatSensitiveMoney(baseNetCents, masked)}`;
    } else if (selectedKey && action === 'repay_out' && baseNetCents < 0) {
      const oweAbs = Math.abs(baseNetCents);
      fillBtn.hidden = false;
      fillBtn.dataset.cents = String(oweAbs);
      fillBtn.textContent = `Увесь борг: ${formatSensitiveMoney(oweAbs, masked)}`;
    } else {
      fillBtn.hidden = true;
      fillBtn.textContent = '';
      delete fillBtn.dataset.cents;
    }
  }

  if (hintEl) {
    if (!selectedKey) {
      hintEl.hidden = true;
      hintEl.textContent = '';
      return;
    }

    const formatSaldo = (cents) => {
      if (cents === 0) return 'розрахувались (0 ₴)';
      if (cents > 0) return `винен мені: ${formatSensitiveMoney(cents, masked)}`;
      return `я винен: ${formatSensitiveMoney(Math.abs(cents), masked)}`;
    };

    const meta = DEBT_ACTION_META[action] || DEBT_ACTION_META.lend;
    const parts = [];
    if (matchedPerson || baseNetCents !== 0) {
      parts.push(`Зараз ${formatSaldo(baseNetCents)}`);
    } else {
      parts.push('Новий контакт для боргів');
    }

    if (draftUahCents > 0) {
      const projectedNet = baseNetCents + meta.personDeltaSign * draftUahCents;
      if (projectedNet === 0) {
        parts.push('Після операції: борг буде закрито (0 ₴) ✓');
      } else {
        parts.push(`Після операції ${formatSaldo(projectedNet)}`);
      }
    }

    hintEl.hidden = false;
    hintEl.textContent = parts.join(' → ');
  }
}

function renderDebtSection(draftUahCents) {
  const action = DEBT_ACTIONS.includes(state.debtAction) ? state.debtAction : 'lend';
  document.querySelectorAll('#debtActionGrid .debt-action-btn').forEach((btn) => {
    const isSelected = btn.dataset.debtAction === action;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
  });

  const personLabel = document.getElementById('debtPersonLabel');
  if (personLabel) {
    if (action === 'repay_in') personLabel.textContent = 'Хто повернув борг';
    else if (action === 'borrow') personLabel.textContent = 'У кого взяв у борг';
    else if (action === 'repay_out') personLabel.textContent = 'Кому повернув борг';
    else personLabel.textContent = 'Кому дав у борг';
  }

  const personInput = document.getElementById('debtPersonInput');
  if (personInput && document.activeElement !== personInput) {
    personInput.value = state.debtPerson || '';
  }

  const skipBtn = document.getElementById('debtSkipWalletBtn');
  if (skipBtn) {
    const active = Boolean(state.debtSkipWallet);
    skipBtn.classList.toggle('is-active', active);
    skipBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  renderDebtPersonLiveWidgets(draftUahCents);
}

export function renderWallets() {
  const section = document.getElementById('walletSection');
  const grid = document.getElementById('walletGrid');
  if (!section || !grid) return;
  if (!state.settings.walletsEnabled || state.txType === 'transfer' || (state.txType === 'debt' && state.debtSkipWallet)) {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  const wallets = state.settings.wallets || [];
  if (!wallets.includes(state.selectedWallet)) {
    state.selectedWallet = wallets[0] || '';
  }

  const { balances } = computeWalletBalances(state.expenses, state.settings);
  const masked = Boolean(state.settings.privacyMask);

  grid.innerHTML = wallets
    .map((wallet) => {
      const selected = wallet === state.selectedWallet;
      const wIcon = getWalletIconSvg(wallet, state.settings.walletIcons);
      return `
        <button
          type="button"
          class="tile-btn wallet-btn-stacked ${selected ? 'is-selected' : ''}"
          data-action="select-wallet"
          data-name="${escapeHtml(wallet)}"
          aria-pressed="${selected ? 'true' : 'false'}"
        >
          <span class="wallet-btn__head">
            <span class="inline-wallet-icon" aria-hidden="true">${wIcon}</span>
            <span>${escapeHtml(wallet)}</span>
          </span>
          <span class="wallet-btn__bal">${escapeHtml(formatSensitiveMoney(balances[wallet] || 0, masked))}</span>
        </button>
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
  triggerHaptic(state.settings.hapticsEnabled !== false, 10);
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

export async function saveCurrentAsTemplate() {
  if (state.txType !== 'expense' || state.isSplit) return;
  const ev = evaluateExpression(state.expression);
  if (!ev.isValid || ev.totalCents <= 0) {
    showToast('Введіть суму для шаблону.');
    return;
  }
  const uahCents = convertCurrencyToUahCents(ev.totalCents, state.inputCurrency, state.settings.fxRates);
  const cat = getCategoryById(state.selectedCategoryId);
  if (!cat) {
    showToast('Оберіть категорію.');
    return;
  }
  const comment = document.getElementById('expenseComment').value.trim();
  const title = comment
    ? comment.replace(/#[\p{L}\p{N}_-]+/gu, '').trim() || comment
    : (state.selectedSubcategory || cat.name);

  const tpl = {
    id: ExpenseDB.generateId('tpl'),
    title: title.slice(0, 28),
    amountCents: uahCents,
    categoryId: cat.id,
    categoryName: cat.name,
    subcategory: state.selectedSubcategory || '',
    wallet: state.settings.walletsEnabled ? (state.selectedWallet || '') : '',
    comment
  };

  const next = (state.settings.quickTemplates || []).concat(tpl).slice(-24);
  state.settings.quickTemplates = next;
  await ExpenseDB.saveSetting('quickTemplates', next);
  renderQuickTemplatesBar();
  showToast(`Шаблон «${tpl.title}» збережено`);
}

export function applyQuickTemplate(tplId) {
  const tpl = (state.settings.quickTemplates || []).find((t) => t.id === tplId);
  if (!tpl) return;
  state.txType = 'expense';
  state.isSplit = false;
  state.inputCurrency = 'UAH';
  state.expression = centsToExpr(tpl.amountCents);
  const cat = getCategoryById(tpl.categoryId) || state.categories.find((c) => c.name === tpl.categoryName);
  if (cat) {
    state.selectedCategoryId = cat.id;
    state.selectedSubcategory = tpl.subcategory || '';
  }
  if (tpl.wallet && state.settings.wallets.includes(tpl.wallet)) {
    state.selectedWallet = tpl.wallet;
  }
  document.getElementById('expenseComment').value = tpl.comment || '';
  renderInputTab();
  showToast(`Шаблон: ${tpl.title}`);
}

export async function deleteQuickTemplate(tplId) {
  const next = (state.settings.quickTemplates || []).filter((t) => t.id !== tplId);
  state.settings.quickTemplates = next;
  await ExpenseDB.saveSetting('quickTemplates', next);
  renderQuickTemplatesBar();
}

export function resetInputForm() {
  state.editingId = null;
  state.editingCreatedAt = null;
  state.expression = '0';
  state.inputCurrency = 'UAH';
  state.isSplit = false;
  state.splitTotalExpr = '0';
  state.splitParts = [];
  state.splitTarget = 'total';
  state.selectedSubcategory = '';
  state.selectedWallet = state.settings.defaultWallet || (state.settings.wallets[0] || '');
  state.selectedIncomeSource = state.settings.defaultIncomeSource ||
    (state.settings.incomeSources && state.settings.incomeSources[0]) ||
    INCOME_SOURCES[0];
  state.debtPerson = '';
  state.debtSkipWallet = false;

  const dateEl = document.getElementById('expenseDate');
  const commentEl = document.getElementById('expenseComment');
  const debtPersonEl = document.getElementById('debtPersonInput');
  if (dateEl) dateEl.value = getLocalTodayISO();
  if (commentEl) commentEl.value = '';
  if (debtPersonEl) debtPersonEl.value = '';
  renderInputTab();
}

function populateFormFromExpense(exp, { asCopy = false } = {}) {
  state.editingId = asCopy ? null : exp.id;
  state.editingCreatedAt = asCopy ? null : exp.createdAt;
  state.inputCurrency = 'UAH';
  state.txType = exp.type === 'income' || exp.type === 'transfer' || exp.type === 'debt' ? exp.type : 'expense';
  document.getElementById('expenseDate').value = asCopy ? getLocalTodayISO() : exp.date;
  document.getElementById('expenseComment').value = exp.comment || '';
  state.selectedWallet = exp.wallet || state.settings.defaultWallet || (state.settings.wallets[0] || '');

  if (state.txType === 'debt') {
    state.isSplit = false;
    state.splitParts = [];
    state.expression = centsToExpr(exp.amountCents);
    state.debtAction = DEBT_ACTIONS.includes(exp.debtAction) ? exp.debtAction : 'lend';
    state.debtPerson = String(
      exp.debtPerson || (exp.items && exp.items[0] && exp.items[0].categoryName) || ''
    ).trim();
    state.debtSkipWallet = Boolean(exp.skipWallet);
    const debtPersonEl = document.getElementById('debtPersonInput');
    if (debtPersonEl) debtPersonEl.value = state.debtPerson;
    return;
  }

  if (state.txType === 'income') {
    state.isSplit = false;
    state.splitParts = [];
    state.expression = centsToExpr(exp.amountCents);
    state.selectedIncomeSource = exp.incomeSource ||
      (exp.items[0] && exp.items[0].categoryName) ||
      state.settings.defaultIncomeSource ||
      (state.settings.incomeSources && state.settings.incomeSources[0]) ||
      INCOME_SOURCES[0];
    return;
  }

  if (state.txType === 'transfer') {
    state.isSplit = false;
    state.splitParts = [];
    state.expression = centsToExpr(exp.amountCents);
    state.transferToWallet = exp.toWallet || (exp.items[0] && exp.items[0].subcategory) || (state.settings.wallets[1] || state.settings.wallets[0] || '');
    return;
  }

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
  const now = Date.now();
  const isEditing = Boolean(state.editingId);
  const baseId = isEditing ? state.editingId : ExpenseDB.generateId('exp');
  const createdAt = isEditing && state.editingCreatedAt ? state.editingCreatedAt : now;

  let record = null;
  let newDebtContactToSave = '';

  if (state.txType === 'income' || state.txType === 'transfer' || state.txType === 'debt') {
    const ev = evaluateExpression(state.expression);
    if (!ev.isValid || ev.totalCents <= 0) {
      showToast('Введіть суму більше 0.');
      return;
    }
    const isFx = state.inputCurrency !== 'UAH';
    const fxRates = state.settings.fxRates || DEFAULT_FX_RATES;
    const rateCents = isFx ? (Number(fxRates[state.inputCurrency]) || DEFAULT_FX_RATES[state.inputCurrency]) : 0;
    const uahCents = convertCurrencyToUahCents(ev.totalCents, state.inputCurrency, fxRates);
    const currencyMeta = isFx ? { code: state.inputCurrency, originalCents: ev.totalCents, rateCents } : null;

    if (state.txType === 'income') {
      const wallet = state.settings.walletsEnabled ? (state.selectedWallet || '') : '';
      record = {
        id: baseId,
        type: 'income',
        date: dateVal,
        amountCents: uahCents,
        amount: uahCents / 100,
        wallet,
        incomeSource: state.selectedIncomeSource ||
          state.settings.defaultIncomeSource ||
          (state.settings.incomeSources && state.settings.incomeSources[0]) ||
          INCOME_SOURCES[0],
        comment,
        currencyMeta,
        createdAt,
        updatedAt: now
      };
    } else if (state.txType === 'debt') {
      const personInput = document.getElementById('debtPersonInput');
      const personName = String((personInput ? personInput.value : '') || state.debtPerson || '')
        .trim()
        .slice(0, 50);
      if (!personName) {
        showToast("Вкажіть ім'я людини.");
        if (personInput) personInput.focus();
        return;
      }
      const skipWallet = Boolean(state.debtSkipWallet);
      const wallet = (!skipWallet && state.settings.walletsEnabled) ? (state.selectedWallet || '') : '';
      const debtAction = DEBT_ACTIONS.includes(state.debtAction) ? state.debtAction : 'lend';
      record = {
        id: baseId,
        type: 'debt',
        debtAction,
        debtPerson: personName,
        skipWallet,
        date: dateVal,
        amountCents: uahCents,
        amount: uahCents / 100,
        wallet,
        comment,
        currencyMeta,
        createdAt,
        updatedAt: now
      };
      const existingContacts = Array.isArray(state.settings.debtContacts) ? state.settings.debtContacts : [];
      if (!existingContacts.some((c) => normalizePersonKey(c) === normalizePersonKey(personName))) {
        newDebtContactToSave = personName;
      }
    } else {
      if (!state.selectedWallet || !state.transferToWallet || state.selectedWallet === state.transferToWallet) {
        showToast('Оберіть різні рахунки для переказу.');
        return;
      }
      record = {
        id: baseId,
        type: 'transfer',
        date: dateVal,
        amountCents: uahCents,
        amount: uahCents / 100,
        wallet: state.selectedWallet,
        toWallet: state.transferToWallet,
        comment,
        currencyMeta,
        createdAt,
        updatedAt: now
      };
    }
  } else {
    const wallet = state.settings.walletsEnabled ? (state.selectedWallet || '') : '';
    let items = [];
    let currencyMeta = null;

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
      const isFx = state.inputCurrency !== 'UAH';
      const fxRates = state.settings.fxRates || DEFAULT_FX_RATES;
      const rateCents = isFx ? (Number(fxRates[state.inputCurrency]) || DEFAULT_FX_RATES[state.inputCurrency]) : 0;
      const uahCents = convertCurrencyToUahCents(ev.totalCents, state.inputCurrency, fxRates);
      currencyMeta = isFx ? { code: state.inputCurrency, originalCents: ev.totalCents, rateCents } : null;

      items = [
        {
          categoryId: cat.id,
          categoryName: cat.name,
          subcategory: state.selectedSubcategory || '',
          amountCents: uahCents,
          amount: uahCents / 100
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
    record = {
      id: baseId,
      type: 'expense',
      date: dateVal,
      amountCents: totalCents,
      amount: totalCents / 100,
      isSplit: items.length > 1,
      items,
      wallet,
      comment,
      currencyMeta,
      createdAt,
      updatedAt: now
    };
  }

  try {
    await ExpenseDB.saveExpense(record);
    if (newDebtContactToSave) {
      const nextContacts = (state.settings.debtContacts || []).concat(newDebtContactToSave);
      state.settings.debtContacts = nextContacts;
      await ExpenseDB.saveSetting('debtContacts', nextContacts);
    }
    state.expenses = await ExpenseDB.getAllExpenses();
    resetInputForm();
    if (typeof onSavedCallback === 'function') onSavedCallback();
    showToast(isEditing ? 'Запис оновлено' : `Збережено: ${formatMoney(record.amountCents)}`);
  } catch (err) {
    showToast(err && err.message ? err.message : 'Не вдалося зберегти запис.');
  }
}
