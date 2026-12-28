import { DEBT_ACTION_META } from '../constants.js';
import {
  escapeHtml,
  formatSensitiveMoney,
  formatCommentHtml
} from '../utils.js';
import { state, computeDebtOverview } from '../state.js';
import { getWalletIconSvg } from '../illustrations.js';

function getActionArrowAndLabel(debtAction) {
  const meta = DEBT_ACTION_META[debtAction] || DEBT_ACTION_META.lend;
  const arrow = meta.walletInflow ? '↙' : '↗';
  return `${arrow} ${meta.label}`;
}

function getSignedBalanceText(cents, masked) {
  if (cents > 0) return `+${formatSensitiveMoney(cents, masked)}`;
  return formatSensitiveMoney(cents, masked);
}

function getPersonStatusLabel(person) {
  if (person.netCents > 0) return 'Винен мені';
  if (person.netCents < 0) return 'Я винен';
  if (person.txCount > 0) return 'Розрахувались ✓';
  return 'Немає операцій';
}

function getPersonInitial(name) {
  const clean = String(name || '').trim();
  return clean ? clean.charAt(0).toUpperCase() : '?';
}

function renderSummaryCard(overview, masked) {
  const card = document.getElementById('debtsSummaryCard');
  if (!card) return;

  const saldoClass = overview.netDebtBalanceCents > 0
    ? 'cashflow-cell__val--income'
    : (overview.netDebtBalanceCents < 0 ? 'debt-val--owe' : '');

  card.innerHTML = `
    <span class="metric-card__label">Баланс боргів</span>
    <div class="cashflow-grid">
      <div class="cashflow-cell">
        <span class="cashflow-cell__label">Мені винні</span>
        <span class="cashflow-cell__val cashflow-cell__val--income">+${escapeHtml(formatSensitiveMoney(overview.totalOwedToMeCents, masked))}</span>
        <span class="field-hint">${overview.owedToMeCount} люд.</span>
      </div>
      <div class="cashflow-cell">
        <span class="cashflow-cell__label">Я винен</span>
        <span class="cashflow-cell__val ${overview.totalIOweCents > 0 ? 'debt-val--owe' : ''}">${escapeHtml(overview.totalIOweCents > 0 ? `−${formatSensitiveMoney(overview.totalIOweCents, masked)}` : formatSensitiveMoney(0, masked))}</span>
        <span class="field-hint">${overview.iOweCount} люд.</span>
      </div>
      <div class="cashflow-cell">
        <span class="cashflow-cell__label">Сальдо</span>
        <span class="cashflow-cell__val ${saldoClass}">${escapeHtml(getSignedBalanceText(overview.netDebtBalanceCents, masked))}</span>
        <span class="field-hint">${overview.settledCount > 0 ? `закрито: ${overview.settledCount}` : 'загалом'}</span>
      </div>
    </div>
    <button type="button" class="btn btn--solid btn--block" data-action="open-debt-input">
      + Записати борг / повернення
    </button>
  `;
}

function renderHistoryRowHtml(rec, masked) {
  const meta = DEBT_ACTION_META[rec.debtAction] || DEBT_ACTION_META.lend;
  const actionText = getActionArrowAndLabel(rec.debtAction);
  const signPrefix = rec.skipWallet ? '' : (meta.walletInflow ? '+' : '−');
  const amtClass = rec.skipWallet
    ? ''
    : (meta.walletInflow ? 'debt-history-row__amt--in' : 'debt-history-row__amt--out');

  const badges = [];
  if (rec.skipWallet) {
    badges.push('<span class="badge badge--debt">Старий борг</span>');
  } else if (rec.wallet) {
    const wIcon = getWalletIconSvg(rec.wallet, state.settings.walletIcons);
    badges.push(`<span class="badge badge--wallet"><span class="inline-wallet-icon" aria-hidden="true">${wIcon}</span>${escapeHtml(rec.wallet)}</span>`);
  }
  if (rec.currencyMeta && rec.currencyMeta.code) {
    const sym = rec.currencyMeta.code === 'USD' ? '$' : '€';
    const orig = (rec.currencyMeta.originalCents / 100).toFixed(2).replace(/\.00$/, '');
    badges.push(`<span class="badge">${orig} ${sym}</span>`);
  }

  return `
    <div class="debt-history-row">
      <div class="debt-history-row__top">
        <div class="debt-history-row__info">
          <span class="debt-history-row__title">${escapeHtml(actionText)}</span>
          <span class="debt-history-row__date">${escapeHtml(rec.date)}</span>
        </div>
        <strong class="debt-history-row__amt ${amtClass}">${escapeHtml(signPrefix + formatSensitiveMoney(rec.amountCents, masked))}</strong>
      </div>
      ${rec.comment ? `<div class="debt-history-row__comment">${formatCommentHtml(rec.comment, true)}</div>` : ''}
      <div class="debt-history-row__foot">
        <div class="debt-history-row__badges">${badges.join('')}</div>
        <div class="debt-history-row__actions">
          <button type="button" class="icon-btn debt-row-icon-btn" data-action="edit-expense" data-id="${escapeHtml(rec.id)}" aria-label="Редагувати операцію" title="Редагувати">✎</button>
          <button type="button" class="icon-btn debt-row-icon-btn" data-action="delete-expense" data-id="${escapeHtml(rec.id)}" aria-label="Видалити операцію" title="Видалити">✕</button>
        </div>
      </div>
    </div>
  `;
}

function renderPersonCardHtml(p, masked) {
  const isOpen = state.openDebtPeople.has(p.key);
  const isEditing = state.editingDebtPersonKey === p.key;
  const isOwedToMe = p.netCents > 0;
  const isIOwe = p.netCents < 0;
  const statusLabel = getPersonStatusLabel(p);
  const cardCls = isOwedToMe
    ? 'debt-person-card--owed'
    : (isIOwe ? 'debt-person-card--owe' : 'debt-person-card--settled');
  const amtCls = isOwedToMe
    ? 'debt-person-card__amt--owed'
    : (isIOwe ? 'debt-person-card__amt--owe' : '');
  const amtText = isOwedToMe
    ? `+${formatSensitiveMoney(p.netCents, masked)}`
    : (isIOwe ? `−${formatSensitiveMoney(p.absNetCents, masked)}` : formatSensitiveMoney(0, masked));
  const opsText = p.txCount === 0 ? 'контакт' : `операцій: ${p.txCount}`;

  let progressHtml = '';
  if (p.netCents !== 0 && p.cyclePrincipalCents > 0) {
    const clampedPct = Math.max(0, Math.min(100, p.cycleProgressPct));
    const fillClass = isOwedToMe ? 'progress-fill--ok' : '';
    progressHtml = `
      <div class="debt-progress">
        <div class="progress-track progress-track--thin">
          <div class="progress-fill ${fillClass}" style="width:${clampedPct.toFixed(1)}%"></div>
        </div>
        <span class="field-hint">Повернуто ${escapeHtml(formatSensitiveMoney(p.cycleRepaidCents, masked))} з ${escapeHtml(formatSensitiveMoney(p.cyclePrincipalCents, masked))} (${p.cycleProgressPct.toFixed(0)}%)</span>
      </div>
    `;
  }

  let quickActionsHtml = '';
  if (isOwedToMe) {
    quickActionsHtml = `
      <button type="button" class="btn btn--solid btn--compact" data-action="quick-debt-op" data-person="${escapeHtml(p.person)}" data-debt-action="repay_in" data-cents="${p.netCents}">↙ Повернув борг</button>
      <button type="button" class="btn btn--outline btn--compact" data-action="quick-debt-op" data-person="${escapeHtml(p.person)}" data-debt-action="lend" data-cents="0">+ Дав ще</button>
    `;
  } else if (isIOwe) {
    quickActionsHtml = `
      <button type="button" class="btn btn--solid btn--compact" data-action="quick-debt-op" data-person="${escapeHtml(p.person)}" data-debt-action="repay_out" data-cents="${p.absNetCents}">↗ Я повернув</button>
      <button type="button" class="btn btn--outline btn--compact" data-action="quick-debt-op" data-person="${escapeHtml(p.person)}" data-debt-action="borrow" data-cents="0">+ Взяв ще</button>
    `;
  } else {
    quickActionsHtml = `
      <button type="button" class="btn btn--outline btn--compact" data-action="quick-debt-op" data-person="${escapeHtml(p.person)}" data-debt-action="lend" data-cents="0">↗ Дати в борг</button>
      <button type="button" class="btn btn--outline btn--compact" data-action="quick-debt-op" data-person="${escapeHtml(p.person)}" data-debt-action="borrow" data-cents="0">↙ Взяти в борг</button>
    `;
  }

  let detailsHtml = '';
  if (isOpen) {
    const statLines = [];
    if (p.lentTotalCents > 0 || p.repaidInTotalCents > 0) {
      statLines.push(
        `<span>Усього дав: ${escapeHtml(formatSensitiveMoney(p.lentTotalCents, masked))} · Повернули: ${escapeHtml(formatSensitiveMoney(p.repaidInTotalCents, masked))}</span>`
      );
    }
    if (p.borrowedTotalCents > 0 || p.repaidOutTotalCents > 0) {
      statLines.push(
        `<span>Усього взяв: ${escapeHtml(formatSensitiveMoney(p.borrowedTotalCents, masked))} · Я віддав: ${escapeHtml(formatSensitiveMoney(p.repaidOutTotalCents, masked))}</span>`
      );
    }

    const renameBlock = isEditing
      ? `
        <form class="inline-form" data-form-action="save-debt-person-rename" data-old-name="${escapeHtml(p.person)}">
          <input
            type="text"
            class="text-input"
            data-rename-debt-input
            value="${escapeHtml(p.person)}"
            maxlength="50"
            aria-label="Нове ім'я контакту"
            data-autofocus
          >
          <button type="submit" class="btn btn--solid btn--compact">OK</button>
          <button type="button" class="btn btn--ghost btn--compact" data-action="cancel-debt-person-rename" aria-label="Скасувати перейменування">✕</button>
        </form>
      `
      : `
        <div class="debt-details-head">
          <span class="field-hint">${p.txCount > 0 ? 'Історія операцій' : 'Порожній контакт'}</span>
          <button type="button" class="link-btn" data-action="start-debt-person-rename" data-key="${escapeHtml(p.key)}">Перейменувати</button>
        </div>
      `;

    const historyHtml = p.records.length > 0
      ? `<div class="debt-history-list">${p.records.map((rec) => renderHistoryRowHtml(rec, masked)).join('')}</div>`
      : '<div class="field-hint">Операцій з цією людиною ще немає.</div>';

    const footBtnHtml = p.txCount > 0
      ? `<button type="button" class="btn btn--outline btn--block drilldown-btn" data-action="drilldown-history" data-filter-type="debtPerson" data-person="${escapeHtml(p.person)}">Переглянути в Історії →</button>`
      : `<button type="button" class="btn btn--ghost btn--block drilldown-btn" data-action="delete-debt-contact" data-name="${escapeHtml(p.person)}">Видалити контакт</button>`;

    detailsHtml = `
      <div class="debt-person-details">
        ${statLines.length > 0 ? `<div class="debt-stats-box">${statLines.join('')}</div>` : ''}
        ${renameBlock}
        ${historyHtml}
        ${footBtnHtml}
      </div>
    `;
  }

  return `
    <article class="debt-person-card ${cardCls} ${isOpen ? 'is-open' : ''}">
      <button
        type="button"
        class="debt-person-card__head"
        data-action="toggle-debt-person"
        data-key="${escapeHtml(p.key)}"
        aria-expanded="${isOpen ? 'true' : 'false'}"
      >
        <span class="debt-avatar" aria-hidden="true">${escapeHtml(getPersonInitial(p.person))}</span>
        <span class="debt-person-card__info">
          <span class="debt-person-card__name">${escapeHtml(p.person)}</span>
          <span class="debt-person-card__meta">${escapeHtml(statusLabel)} · ${escapeHtml(opsText)} ${isOpen ? '▲' : '▼'}</span>
        </span>
        <strong class="debt-person-card__amt ${amtCls}">${escapeHtml(amtText)}</strong>
      </button>
      ${progressHtml}
      <div class="debt-person-actions">
        ${quickActionsHtml}
      </div>
      ${detailsHtml}
    </article>
  `;
}

export function renderDebtsTab() {
  const listEl = document.getElementById('debtsPeopleList');
  const clearSearchBtn = document.getElementById('debtsSearchClearBtn');
  if (!listEl) return;

  const masked = Boolean(state.settings.privacyMask);
  const overview = computeDebtOverview(state.expenses, state.settings.debtContacts);
  renderSummaryCard(overview, masked);

  const filter = ['active', 'owed_to_me', 'i_owe', 'all'].includes(state.debtsFilter)
    ? state.debtsFilter
    : 'active';
  document.querySelectorAll('#debtsFilterSegmented .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.filter === filter);
  });

  if (clearSearchBtn) {
    clearSearchBtn.hidden = !state.debtsQuery;
  }

  const query = String(state.debtsQuery || '').trim().toLowerCase();
  const filtered = overview.people.filter((p) => {
    if (filter === 'active' && p.netCents === 0) return false;
    if (filter === 'owed_to_me' && p.netCents <= 0) return false;
    if (filter === 'i_owe' && p.netCents >= 0) return false;
    if (!query) return true;
    const parts = [p.person];
    p.records.forEach((r) => {
      if (r.comment) parts.push(r.comment);
      if (r.wallet) parts.push(r.wallet);
    });
    return parts.join(' ').toLowerCase().includes(query);
  });

  if (filtered.length === 0) {
    if (query) {
      listEl.innerHTML = '<div class="empty-state">За вашим пошуком боргів не знайдено.</div>';
    } else if (overview.people.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Записів боргів ще немає. Натисніть «+ Записати борг / повернення», щоб додати перший.</div>';
    } else if (filter === 'active') {
      listEl.innerHTML = '<div class="empty-state">Активних боргів немає — з усіма розрахувались! Перемкніть фільтр на «Усі», щоб побачити історію.</div>';
    } else if (filter === 'owed_to_me') {
      listEl.innerHTML = '<div class="empty-state">Зараз вам ніхто не винен.</div>';
    } else if (filter === 'i_owe') {
      listEl.innerHTML = '<div class="empty-state">У вас немає активних боргів.</div>';
    } else {
      listEl.innerHTML = '<div class="empty-state">Список порожній.</div>';
    }
    return;
  }

  listEl.innerHTML = filtered.map((p) => renderPersonCardHtml(p, masked)).join('');
}
