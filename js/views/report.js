import ExpenseDB from '../db.js';
import { BACKUP_REMINDER_MS, BACKUP_REMINDER_MIN_EXPENSES } from '../constants.js';
import {
  escapeHtml,
  getLocalTodayISO,
  formatMonthLabel,
  formatDateShort,
  formatMoney,
  buildCsvContent,
  downloadBlob
} from '../utils.js';
import {
  state,
  computeMonthComparison,
  computeBudgetMetrics
} from '../state.js';
import { openModal, closeModal, showToast } from '../ui.js';

function renderBudgetCard(monthTotalCents) {
  const card = document.getElementById('reportBudgetCard');
  if (!card) return;

  const metrics = computeBudgetMetrics(
    monthTotalCents,
    state.settings.monthlyBudgetCents,
    state.reportMonth
  );
  if (!metrics) {
    card.hidden = true;
    card.innerHTML = '';
    return;
  }

  card.hidden = false;
  card.classList.toggle('is-over', metrics.isOver);
  const clampedPct = Math.max(0, Math.min(100, metrics.usedPct));
  const mainText = metrics.isOver
    ? `Перевищення: ${formatMoney(Math.abs(metrics.remainingCents))}`
    : `Залишок: ${formatMoney(metrics.remainingCents)}`;
  const metaParts = [`Ліміт: ${formatMoney(metrics.budgetCents)}`];
  if (metrics.isCurrentMonth && !metrics.isOver) {
    metaParts.push(`Доступно ~${formatMoney(metrics.safeDailyCents)}/день (ще ${metrics.daysLeft} дн.)`);
  } else if (metrics.isCurrentMonth && metrics.isOver) {
    metaParts.push(`До кінця місяця ще ${metrics.daysLeft} дн.`);
  }

  card.innerHTML = `
    <div class="budget-card__head">
      <span class="metric-card__label">Бюджет місяця</span>
      <span class="budget-card__pct">${metrics.usedPct.toFixed(0)}%</span>
    </div>
    <strong class="metric-card__value metric-card__value--sm">${escapeHtml(mainText)}</strong>
    <div class="progress-track">
      <div class="progress-fill ${metrics.isOver ? 'progress-fill--over' : ''}" style="width:${clampedPct.toFixed(1)}%"></div>
    </div>
    <span class="metric-card__meta">${escapeHtml(metaParts.join(' · '))}</span>
  `;
}

function renderWalletsReport(monthExpenses, monthTotalCents) {
  const section = document.getElementById('reportWalletsSection');
  const listEl = document.getElementById('reportWalletsList');
  if (!section || !listEl) return;

  if (monthExpenses.length === 0) {
    section.hidden = true;
    listEl.innerHTML = '';
    return;
  }

  const walletMap = new Map();
  monthExpenses.forEach((exp) => {
    const key = exp.wallet || '';
    walletMap.set(key, (walletMap.get(key) || 0) + (exp.amountCents || 0));
  });

  const sorted = Array.from(walletMap.entries()).sort((a, b) => b[1] - a[1]);
  const showSection = state.settings.walletsEnabled || sorted.some(([k]) => Boolean(k));
  if (!showSection) {
    section.hidden = true;
    listEl.innerHTML = '';
    return;
  }

  section.hidden = false;
  listEl.innerHTML = sorted
    .map(([walletName, totalCents]) => {
      const label = walletName || 'Без рахунку';
      const pct = monthTotalCents > 0 ? (totalCents / monthTotalCents) * 100 : 0;
      return `
        <div class="cat-report-card">
          <button
            type="button"
            class="cat-report-btn"
            data-action="drilldown-history"
            data-filter-type="wallet"
            data-wallet="${escapeHtml(walletName)}"
          >
            <span class="cat-report-head">
              <span class="cat-report-name">${escapeHtml(label)}</span>
              <span class="cat-report-stats">
                ${escapeHtml(formatMoney(totalCents))}<span class="cat-report-pct">${pct.toFixed(1)}%</span>
              </span>
            </span>
            <span class="progress-track">
              <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span>
            </span>
          </button>
        </div>
      `;
    })
    .join('');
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
}

export function renderReportTab() {
  document.getElementById('reportMonthInput').value = state.reportMonth;
  document.getElementById('reportMonthLabel').textContent = formatMonthLabel(state.reportMonth);

  const monthExpenses = state.expenses.filter((e) => String(e.date || '').startsWith(state.reportMonth));
  const comp = computeMonthComparison(state.expenses, state.reportMonth);

  document.getElementById('reportTotalValue').textContent = formatMoney(comp.monthTotalCents);
  document.getElementById('reportCountMeta').textContent =
    comp.receiptCount > 0
      ? `Чеків: ${comp.receiptCount} · ~${formatMoney(comp.dailyAvgCents)}/день`
      : 'Чеків: 0';
  document.getElementById('reportAvgValue').textContent = formatMoney(comp.avgReceiptCents);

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
      diffMetaEl.textContent = `більше (${formatMoney(comp.compareBaseCents)})${scopeText}`;
    } else {
      diffValEl.textContent = `−${absPct}%`;
      diffMetaEl.textContent = `менше (${formatMoney(comp.compareBaseCents)})${scopeText}`;
    }
  }

  renderBudgetCard(comp.monthTotalCents);
  renderWalletsReport(monthExpenses, comp.monthTotalCents);
  renderBackupStatusBar();
  renderCsvScopeControls();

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

      const subKey = item.subcategory || '';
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
      const pct = comp.monthTotalCents > 0 ? (cat.totalCents / comp.monthTotalCents) * 100 : 0;
      const pctText = pct.toFixed(1);
      const isOpen = state.openReportCategories.has(cat.name);

      const subRows = Array.from(cat.subcategories.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([subKey, subCents]) => {
          const subLabel = subKey || 'Без підкатегорії';
          const subPct = cat.totalCents > 0 ? (subCents / cat.totalCents) * 100 : 0;
          return `
            <button
              type="button"
              class="subcat-row subcat-row--btn"
              data-action="drilldown-history"
              data-filter-type="subcategory"
              data-category="${escapeHtml(cat.name)}"
              data-subcategory="${escapeHtml(subKey)}"
            >
              <span class="subcat-row__head">
                <span>${escapeHtml(subLabel)}</span>
                <span class="subcat-row__val">${escapeHtml(formatMoney(subCents))} · ${subPct.toFixed(1)}%</span>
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
              <span class="cat-report-name">${escapeHtml(cat.name)}</span>
              <span class="cat-report-stats">
                ${escapeHtml(formatMoney(cat.totalCents))}<span class="cat-report-pct">${pctText}%</span>
              </span>
            </span>
            <span class="progress-track">
              <span class="progress-fill" style="display:block;width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span>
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

/* ==================== ЕКСПОРТ CSV / JSON ТА ІМПОРТ ==================== */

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
        `Знайдено записів витрат: ${expCount}` +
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
