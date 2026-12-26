import {
  escapeHtml,
  formatMonthLabel,
  formatDayHeading,
  formatMoney,
  formatCommentHtml
} from '../utils.js';
import {
  state,
  getFilteredHistoryExpenses,
  getMatchingExpenseCents
} from '../state.js';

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
  return '';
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
        : 'За вибраний період витрат ще немає.'
    }</div>`;
    return;
  }

  const periodTotalCents = filtered.reduce(
    (sum, e) => sum + getMatchingExpenseCents(e, state.historyFilter),
    0
  );
  summaryEl.hidden = false;
  summaryEl.innerHTML = `
    <span>Записів: ${filtered.length}</span>
    <span>Разом: ${escapeHtml(formatMoney(periodTotalCents))}</span>
  `;

  // Пагінація: показуємо перші historyVisibleLimit записів
  const visibleItems = filtered.slice(0, state.historyVisibleLimit);

  // Групування за днем
  const groups = new Map();
  visibleItems.forEach((exp) => {
    if (!groups.has(exp.date)) groups.set(exp.date, []);
    groups.get(exp.date).push(exp);
  });

  const html = [];
  groups.forEach((dayItems, dateIso) => {
    const dayTotalCents = dayItems.reduce(
      (sum, e) => sum + getMatchingExpenseCents(e, state.historyFilter),
      0
    );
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
