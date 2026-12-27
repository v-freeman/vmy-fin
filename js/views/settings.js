import { escapeHtml, centsToExpr } from '../utils.js';
import { state } from '../state.js';
import { applyTheme } from '../ui.js';
import { isBiometricSupported } from '../security.js';
import {
  ILLUSTRATION_OPTIONS,
  resolveCategoryIllustrationKey,
  getIllustrationSvgByKey,
  WALLET_ICON_OPTIONS,
  resolveWalletIconKey,
  getWalletIconSvgByKey,
  SUBCATEGORY_ICON_OPTIONS,
  getSubcategoryIconSvgByKey
} from '../illustrations.js';

export async function renderSettingsModal() {
  applyTheme(state.settings.theme);

  // Курси валют
  const usdInput = document.getElementById('fxUsdInput');
  const eurInput = document.getElementById('fxEurInput');
  if (usdInput) usdInput.value = centsToExpr((state.settings.fxRates && state.settings.fxRates.USD) || 4150);
  if (eurInput) eurInput.value = centsToExpr((state.settings.fxRates && state.settings.fxRates.EUR) || 4500);

  const toggleBtn = document.getElementById('toggleWalletsBtn');
  const walletsArea = document.getElementById('settingsWalletsArea');
  toggleBtn.setAttribute('aria-pressed', state.settings.walletsEnabled ? 'true' : 'false');
  toggleBtn.textContent = state.settings.walletsEnabled ? 'Увімкнено' : 'Вимкнено';
  walletsArea.hidden = !state.settings.walletsEnabled;

  // Список гаманців + іконки + початкові баланси
  const walletListEl = document.getElementById('settingsWalletsList');
  const initBalances = state.settings.walletInitialBalances || {};
  const walletIcons = state.settings.walletIcons || {};
  walletListEl.innerHTML = state.settings.wallets
    .map((wallet, idx) => {
      const isDefault = wallet === state.settings.defaultWallet;
      const isEditing = state.editingWalletIndex === idx;
      const isIconOpen = state.openSettingsWalletIcon === wallet;
      const activeIconKey = resolveWalletIconKey(wallet, walletIcons);
      const activeIconSvg = getWalletIconSvgByKey(activeIconKey);
      const initCents = Math.round(Number(initBalances[wallet]) || 0);
      const initVal = initCents === 0 ? '' : (initCents / 100).toString();

      if (isEditing) {
        return `
          <div class="manage-item">
            <form class="manage-item__row" data-form-action="save-wallet-rename" data-index="${idx}">
              <input
                type="text"
                class="text-input"
                id="editWalletInput_${idx}"
                value="${escapeHtml(wallet)}"
                maxlength="40"
                aria-label="Нова назва рахунку"
                data-autofocus
              >
              <button type="submit" class="btn btn--solid btn--compact">OK</button>
              <button type="button" class="btn btn--ghost btn--compact" data-action="cancel-wallet-rename" aria-label="Скасувати перейменування">✕</button>
            </form>
          </div>
        `;
      }
      return `
        <div class="manage-item">
          <div class="manage-item__row">
            <button
              type="button"
              class="icon-btn default-wallet-btn ${isDefault ? 'is-default' : ''}"
              data-action="set-default-wallet"
              data-name="${escapeHtml(wallet)}"
              aria-pressed="${isDefault ? 'true' : 'false'}"
              aria-label="${isDefault ? `${escapeHtml(wallet)} — рахунок за замовчуванням` : `Зробити ${escapeHtml(wallet)} рахунком за замовчуванням`}"
              title="${isDefault ? 'Рахунок за замовчуванням' : 'Зробити за замовчуванням'}"
            >${isDefault ? '★' : '☆'}</button>
            <button
              type="button"
              class="icon-btn wallet-icon-trigger ${isIconOpen ? 'is-open' : ''}"
              data-action="toggle-wallet-icon-picker"
              data-name="${escapeHtml(wallet)}"
              aria-expanded="${isIconOpen ? 'true' : 'false'}"
              aria-label="Змінити іконку для ${escapeHtml(wallet)}"
              title="Обрати іконку картки"
            >${activeIconSvg}</button>
            <span class="manage-item__title-btn">${escapeHtml(wallet)}</span>
            <button type="button" class="btn btn--outline btn--compact" data-action="start-wallet-rename" data-index="${idx}">Змінити</button>
            <button type="button" class="icon-btn" data-action="delete-wallet" data-index="${idx}" aria-label="Видалити рахунок ${escapeHtml(wallet)}">✕</button>
          </div>
          ${isIconOpen ? `
            <div class="wallet-icon-picker-wrap">
              <div class="field-hint">Оберіть іконку для «${escapeHtml(wallet)}»</div>
              <div class="wallet-icon-picker-grid" role="group" aria-label="Іконка для рахунку ${escapeHtml(wallet)}">
                ${WALLET_ICON_OPTIONS.map((opt) => {
                  const isPicked = activeIconKey === opt.key;
                  return `
                    <button
                      type="button"
                      class="wallet-icon-pick-btn ${isPicked ? 'is-selected' : ''}"
                      data-action="set-wallet-icon"
                      data-name="${escapeHtml(wallet)}"
                      data-icon="${opt.key}"
                      title="${escapeHtml(opt.label)}"
                      aria-label="${escapeHtml(opt.label)}"
                      aria-pressed="${isPicked ? 'true' : 'false'}"
                    >${getWalletIconSvgByKey(opt.key)}</button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
          <form class="wallet-init-row" data-form-action="save-wallet-balance" data-name="${escapeHtml(wallet)}">
            <span class="field-hint">Поч. баланс (₴):</span>
            <input
              type="number"
              class="wallet-init-input"
              step="0.01"
              inputmode="decimal"
              value="${escapeHtml(initVal)}"
              placeholder="0"
              aria-label="Початковий баланс ${escapeHtml(wallet)}"
            >
            <button type="submit" class="btn btn--outline btn--compact" style="min-height:36px;padding:0 10px;">OK</button>
          </form>
        </div>
      `;
    })
    .join('');

  // Список категорій і підкатегорій
  const catListEl = document.getElementById('settingsCategoriesList');
  const totalCats = state.categories.length;
  catListEl.innerHTML = state.categories
    .map((cat, idx) => {
      const isOpen = state.openSettingsCatId === cat.id;
      const isFirst = idx === 0;
      const isLast = idx === totalCats - 1;

      const subsHtml = (cat.subcategories || [])
        .map((sub, sIdx) => {
          const subKey = `${cat.id}:${sIdx}`;
          const isSubIconOpen = state.openSettingsSubIcon === subKey;
          const activeSubIcon = (cat.subIcons && cat.subIcons[sub]) || '';
          const triggerSvg = getSubcategoryIconSvgByKey(activeSubIcon);
          return `
          <div class="sub-manage-item">
          <form
            class="sub-manage-row"
            data-form-action="rename-subcategory"
            data-cat-id="${escapeHtml(cat.id)}"
            data-sub-index="${sIdx}"
          >
            <button
              type="button"
              class="icon-btn sub-icon-trigger ${isSubIconOpen ? 'is-open' : ''}"
              data-action="toggle-sub-icon-picker"
              data-cat-id="${escapeHtml(cat.id)}"
              data-sub-index="${sIdx}"
              aria-expanded="${isSubIconOpen ? 'true' : 'false'}"
              aria-label="Іконка підкатегорії ${escapeHtml(sub)}"
              title="Обрати іконку"
            >${triggerSvg || '<span class="sub-icon-trigger__empty" aria-hidden="true">＋</span>'}</button>
            <input
              type="text"
              class="text-input"
              value="${escapeHtml(sub)}"
              maxlength="40"
              data-sub-input="${escapeHtml(cat.id)}:${sIdx}"
              aria-label="Назва підкатегорії"
            >
            <button type="submit" class="btn btn--outline btn--compact">OK</button>
            <button
              type="button"
              class="icon-btn"
              data-action="delete-subcategory"
              data-cat-id="${escapeHtml(cat.id)}"
              data-sub-index="${sIdx}"
              aria-label="Видалити підкатегорію ${escapeHtml(sub)}"
            >✕</button>
          </form>
          ${isSubIconOpen ? `
            <div class="sub-icon-picker" role="group" aria-label="Іконка для підкатегорії ${escapeHtml(sub)}">
              <button
                type="button"
                class="sub-icon-pick-btn sub-icon-pick-btn--none ${activeSubIcon ? '' : 'is-selected'}"
                data-action="set-sub-icon"
                data-cat-id="${escapeHtml(cat.id)}"
                data-sub-index="${sIdx}"
                data-icon=""
                title="Без іконки"
                aria-label="Без іконки"
              >∅</button>
              ${SUBCATEGORY_ICON_OPTIONS.map((opt) => `
                <button
                  type="button"
                  class="sub-icon-pick-btn ${activeSubIcon === opt.key ? 'is-selected' : ''}"
                  data-action="set-sub-icon"
                  data-cat-id="${escapeHtml(cat.id)}"
                  data-sub-index="${sIdx}"
                  data-icon="${opt.key}"
                  title="${escapeHtml(opt.label)}"
                  aria-label="${escapeHtml(opt.label)}"
                  aria-pressed="${activeSubIcon === opt.key ? 'true' : 'false'}"
                >${getSubcategoryIconSvgByKey(opt.key)}</button>
              `).join('')}
            </div>
          ` : ''}
          </div>
        `;
        })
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
            <div class="order-btns">
              <button
                type="button"
                class="icon-btn order-btn"
                data-action="move-category"
                data-id="${escapeHtml(cat.id)}"
                data-dir="up"
                aria-label="Підняти категорію ${escapeHtml(cat.name)}"
                ${isFirst ? 'disabled' : ''}
              >↑</button>
              <button
                type="button"
                class="icon-btn order-btn"
                data-action="move-category"
                data-id="${escapeHtml(cat.id)}"
                data-dir="down"
                aria-label="Опустити категорію ${escapeHtml(cat.name)}"
                ${isLast ? 'disabled' : ''}
              >↓</button>
            </div>
          </div>
          ${isOpen ? `
            <div class="manage-item__details">
              <form class="inline-form" data-form-action="rename-category" data-id="${escapeHtml(cat.id)}">
                <input
                  type="text"
                  class="text-input"
                  id="renameCatInput_${escapeHtml(cat.id)}"
                  value="${escapeHtml(cat.name)}"
                  maxlength="40"
                  aria-label="Перейменувати категорію"
                >
                <button type="submit" class="btn btn--solid btn--compact">Зберегти</button>
              </form>
              <div class="field-label">Ілюстрація картки</div>
              <div class="icon-picker-grid" role="group" aria-label="Ілюстрація для категорії ${escapeHtml(cat.name)}">
                ${ILLUSTRATION_OPTIONS.map((opt) => {
                  const activeKey = resolveCategoryIllustrationKey(cat);
                  const isPicked = activeKey === opt.key;
                  return `
                    <button
                      type="button"
                      class="icon-pick-btn ${isPicked ? 'is-selected' : ''}"
                      data-action="set-category-icon"
                      data-id="${escapeHtml(cat.id)}"
                      data-icon="${opt.key}"
                      title="${escapeHtml(opt.label)}"
                      aria-label="Ілюстрація: ${escapeHtml(opt.label)}"
                      aria-pressed="${isPicked ? 'true' : 'false'}"
                    >${getIllustrationSvgByKey(opt.key)}</button>
                  `;
                }).join('')}
              </div>
              <div class="field-label">Підкатегорії</div>
              <div class="sub-manage-list">${subsHtml || '<span class="field-hint">Підкатегорій поки немає.</span>'}</div>
              <form class="inline-form" data-form-action="add-subcategory" data-id="${escapeHtml(cat.id)}">
                <input
                  type="text"
                  class="text-input"
                  id="newSubInput_${escapeHtml(cat.id)}"
                  maxlength="40"
                  placeholder="Нова підкатегорія"
                  aria-label="Нова підкатегорія"
                >
                <button type="submit" class="btn btn--outline btn--compact">Додати</button>
              </form>
              <button type="button" class="btn btn--ghost btn--block" data-action="delete-category" data-id="${escapeHtml(cat.id)}">
                Видалити категорію «${escapeHtml(cat.name)}»
              </button>
            </div>
          ` : ''}
        </div>
      `;
    })
    .join('');

  // Список груп категорій (для кільцевої діаграми у Звіті)
  const groupListEl = document.getElementById('settingsCategoryGroupsList');
  if (groupListEl) {
    const groups = Array.isArray(state.settings.categoryGroups) ? state.settings.categoryGroups : [];
    const catIdToGroupName = new Map();
    groups.forEach((g) => {
      (g.categoryIds || []).forEach((cid) => {
        if (!catIdToGroupName.has(cid)) catIdToGroupName.set(cid, g.name);
      });
    });

    if (groups.length === 0) {
      groupListEl.innerHTML = '<span class="field-hint">Груп поки немає. Додайте першу групу вище, щоб об\'єднувати категорії на діаграмі.</span>';
    } else {
      groupListEl.innerHTML = groups
        .map((grp) => {
          const isOpen = state.openSettingsGroupId === grp.id;
          const memberCount = (grp.categoryIds || []).filter((cid) => state.categories.some((c) => c.id === cid)).length;
          return `
            <div class="manage-item">
              <div class="manage-item__row">
                <button
                  type="button"
                  class="manage-item__title-btn"
                  data-action="toggle-settings-group"
                  data-id="${escapeHtml(grp.id)}"
                  aria-expanded="${isOpen ? 'true' : 'false'}"
                >
                  <span class="group-title-wrap">
                    ${grp.color ? `<span class="donut-dot" style="background-color:${escapeHtml(grp.color)}" aria-hidden="true"></span>` : ''}
                    <span>${escapeHtml(grp.name)}</span>
                  </span>
                  <span class="manage-item__sub-count">${memberCount} кат. ${isOpen ? '▲' : '▼'}</span>
                </button>
              </div>
              ${isOpen ? `
                <div class="manage-item__details">
                  <form class="inline-form" data-form-action="rename-category-group" data-id="${escapeHtml(grp.id)}">
                    <input
                      type="text"
                      class="text-input"
                      id="renameGroupInput_${escapeHtml(grp.id)}"
                      value="${escapeHtml(grp.name)}"
                      maxlength="40"
                      aria-label="Перейменувати групу"
                    >
                    <button type="submit" class="btn btn--solid btn--compact">Зберегти</button>
                  </form>
                  <div class="field-label">Категорії в групі</div>
                  <div class="group-cats-grid">
                    ${state.categories.map((cat) => {
                      const inThis = (grp.categoryIds || []).includes(cat.id);
                      const otherGrpName = !inThis ? catIdToGroupName.get(cat.id) : '';
                      return `
                        <button
                          type="button"
                          class="chip-btn group-cat-chip ${inThis ? 'is-selected' : ''}"
                          data-action="toggle-cat-in-group"
                          data-group-id="${escapeHtml(grp.id)}"
                          data-cat-id="${escapeHtml(cat.id)}"
                          aria-pressed="${inThis ? 'true' : 'false'}"
                        >
                          <span>${inThis ? '✓ ' : ''}${escapeHtml(cat.name)}</span>
                          ${otherGrpName ? `<span class="group-cat-chip__other">(${escapeHtml(otherGrpName)})</span>` : ''}
                        </button>
                      `;
                    }).join('')}
                  </div>
                  <button type="button" class="btn btn--ghost btn--block" data-action="delete-category-group" data-id="${escapeHtml(grp.id)}">
                    Видалити групу «${escapeHtml(grp.name)}»
                  </button>
                </div>
              ` : ''}
            </div>
          `;
        })
        .join('');
    }
  }

  // Список джерел доходу
  const incListEl = document.getElementById('settingsIncomeSourcesList');
  if (incListEl) {
    const incSources = state.settings.incomeSources || [];
    const totalInc = incSources.length;
    incListEl.innerHTML = incSources
      .map((src, idx) => {
        const isDefault = src === state.settings.defaultIncomeSource;
        const isEditing = state.editingIncomeSourceIndex === idx;
        const isFirst = idx === 0;
        const isLast = idx === totalInc - 1;

        if (isEditing) {
          return `
            <div class="manage-item">
              <form class="manage-item__row" data-form-action="save-income-source-rename" data-index="${idx}">
                <input
                  type="text"
                  class="text-input"
                  id="editIncomeSourceInput_${idx}"
                  value="${escapeHtml(src)}"
                  maxlength="40"
                  aria-label="Нова назва джерела доходу"
                  data-autofocus
                >
                <button type="submit" class="btn btn--solid btn--compact">OK</button>
                <button type="button" class="btn btn--ghost btn--compact" data-action="cancel-income-source-rename" aria-label="Скасувати перейменування">✕</button>
              </form>
            </div>
          `;
        }

        return `
          <div class="manage-item">
            <div class="manage-item__row manage-item__row--compact">
              <button
                type="button"
                class="icon-btn default-wallet-btn ${isDefault ? 'is-default' : ''}"
                data-action="set-default-income-source"
                data-name="${escapeHtml(src)}"
                aria-pressed="${isDefault ? 'true' : 'false'}"
                aria-label="${isDefault ? `${escapeHtml(src)} — джерело за замовчуванням` : `Зробити ${escapeHtml(src)} джерелом за замовчуванням`}"
                title="${isDefault ? 'Джерело за замовчуванням' : 'Зробити за замовчуванням'}"
              >${isDefault ? '★' : '☆'}</button>
              <button
                type="button"
                class="manage-item__title-btn"
                data-action="start-income-source-rename"
                data-index="${idx}"
                title="Перейменувати"
              >
                <span>${escapeHtml(src)}</span>
              </button>
              <div class="order-btns">
                <button
                  type="button"
                  class="icon-btn order-btn"
                  data-action="move-income-source"
                  data-index="${idx}"
                  data-dir="up"
                  aria-label="Підняти джерело ${escapeHtml(src)}"
                  ${isFirst ? 'disabled' : ''}
                >↑</button>
                <button
                  type="button"
                  class="icon-btn order-btn"
                  data-action="move-income-source"
                  data-index="${idx}"
                  data-dir="down"
                  aria-label="Опустити джерело ${escapeHtml(src)}"
                  ${isLast ? 'disabled' : ''}
                >↓</button>
              </div>
              <button
                type="button"
                class="icon-btn order-btn"
                data-action="start-income-source-rename"
                data-index="${idx}"
                aria-label="Перейменувати джерело ${escapeHtml(src)}"
                title="Перейменувати"
              >✎</button>
              <button
                type="button"
                class="icon-btn order-btn"
                data-action="delete-income-source"
                data-index="${idx}"
                aria-label="Видалити джерело ${escapeHtml(src)}"
                title="Видалити"
              >✕</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Безпека та вібровідгук
  const hapticsBtn = document.getElementById('toggleHapticsBtn');
  if (hapticsBtn) {
    const on = state.settings.hapticsEnabled !== false;
    hapticsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    hapticsBtn.textContent = on ? 'Увімкнено' : 'Вимкнено';
  }

  const sec = state.settings.securityConfig || { pinHash: '', credentialId: '' };
  const hasPin = Boolean(sec.pinHash);
  const disablePinBtn = document.getElementById('disablePinBtn');
  const bioToggleBtn = document.getElementById('toggleBiometricBtn');
  if (disablePinBtn) disablePinBtn.hidden = !hasPin;
  if (bioToggleBtn) {
    const supported = hasPin && (await isBiometricSupported());
    bioToggleBtn.hidden = !supported;
    if (supported) {
      bioToggleBtn.textContent = sec.credentialId
        ? 'Вимкнути біометрію'
        : 'Увімкнути біометрію (FaceID / відбиток)';
    }
  }
}
