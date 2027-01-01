import { DEBT_ACTION_META } from '../constants.js';
import {
  escapeHtml,
  formatMonthLabel,
  formatDayHeading,
  formatMoney,
  formatSensitiveMoney,
  formatCommentHtml
} from '../utils.js';
import {
  state,
  getFilteredHistoryExpenses,
  getMatchingExpenseCents
} from '../state.js';
import { getWalletIconSvg, getSubcategoryIconSvg } from '../illustrations.js';

function getActiveFilterLabel(filter) {
  if (!filter) return '';
  if (filter.type === 'category') return `Категорія: ${filter.categoryName}`;
  if (filter.type === 'subcategory') {
    const subLabel = filter.subcategory || 'Без підкатегорії';
    return `${filter.categoryName} · ${subLabel}`;
  }
  if (filter.type === 'wallet') {
    return `Рахунок: ${filter.wallet || 'Без рахунку'}`;
  }
  if (filter.type === 'date') {
    return `Дата: ${filter.date}`;
  }
  if (filter.type === 'txType') {
    if (filter.txType === 'income') return 'Доходи';
    if (filter.txType === 'transfer') return 'Перекази';
    if (filter.txType === 'debt') return 'Борги';
    return 'Витрати';
  }
  if (filter.type === 'debtPerson') {
    return `Борг: ${filter.person || ''}`;
  }
  return '';
}

function renderExpenseCardHtml(exp) {
  const txType = exp.type || 'expense';
  const isIncome = txType === 'income';
  const isTransfer = txType === 'transfer';
  const isDebt = txType === 'debt';
  const isSplit = !isIncome && !isTransfer && !isDebt && exp.isSplit && exp.items.length > 1;
  let bodyHtml = '';

  if (isIncome) {
    const source = exp.incomeSource || (exp.items[0] && exp.items[0].categoryName) || 'Дохід';
    bodyHtml = `
      <div class="expense-card__main">
        <div class="expense-card__info">
          <div class="expense-card__title">${escapeHtml(source)}</div>
          <div class="expense-card__sub">Дохід</div>
        </div>
        <div class="expense-card__amount expense-card__amount--income">+${escapeHtml(formatMoney(exp.amountCents))}</div>
      </div>
    `;
  } else if (isTransfer) {
    const fromW = exp.wallet || '—';
    const toW = exp.toWallet || (exp.items[0] && exp.items[0].subcategory) || '—';
    bodyHtml = `
      <div class="expense-card__main">
        <div class="expense-card__info">
          <div class="expense-card__title">Переказ</div>
          <div class="expense-card__sub">${escapeHtml(fromW)} → ${escapeHtml(toW)}</div>
        </div>
        <div class="expense-card__amount">⇄ ${escapeHtml(formatMoney(exp.amountCents))}</div>
      </div>
    `;
  } else if (isDebt) {
    const meta = DEBT_ACTION_META[exp.debtAction] || DEBT_ACTION_META.lend;
    const person = exp.debtPerson || (exp.items[0] && exp.items[0].categoryName) || 'Борг';
    const signPrefix = exp.skipWallet ? '' : (meta.walletInflow ? '+' : '−');
    const amountCls = !exp.skipWallet && meta.walletInflow ? 'expense-card__amount--income' : '';
    const subText = exp.skipWallet ? `${meta.label} · старий борг` : meta.label;
    bodyHtml = `
      <div class="expense-card__main">
        <div class="expense-card__info">
          <div class="expense-card__title">${escapeHtml(person)}</div>
          <div class="expense-card__sub">${escapeHtml(subText)}</div>
        </div>
        <div class="expense-card__amount ${amountCls}">${escapeHtml(signPrefix + formatMoney(exp.amountCents))}</div>
      </div>
    `;
  } else if (isSplit) {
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
    const firstCat = state.categories.find((c) => c.id === first.categoryId) ||
      state.categories.find((c) => c.name === first.categoryName);
    const firstSubIcon = first.subcategory ? getSubcategoryIconSvg(firstCat, first.subcategory) : '';
    bodyHtml = `
      <div class="expense-card__main">
        <div class="expense-card__info">
          <div class="expense-card__title">${escapeHtml(first.categoryName)}</div>
          ${first.subcategory ? `<div class="expense-card__sub">${firstSubIcon ? `<span class="sub-ico sub-ico--sm" aria-hidden="true">${firstSubIcon}</span>` : ''}${escapeHtml(first.subcategory)}</div>` : ''}
        </div>
        <div class="expense-card__amount">${escapeHtml(formatMoney(exp.amountCents))}</div>
      </div>
    `;
  }

  const badges = [];
  if (isIncome) badges.push('<span class="badge badge--income">Дохід</span>');
  if (isTransfer) badges.push('<span class="badge badge--transfer">Переказ</span>');
  if (isDebt) {
    badges.push('<span class="badge badge--debt">Борг</span>');
    if (exp.skipWallet) {
      badges.push('<span class="badge">Без зміни картки</span>');
    }
  }
  if (!isTransfer && !(isDebt && exp.skipWallet) && exp.wallet) {
    const wIcon = getWalletIconSvg(exp.wallet, state.settings.walletIcons);
    badges.push(`<span class="badge badge--wallet"><span class="inline-wallet-icon" aria-hidden="true">${wIcon}</span>${escapeHtml(exp.wallet)}</span>`);
  }
  if (isSplit) badges.push('<span class="badge badge--strong">Спліт</span>');
  if (exp.currencyMeta && exp.currencyMeta.code) {
    const sym = exp.currencyMeta.code === 'USD' ? '$' : '€';
    const orig = (exp.currencyMeta.originalCents / 100).toFixed(2).replace(/\.00$/, '');
    badges.push(`<span class="badge">${orig} ${sym}</span>`);
  }

  const cardExtraClass = isIncome
    ? 'expense-card--income'
    : (isTransfer ? 'expense-card--transfer' : (isDebt ? 'expense-card--debt' : ''));

  return `
    <article class="expense-card ${cardExtraClass}" data-id="${escapeHtml(exp.id)}">
      ${bodyHtml}
      ${exp.comment ? `<div class="expense-card__comment">${formatCommentHtml(exp.comment, true)}</div>` : ''}
      ${badges.length > 0 ? `<div class="expense-card__badges">${badges.join('')}</div>` : ''}
      <div class="expense-card__actions expense-card__actions--triple">
        <button type="button" class="btn btn--outline btn--compact" data-action="edit-expense" data-id="${escapeHtml(exp.id)}">Редагувати</button>
        <button type="button" class="btn btn--outline btn--compact" data-action="duplicate-expense" data-id="${escapeHtml(exp.id)}">Дублювати</button>
        <button type="button" class="btn btn--ghost btn--compact" data-action="delete-expense" data-id="${escapeHtml(exp.id)}">Видалити</button>
      </div>
    </article>
  `;
}

export function renderHistoryTab() {
  const monthLabelEl = document.getElementById('historyMonthLabel');
  const monthInputEl = document.getElementById('historyMonthInput');
  const allBtn = document.getElementById('historyAllMonthsBtn');
  const clearSearchBtn = document.getElementById('historySearchClearBtn');
  const activeFilterEl = document.getElementById('historyActiveFilter');
  const summaryEl = document.getElementById('historySummary');
  const listEl = document.getElementById('historyList');
  const masked = Boolean(state.settings.privacyMask);

  if (monthInputEl) monthInputEl.value = state.historyMonth;
  if (monthLabelEl) {
    monthLabelEl.textContent = state.historyAllMonths
      ? 'Усі місяці'
      : formatMonthLabel(state.historyMonth);
  }
  if (allBtn) {
    allBtn.setAttribute('aria-pressed', state.historyAllMonths ? 'true' : 'false');
  }
  if (clearSearchBtn) {
    clearSearchBtn.hidden = !state.historyQuery;
  }

  if (activeFilterEl) {
    const label = getActiveFilterLabel(state.historyFilter);
    if (label) {
      activeFilterEl.hidden = false;
      activeFilterEl.innerHTML = `
        <span>Фільтр: ${escapeHtml(label)}</span>
        <button type="button" class="active-filter-bar__reset" data-action="clear-history-filter">Скинути ✕</button>
      `;
    } else {
      activeFilterEl.hidden = true;
      activeFilterEl.innerHTML = '';
    }
  }

  const filtered = getFilteredHistoryExpenses();

  if (filtered.length === 0) {
    summaryEl.hidden = true;
    const hasFilter = Boolean(state.historyQuery.trim() || state.historyFilter);
    listEl.innerHTML = `<div class="empty-state">${
      hasFilter
        ? 'За вашим фільтром нічого не знайдено.'
        : 'За вибраний період операцій ще немає.'
    }</div>`;
    return;
  }

  const periodTotalCents = filtered.reduce((sum, e) => {
    if ((e.type === 'transfer' || e.type === 'debt') && !state.historyFilter) return sum;
    return sum + getMatchingExpenseCents(e, state.historyFilter);
  }, 0);
  summaryEl.hidden = false;
  summaryEl.innerHTML = `
    <span>Записів: ${filtered.length}</span>
    <span>Разом: ${escapeHtml(formatSensitiveMoney(periodTotalCents, masked))}</span>
  `;

  const visibleItems = filtered.slice(0, state.historyVisibleLimit);

  const groups = new Map();
  visibleItems.forEach((exp) => {
    if (!groups.has(exp.date)) groups.set(exp.date, []);
    groups.get(exp.date).push(exp);
  });

  const html = [];
  groups.forEach((dayItems, dateIso) => {
    const dayExpenseCents = dayItems.reduce((sum, e) => {
      if (e.type === 'income' || e.type === 'transfer' || e.type === 'debt') return sum;
      return sum + getMatchingExpenseCents(e, state.historyFilter);
    }, 0);
    const cardsHtml = dayItems.map((exp) => renderExpenseCardHtml(exp)).join('');
    html.push(`
      <section class="day-group">
        <div class="day-header">
          <span class="day-header__date">${escapeHtml(formatDayHeading(dateIso))}</span>
          <span class="day-header__total">${escapeHtml(formatSensitiveMoney(dayExpenseCents, masked))}</span>
        </div>
        ${cardsHtml}
      </section>
    `);
  });

  const remaining = filtered.length - visibleItems.length;
  if (remaining > 0) {
    html.push(`
      <button type="button" class="btn btn--outline btn--block" data-action="history-load-more">
        Показати ще (${remaining})
      </button>
    `);
  }

  listEl.innerHTML = html.join('');
}
