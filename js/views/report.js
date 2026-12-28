import ExpenseDB from '../db.js';
import { BACKUP_REMINDER_MS, BACKUP_REMINDER_MIN_EXPENSES } from '../constants.js';
import {
  escapeHtml,
  getLocalTodayISO,
  formatMonthLabel,
  formatDateShort,
  formatSensitiveMoney,
  buildCsvContent,
  downloadBlob
} from '../utils.js';
import {
  state,
  isExpenseRecord,
  CHART_PALETTE,
  computeMonthComparison,
  computeFullBudgetOverview,
  computeWalletBalances,
  computeDebtOverview,
  computeCashflowMetrics,
  computeDailySpendingSeries,
  computeSixMonthTrend,
  computeTagAnalytics,
  computeGroupedCategoryBreakdown
} from '../state.js';
import { getWalletIconSvg, getSubcategoryIconSvg } from '../illustrations.js';
import { openModal, closeModal, showToast } from '../ui.js';

function renderCashflowCard(masked) {
  const card = document.getElementById('reportCashflowCard');
  if (!card) return;
  const cf = computeCashflowMetrics(state.expenses, state.reportMonth);
  if (cf.incomeCents === 0 && cf.transferCount === 0) {
    card.hidden = true;
    card.innerHTML = '';
    return;
  }

  card.hidden = false;
  const rateText = cf.savingsRatePct !== null
    ? `Норма заощаджень: ${cf.savingsRatePct.toFixed(0)}%`
    : `Переказів за місяць: ${cf.transferCount}`;

  const netPrefix = cf.netCents > 0 ? '+' : '';
  const netClass = cf.netCents > 0 ? 'cashflow-cell__val--income' : '';

  card.innerHTML = `
    <span class="metric-card__label">Грошовий потік</span>
    <div class="cashflow-grid">
      <div class="cashflow-cell">
        <span class="cashflow-cell__label">Доходи</span>
        <span class="cashflow-cell__val cashflow-cell__val--income">+${escapeHtml(formatSensitiveMoney(cf.incomeCents, masked))}</span>
      </div>
      <div class="cashflow-cell">
        <span class="cashflow-cell__label">Витрати</span>
        <span class="cashflow-cell__val">${escapeHtml(formatSensitiveMoney(cf.expenseCents, masked))}</span>
      </div>
      <div class="cashflow-cell">
        <span class="cashflow-cell__label">Чистий потік</span>
        <span class="cashflow-cell__val ${netClass}">${escapeHtml(netPrefix + formatSensitiveMoney(cf.netCents, masked))}</span>
      </div>
    </div>
    <span class="metric-card__meta">${escapeHtml(rateText)}</span>
  `;
}

function renderBudgetCard(overview, masked) {
  const card = document.getElementById('reportBudgetCard');
  if (!card) return;

  if (!overview || overview.effectiveTotalCents <= 0) {
    card.hidden = true;
    card.innerHTML = '';
    return;
  }

  card.hidden = false;
  card.classList.toggle('is-over', overview.isOver);
  const clampedPct = Math.max(0, Math.min(100, overview.usedPct));
  const fillClass = overview.isOver
    ? 'progress-fill--over'
    : (overview.usedPct >= 85 ? 'progress-fill--warn' : 'progress-fill--ok');
  const mainText = overview.isOver
    ? `Перевищення: ${formatSensitiveMoney(Math.abs(overview.remainingCents), masked)}`
    : `Залишок: ${formatSensitiveMoney(overview.remainingCents, masked)}`;
  const metaParts = [`Ліміт: ${formatSensitiveMoney(overview.effectiveTotalCents, masked)}`];
  if (overview.isCurrentMonth && !overview.isOver) {
    metaParts.push(`Доступно ~${formatSensitiveMoney(overview.safeDailyCents, masked)}/день (ще ${overview.daysLeft} дн.)`);
  }

  card.innerHTML = `
    <div class="budget-card__head">
      <span class="metric-card__label">Бюджет місяця</span>
      <span class="budget-card__pct">${overview.usedPct.toFixed(0)}%</span>
    </div>
    <strong class="metric-card__value metric-card__value--sm">${escapeHtml(mainText)}</strong>
    <div class="progress-track">
      <div class="progress-fill ${fillClass}" style="width:${clampedPct.toFixed(1)}%"></div>
    </div>
    <span class="metric-card__meta">${escapeHtml(metaParts.join(' · '))}</span>
  `;
}

function renderDailyChart(overview) {
  const section = document.getElementById('reportDailyChartSection');
  const wrap = document.getElementById('reportDailyChart');
  if (!section || !wrap) return;

  const series = computeDailySpendingSeries(state.expenses, state.reportMonth);
  if (series.totalCents <= 0) {
    section.hidden = true;
    wrap.innerHTML = '';
    return;
  }

  section.hidden = false;
  const W = 360;
  const H = 128;
  const padL = 6;
  const padR = 6;
  const padT = 14;
  const padB = 22;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const n = series.days.length;
  const step = chartW / n;
  const barW = Math.max(4, step - 2.4);

  const dailyBudgetNorm = overview.effectiveTotalCents > 0
    ? overview.effectiveTotalCents / n
    : 0;
  const scaleMax = Math.max(series.maxCents, dailyBudgetNorm, 100);

  const barsSvg = series.days
    .map((d, idx) => {
      const x = padL + idx * step + (step - barW) / 2;
      const barH = d.cents > 0 ? Math.max(3, (d.cents / scaleMax) * chartH) : 1.5;
      const y = padT + chartH - barH;
      const cls = d.cents === 0
        ? 'chart-bar chart-bar--muted'
        : (dailyBudgetNorm > 0 && d.cents <= dailyBudgetNorm ? 'chart-bar chart-bar--mint' : 'chart-bar');
      const showLabel = d.day === 1 || d.day % 5 === 0 || d.day === n;
      return `
        <g data-action="drilldown-history" data-filter-type="date" data-date="${escapeHtml(d.dateIso)}" data-source-month="${escapeHtml(state.reportMonth)}">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="2" class="${cls}"></rect>
          ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="chart-label">${d.day}</text>` : ''}
        </g>
      `;
    })
    .join('');

  let normLineSvg = '';
  if (dailyBudgetNorm > 0) {
    const ny = padT + chartH - (dailyBudgetNorm / scaleMax) * chartH;
    normLineSvg = `<line x1="${padL}" y1="${ny.toFixed(1)}" x2="${W - padR}" y2="${ny.toFixed(1)}" stroke="currentColor" stroke-opacity="0.45" stroke-dasharray="4 3" stroke-width="1"/>`;
  }

  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Стовпчиковий графік витрат по днях">${normLineSvg}${barsSvg}</svg>`;
}

function renderTrendChart(masked) {
  const section = document.getElementById('reportTrendSection');
  const wrap = document.getElementById('reportTrendChart');
  const select = document.getElementById('trendCategorySelect');
  if (!section || !wrap) return;

  const hasExpenses = state.expenses.some(isExpenseRecord);
  if (!hasExpenses) {
    section.hidden = true;
    wrap.innerHTML = '';
    return;
  }

  section.hidden = false;
  if (select) {
    const options = [{ name: '', label: 'Усі категорії' }].concat(
      state.categories.map((c) => ({ name: c.name, label: c.name }))
    );
    select.innerHTML = options
      .map((opt) => `<option value="${escapeHtml(opt.name)}" ${state.trendCategoryFilter === opt.name ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`)
      .join('');
  }

  const trend = computeSixMonthTrend(state.expenses, state.reportMonth, state.trendCategoryFilter);
  const W = 360;
  const H = 138;
  const padL = 12;
  const padR = 12;
  const padT = 22;
  const padB = 24;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const n = trend.months.length;
  const step = chartW / n;
  const barW = Math.min(38, step - 12);
  const maxVal = Math.max(trend.maxCents, 100);

  const barsSvg = trend.months
    .map((m, idx) => {
      const x = padL + idx * step + (step - barW) / 2;
      const h = m.cents > 0 ? Math.max(4, (m.cents / maxVal) * chartH) : 2;
      const y = padT + chartH - h;
      const isActive = m.monthIso === state.reportMonth;
      const valLabel = masked
        ? '•••'
        : (m.cents >= 100000 ? `${Math.round(m.cents / 100000)}к` : (m.cents > 0 ? String(Math.round(m.cents / 100)) : ''));
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" class="chart-bar ${isActive ? 'chart-bar--mint' : (m.cents === 0 ? 'chart-bar--muted' : '')}"></rect>
          ${valLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" class="chart-val-label">${escapeHtml(valLabel)}</text>` : ''}
          <text x="${(x + barW / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="chart-label">${escapeHtml(m.labelShort)}</text>
        </g>
      `;
    })
    .join('');

  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Динаміка витрат за 6 місяців">${barsSvg}</svg>`;
}

function renderTagAnalytics(masked) {
  const section = document.getElementById('reportTagsSection');
  const listEl = document.getElementById('reportTagsList');
  if (!section || !listEl) return;

  document.querySelectorAll('#tagScopeSegmented .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.scope === state.tagReportScope);
  });

  const scopeMonth = state.tagReportScope === 'month' ? state.reportMonth : null;
  const rows = computeTagAnalytics(state.expenses, scopeMonth).slice(0, 8);
  if (rows.length === 0) {
    section.hidden = true;
    listEl.innerHTML = '';
    return;
  }

  section.hidden = false;
  const maxCents = Math.max(...rows.map((r) => r.totalCents), 1);
  listEl.innerHTML = rows
    .map((r) => {
      const pct = (r.totalCents / maxCents) * 100;
      return `
        <div class="cat-report-card">
          <button
            type="button"
            class="cat-report-btn"
            style="min-height:54px;"
            data-action="filter-by-tag"
            data-tag="${escapeHtml(r.tag)}"
            data-open-history="true"
          >
            <span class="cat-report-head">
              <span class="cat-report-name">${escapeHtml(r.tag)} <span class="field-hint">(${r.count})</span></span>
              <span class="cat-report-stats">${escapeHtml(formatSensitiveMoney(r.totalCents, masked))}</span>
            </span>
            <span class="progress-track progress-track--thin">
              <span class="progress-fill progress-fill--ok" style="display:block;width:${pct.toFixed(1)}%"></span>
            </span>
          </button>
        </div>
      `;
    })
    .join('');
}

function renderTopExpenses(monthExpenses, masked) {
  const section = document.getElementById('reportTopExpensesSection');
  const listEl = document.getElementById('reportTopExpensesList');
  if (!section || !listEl) return;

  const top = monthExpenses
    .slice()
    .sort((a, b) => (b.amountCents || 0) - (a.amountCents || 0))
    .slice(0, 5);

  if (top.length === 0) {
    section.hidden = true;
    listEl.innerHTML = '';
    return;
  }

  section.hidden = false;
  listEl.innerHTML = top
    .map((exp, idx) => {
      const first = (exp.items && exp.items[0]) || { categoryName: 'Інше' };
      const title = exp.isSplit ? 'Спліт чека' : first.categoryName;
      const metaParts = [exp.date];
      if (exp.comment) metaParts.push(exp.comment);
      return `
        <button type="button" class="top-exp-row" data-action="edit-expense" data-id="${escapeHtml(exp.id)}">
          <span class="top-exp-row__rank">${idx + 1}.</span>
          <span class="top-exp-row__info">
            <span class="top-exp-row__title">${escapeHtml(title)}</span>
            <span class="top-exp-row__meta">${escapeHtml(metaParts.join(' · '))}</span>
          </span>
          <span class="top-exp-row__amt">${escapeHtml(formatSensitiveMoney(exp.amountCents, masked))}</span>
        </button>
      `;
    })
    .join('');
}

function renderWalletsReport(monthExpenses, monthTotalCents, masked) {
  const section = document.getElementById('reportWalletsSection');
  const listEl = document.getElementById('reportWalletsList');
  const totalHint = document.getElementById('reportTotalBalanceHint');
  if (!section || !listEl) return;

  const { balances, totalBalanceCents } = computeWalletBalances(state.expenses, state.settings);
  const spendMap = new Map();
  monthExpenses.forEach((exp) => {
    const key = exp.wallet || '';
    spendMap.set(key, (spendMap.get(key) || 0) + (exp.amountCents || 0));
  });

  const walletsSet = new Set(state.settings.wallets || []);
  spendMap.forEach((_v, k) => {
    if (k) walletsSet.add(k);
  });

  if (walletsSet.size === 0 && monthExpenses.length === 0) {
    section.hidden = true;
    listEl.innerHTML = '';
    return;
  }

  const showSection = state.settings.walletsEnabled || monthExpenses.some((e) => Boolean(e.wallet));
  if (!showSection) {
    section.hidden = true;
    listEl.innerHTML = '';
    return;
  }

  section.hidden = false;
  if (totalHint) {
    totalHint.textContent = `Загальний баланс: ${formatSensitiveMoney(totalBalanceCents, masked)}`;
  }

  const rows = Array.from(walletsSet)
    .map((w) => ({
      name: w,
      spentCents: spendMap.get(w) || 0,
      balanceCents: balances[w] || 0
    }))
    .sort((a, b) => b.spentCents - a.spentCents);

  listEl.innerHTML = rows
    .map((w) => {
      const label = w.name || 'Без рахунку';
      const wIcon = w.name ? getWalletIconSvg(w.name, state.settings.walletIcons) : '';
      const pct = monthTotalCents > 0 ? (w.spentCents / monthTotalCents) * 100 : 0;
      return `
        <div class="cat-report-card">
          <button
            type="button"
            class="cat-report-btn"
            data-action="drilldown-history"
            data-filter-type="wallet"
            data-wallet="${escapeHtml(w.name)}"
            data-source-month="${escapeHtml(state.reportMonth)}"
          >
            <span class="cat-report-head">
              <span class="cat-report-name cat-report-name--icon">
                ${wIcon ? `<span class="inline-wallet-icon" aria-hidden="true">${wIcon}</span>` : ''}
                <span>${escapeHtml(label)}</span>
              </span>
              <span class="cat-report-stats">
                ${escapeHtml(formatSensitiveMoney(w.spentCents, masked))}<span class="cat-report-pct">${pct.toFixed(1)}%</span>
              </span>
            </span>
            <span class="field-hint">Баланс: ${escapeHtml(formatSensitiveMoney(w.balanceCents, masked))}</span>
            <span class="progress-track">
              <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span>
            </span>
          </button>
        </div>
      `;
    })
    .join('');
}

function renderDebtsReportSection(masked) {
  const section = document.getElementById('reportDebtsSection');
  if (!section) return;

  const overview = computeDebtOverview(state.expenses, state.settings.debtContacts);
  if (overview.activeCount === 0) {
    section.hidden = true;
    section.innerHTML = '';
    return;
  }

  section.hidden = false;
  section.innerHTML = `
    <div class="section-row section-row--center">
      <h2 class="section-title">Активні борги</h2>
      <span class="field-hint">${overview.activeCount} люд.</span>
    </div>
    <article class="metric-card cashflow-card">
      <div class="cashflow-grid">
        <div class="cashflow-cell">
          <span class="cashflow-cell__label">Мені винні</span>
          <span class="cashflow-cell__val cashflow-cell__val--income">+${escapeHtml(formatSensitiveMoney(overview.totalOwedToMeCents, masked))}</span>
        </div>
        <div class="cashflow-cell">
          <span class="cashflow-cell__label">Я винен</span>
          <span class="cashflow-cell__val ${overview.totalIOweCents > 0 ? 'debt-val--owe' : ''}">${escapeHtml(overview.totalIOweCents > 0 ? `−${formatSensitiveMoney(overview.totalIOweCents, masked)}` : formatSensitiveMoney(0, masked))}</span>
        </div>
        <div class="cashflow-cell">
          <span class="cashflow-cell__label">Сальдо</span>
          <span class="cashflow-cell__val">${escapeHtml((overview.netDebtBalanceCents > 0 ? '+' : '') + formatSensitiveMoney(overview.netDebtBalanceCents, masked))}</span>
        </div>
      </div>
      <button type="button" class="btn btn--outline btn--compact btn--block" data-action="go-to-debts">Відкрити «Борги» →</button>
    </article>
  `;
}

function renderBackupStatusBar() {
  const bar = document.getElementById('backupStatusBar');
  if (!bar) return;

  const lastBackupAt = Number(state.settings.lastBackupAt) || 0;
  const hasEnoughData = state.expenses.length >= BACKUP_REMINDER_MIN_EXPENSES;
  const isStale = !lastBackupAt || (Date.now() - lastBackupAt > BACKUP_REMINDER_MS);
  const needsReminder = hasEnoughData && isStale && !state.backupReminderDismissed;

  if (needsReminder) {
    bar.hidden = false;
    bar.classList.add('backup-status--warn');
    const text = lastBackupAt
      ? `Остання копія була ${formatDateShort(lastBackupAt)} — час оновити бекап.`
      : 'Ви ще не створювали резервну копію. Збережіть JSON-файл, щоб не втратити дані.';
    bar.innerHTML = `
      <span>${escapeHtml(text)}</span>
      <div class="backup-status__actions">
        <button type="button" class="btn btn--solid btn--compact" data-action="quick-backup-json">Зберегти JSON</button>
        <button type="button" class="btn btn--ghost btn--compact" data-action="dismiss-backup-reminder">Пізніше</button>
      </div>
    `;
    return;
  }

  bar.classList.remove('backup-status--warn');
  if (lastBackupAt > 0) {
    bar.hidden = false;
    bar.innerHTML = `<span>Остання резервна копія: ${escapeHtml(formatDateShort(lastBackupAt))}</span>`;
  } else {
    bar.hidden = true;
    bar.innerHTML = '';
  }
}

function renderCsvScopeControls() {
  document.querySelectorAll('#csvScopeSegmented .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.scope === state.csvExportScope);
  });

  const exportCsvBtn = document.getElementById('exportCsvBtn');
  if (exportCsvBtn) {
    exportCsvBtn.textContent =
      state.csvExportScope === 'month'
        ? `Експорт у CSV (${formatMonthLabel(state.reportMonth)})`
        : 'Експорт у CSV (усі записи)';
  }

  const shareBtn = document.getElementById('shareJsonBtn');
  if (shareBtn) {
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    shareBtn.hidden = !canShare;
  }
}

function renderDonutChart(segments, totalCents, masked, mode) {
  const card = document.getElementById('reportDonutCard');
  if (!card) return;

  if (!Array.isArray(segments) || segments.length === 0 || totalCents <= 0) {
    card.hidden = true;
    card.innerHTML = '';
    return;
  }

  card.hidden = false;
  const r = 74;
  const cx = 110;
  const cy = 110;
  const circ = 2 * Math.PI * r;
  const gap = segments.length > 1 ? 3 : 0;
  let offset = 0;

  const arcsSvg = segments
    .map((seg) => {
      const rawLen = (seg.totalCents / totalCents) * circ;
      const drawLen = Math.max(2, rawLen - gap);
      const dashOffset = -offset;
      offset += rawLen;
      const action = mode === 'groups' ? 'toggle-report-group' : 'toggle-report-cat';
      const dataAttr = mode === 'groups'
        ? `data-id="${escapeHtml(seg.id)}"`
        : `data-name="${escapeHtml(seg.name)}"`;
      const pct = ((seg.totalCents / totalCents) * 100).toFixed(1);
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${escapeHtml(seg.color)}" stroke-width="26" stroke-dasharray="${drawLen.toFixed(2)} ${(circ - drawLen).toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" class="donut-seg" data-action="${action}" ${dataAttr}><title>${escapeHtml(seg.name)}: ${pct}%</title></circle>`;
    })
    .join('');

  const legendHtml = segments
    .map((seg) => {
      const pct = ((seg.totalCents / totalCents) * 100).toFixed(0);
      const action = mode === 'groups' ? 'toggle-report-group' : 'toggle-report-cat';
      const dataAttr = mode === 'groups'
        ? `data-id="${escapeHtml(seg.id)}"`
        : `data-name="${escapeHtml(seg.name)}"`;
      return `
        <button type="button" class="donut-legend__item" data-action="${action}" ${dataAttr}>
          <span class="donut-dot" style="background-color:${escapeHtml(seg.color)}" aria-hidden="true"></span>
          <span class="donut-legend__name">${escapeHtml(seg.name)}</span>
          <span class="donut-legend__pct">${pct}%</span>
        </button>
      `;
    })
    .join('');

  const centerSub = mode === 'groups' ? 'по групах' : 'усього витрат';
  card.innerHTML = `
    <div class="donut-layout">
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 220 220" class="donut-svg" role="img" aria-label="Кільцева діаграма витрат">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bar-bg)" stroke-width="26"></circle>
          <g transform="rotate(-90 ${cx} ${cy})">${arcsSvg}</g>
        </svg>
        <div class="donut-center">
          <span class="donut-center__label">${escapeHtml(centerSub)}</span>
          <strong class="donut-center__val">${escapeHtml(formatSensitiveMoney(totalCents, masked))}</strong>
        </div>
      </div>
      <div class="donut-legend">${legendHtml}</div>
    </div>
  `;
}

export function renderReportTab() {
  document.getElementById('reportMonthInput').value = state.reportMonth;
  document.getElementById('reportMonthLabel').textContent = formatMonthLabel(state.reportMonth);

  const masked = Boolean(state.settings.privacyMask);
  const monthExpenses = state.expenses.filter(
    (e) => isExpenseRecord(e) && String(e.date || '').startsWith(state.reportMonth)
  );
  const comp = computeMonthComparison(state.expenses, state.reportMonth);
  const budgetOverview = computeFullBudgetOverview(
    state.expenses,
    state.categories,
    state.settings.budgetConfig,
    state.settings.recurringItems,
    state.reportMonth
  );

  document.getElementById('reportTotalValue').textContent = formatSensitiveMoney(comp.monthTotalCents, masked);
  document.getElementById('reportCountMeta').textContent =
    comp.receiptCount > 0
      ? `Чеків: ${comp.receiptCount} · ~${formatSensitiveMoney(comp.dailyAvgCents, masked)}/день`
      : 'Чеків: 0';
  document.getElementById('reportAvgValue').textContent = formatSensitiveMoney(comp.avgReceiptCents, masked);

  const diffValEl = document.getElementById('reportDiffValue');
  const diffMetaEl = document.getElementById('reportDiffMeta');
  if (comp.compareBaseCents === 0) {
    diffValEl.textContent = '—';
    diffMetaEl.textContent = comp.isCurrentMonth
      ? `Немає витрат за 1–${comp.prevCutoffDay} мин. міс.`
      : 'Немає витрат за мин. місяць';
  } else {
    const pct = ((comp.compareCurrentCents - comp.compareBaseCents) / comp.compareBaseCents) * 100;
    const absPct = Math.abs(pct).toFixed(1);
    const scopeText = comp.isCurrentMonth ? ` (1–${comp.cutoffDay} число)` : '';
    if (comp.compareCurrentCents === comp.compareBaseCents) {
      diffValEl.textContent = '0%';
      diffMetaEl.textContent = `без змін${scopeText}`;
    } else if (pct > 0) {
      diffValEl.textContent = `+${absPct}%`;
      diffMetaEl.textContent = `більше (${formatSensitiveMoney(comp.compareBaseCents, masked)})${scopeText}`;
    } else {
      diffValEl.textContent = `−${absPct}%`;
      diffMetaEl.textContent = `менше (${formatSensitiveMoney(comp.compareBaseCents, masked)})${scopeText}`;
    }
  }

  renderCashflowCard(masked);
  renderBudgetCard(budgetOverview, masked);
  renderDailyChart(budgetOverview);
  renderWalletsReport(monthExpenses, comp.monthTotalCents, masked);
  renderDebtsReportSection(masked);
  renderTrendChart(masked);
  renderTagAnalytics(masked);
  renderTopExpenses(monthExpenses, masked);
  renderBackupStatusBar();
  renderCsvScopeControls();

  // Режим діаграми та списку: Категорії / Групи
  const mode = state.reportBreakdownMode === 'groups' ? 'groups' : 'categories';
  const titleEl = document.getElementById('reportBreakdownTitle');
  if (titleEl) {
    titleEl.textContent = mode === 'groups' ? 'По групах' : 'По категоріях';
  }
  document.querySelectorAll('#reportBreakdownSegmented .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.mode === mode);
  });

  const { sortedCats, sortedGroups } = computeGroupedCategoryBreakdown(
    monthExpenses,
    state.categories,
    state.settings.categoryGroups
  );

  const catListEl = document.getElementById('reportCategoriesList');

  if (sortedCats.length === 0) {
    renderDonutChart([], 0, masked, mode);
    catListEl.innerHTML = '<div class="empty-state">За вибраний місяць ще немає витрат для звіту.</div>';
    return;
  }

  if (mode === 'groups') {
    renderDonutChart(sortedGroups, comp.monthTotalCents, masked, 'groups');
    const hasConfiguredGroups = (state.settings.categoryGroups || []).length > 0;
    const hintBanner = !hasConfiguredGroups
      ? `<div class="group-empty-hint">Ще немає створених груп — усі категорії показано в «Без групи». <button type="button" class="link-btn" data-action="open-groups-settings">Створити групу →</button></div>`
      : '';

    catListEl.innerHTML = hintBanner + sortedGroups
      .map((grp) => {
        const pct = comp.monthTotalCents > 0 ? (grp.totalCents / comp.monthTotalCents) * 100 : 0;
        const pctText = pct.toFixed(1);
        const isOpen = state.openReportGroups.has(grp.id);
        const memberRows = grp.categories
          .map((cat) => {
            const catPct = grp.totalCents > 0 ? (cat.totalCents / grp.totalCents) * 100 : 0;
            return `
              <button
                type="button"
                class="subcat-row subcat-row--btn"
                data-action="drilldown-history"
                data-filter-type="category"
                data-category="${escapeHtml(cat.name)}"
                data-source-month="${escapeHtml(state.reportMonth)}"
              >
                <span class="subcat-row__head">
                  <span>${escapeHtml(cat.name)}</span>
                  <span class="subcat-row__val">${escapeHtml(formatSensitiveMoney(cat.totalCents, masked))} · ${catPct.toFixed(1)}%</span>
                </span>
                <span class="progress-track progress-track--thin">
                  <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, catPct)).toFixed(1)}%;background-color:${escapeHtml(grp.color)}"></span>
                </span>
              </button>
            `;
          })
          .join('');

        return `
          <div class="cat-report-card ${isOpen ? 'is-open' : ''}">
            <button
              type="button"
              class="cat-report-btn"
              data-action="toggle-report-group"
              data-id="${escapeHtml(grp.id)}"
              aria-expanded="${isOpen ? 'true' : 'false'}"
            >
              <span class="cat-report-head">
                <span class="cat-report-name cat-report-name--icon">
                  <span class="donut-dot" style="background-color:${escapeHtml(grp.color)}" aria-hidden="true"></span>
                  <span>${escapeHtml(grp.name)} <span class="field-hint">(${grp.categories.length})</span></span>
                </span>
                <span class="cat-report-stats">
                  ${escapeHtml(formatSensitiveMoney(grp.totalCents, masked))}<span class="cat-report-pct">${pctText}%</span>
                </span>
              </span>
              <span class="progress-track">
                <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%;background-color:${escapeHtml(grp.color)}"></span>
              </span>
            </button>
            ${isOpen ? `<div class="subcat-breakdown">${memberRows}</div>` : ''}
          </div>
        `;
      })
      .join('');
    return;
  }

  const coloredCats = sortedCats.map((cat, idx) => Object.assign({}, cat, {
    color: CHART_PALETTE[idx % CHART_PALETTE.length]
  }));
  renderDonutChart(coloredCats, comp.monthTotalCents, masked, 'categories');

  catListEl.innerHTML = coloredCats
    .map((cat) => {
      const pct = comp.monthTotalCents > 0 ? (cat.totalCents / comp.monthTotalCents) * 100 : 0;
      const pctText = pct.toFixed(1);
      const isOpen = state.openReportCategories.has(cat.name);
      const bRow = budgetOverview.categoryRows.find(
        (r) => r.name === cat.name || r.categoryId === cat.id
      );
      const limitHint = bRow && bRow.limitCents > 0
        ? ` / ${formatSensitiveMoney(bRow.limitCents, masked)}`
        : '';

      const subRows = Array.from(cat.subcategories.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([subKey, subCents]) => {
          const subLabel = subKey || 'Без підкатегорії';
          const subIconSvg = subKey ? getSubcategoryIconSvg(state.categories.find((c) => c.id === cat.id || c.name === cat.name), subKey) : '';
          const subPct = cat.totalCents > 0 ? (subCents / cat.totalCents) * 100 : 0;
          return `
            <button
              type="button"
              class="subcat-row subcat-row--btn"
              data-action="drilldown-history"
              data-filter-type="subcategory"
              data-category="${escapeHtml(cat.name)}"
              data-subcategory="${escapeHtml(subKey)}"
              data-source-month="${escapeHtml(state.reportMonth)}"
            >
              <span class="subcat-row__head">
                <span>${subIconSvg ? `<span class="sub-ico sub-ico--sm" aria-hidden="true">${subIconSvg}</span>` : ''}${escapeHtml(subLabel)}</span>
                <span class="subcat-row__val">${escapeHtml(formatSensitiveMoney(subCents, masked))} · ${subPct.toFixed(1)}%</span>
              </span>
              <span class="progress-track progress-track--thin">
                <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, subPct)).toFixed(1)}%"></span>
              </span>
            </button>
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
              <span class="cat-report-name cat-report-name--icon">
                <span class="donut-dot" style="background-color:${escapeHtml(cat.color)}" aria-hidden="true"></span>
                <span>${escapeHtml(cat.name)}</span>
              </span>
              <span class="cat-report-stats">
                ${escapeHtml(formatSensitiveMoney(cat.totalCents, masked))}${escapeHtml(limitHint)}<span class="cat-report-pct">${pctText}%</span>
              </span>
            </span>
            <span class="progress-track">
              <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%;background-color:${escapeHtml(cat.color)}"></span>
            </span>
          </button>
          ${isOpen ? `
            <div class="subcat-breakdown">
              ${subRows}
              <button
                type="button"
                class="btn btn--outline btn--block drilldown-btn"
                data-action="drilldown-history"
                data-filter-type="category"
                data-category="${escapeHtml(cat.name)}"
                data-source-month="${escapeHtml(state.reportMonth)}"
              >
                Переглянути чеки категорії →
              </button>
            </div>
          ` : ''}
        </div>
      `;
    })
    .join('');
}

/* ==================== ЕКСПОРТ CSV / JSON / SHARE ТА ІМПОРТ ==================== */

export function handleExportCsv() {
  const isMonthScope = state.csvExportScope === 'month';
  const rowsSource = isMonthScope
    ? state.expenses.filter((e) => String(e.date || '').startsWith(state.reportMonth))
    : state.expenses;

  if (rowsSource.length === 0) {
    showToast(isMonthScope ? 'За вибраний місяць немає записів.' : 'Немає записів для експорту.');
    return;
  }

  const csvContent = buildCsvContent(rowsSource);
  const suffix = isMonthScope ? state.reportMonth : getLocalTodayISO();
  downloadBlob(csvContent, `vytraty-${suffix}.csv`, 'text/csv;charset=utf-8');
  showToast('CSV-файл сформовано');
}

export async function handleExportJson() {
  try {
    const backup = await ExpenseDB.exportBackup();
    const jsonText = JSON.stringify(backup, null, 2);
    downloadBlob(jsonText, `vmy-fin-backup-${getLocalTodayISO()}.json`, 'application/json;charset=utf-8');

    const now = Date.now();
    state.settings.lastBackupAt = now;
    state.backupReminderDismissed = false;
    await ExpenseDB.saveSetting('lastBackupAt', now);
    renderBackupStatusBar();

    showToast('Резервну копію збережено');
  } catch (_err) {
    showToast('Не вдалося створити резервну копію.');
  }
}

export async function handleShareBackup() {
  try {
    const backup = await ExpenseDB.exportBackup();
    const jsonText = JSON.stringify(backup, null, 2);
    const filename = `vmy-fin-backup-${getLocalTodayISO()}.json`;
    const file = new File([jsonText], filename, { type: 'application/json' });

    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      await navigator.share({
        title: 'Резервна копія «Витрати»',
        files: [file]
      });
      const now = Date.now();
      state.settings.lastBackupAt = now;
      state.backupReminderDismissed = false;
      await ExpenseDB.saveSetting('lastBackupAt', now);
      renderBackupStatusBar();
      showToast('Бекап надіслано');
      return;
    }

    await handleExportJson();
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    await handleExportJson();
  }
}

export function handleImportFileSelected(file) {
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
        `Знайдено записів: ${expCount}` +
        (catCount > 0 ? `, категорій: ${catCount}` : '') +
        '. Оберіть спосіб імпорту:';
      openModal('importModal');
    } catch (_err) {
      showToast('Помилка читання JSON-файлу.');
    }
  };
  reader.onerror = () => showToast('Не вдалося прочитати файл.');
  reader.readAsText(file, 'utf-8');
}

export async function executeImport(mode, reloadCallback) {
  if (!state.pendingImportPayload) return;
  const payload = state.pendingImportPayload;
  state.pendingImportPayload = null;
  closeModal('importModal');

  try {
    const result = await ExpenseDB.importBackup(payload, mode);
    if (typeof reloadCallback === 'function') await reloadCallback();
    showToast(`Імпортовано записів: ${result.expensesCount}`);
  } catch (err) {
    showToast(err && err.message ? err.message : 'Помилка імпорту.');
  }
}
