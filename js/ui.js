import { THEME_STORAGE_KEY } from './constants.js';
import { escapeHtml, getTagSuggestions, applyTagSuggestion } from './utils.js';

/* ==================== ТЕМА ==================== */

export function getResolvedTheme(themeSetting) {
  if (themeSetting === 'dark') return 'dark';
  if (themeSetting === 'system') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return 'light';
}

export function syncThemeStorage(themeSetting) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeSetting);
  } catch (_err) {
    // Ігноруємо помилки доступу до localStorage (наприклад, приватний режим)
  }
}

export function applyTheme(themeSetting) {
  const resolved = getResolvedTheme(themeSetting);
  document.documentElement.setAttribute('data-theme', resolved);

  const metaTheme = document.getElementById('metaThemeColor');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#0b1020' : '#f4f6fb');
  }

  const toggleIcon = document.getElementById('themeToggleIcon');
  if (toggleIcon) {
    toggleIcon.textContent = resolved === 'dark' ? '☀' : '☾';
  }

  document.querySelectorAll('#themeSegmented .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.theme === themeSetting);
  });

  syncThemeStorage(themeSetting);
}

/* ==================== СТЕКОВІ МОДАЛЬНІ ВІКНА ТА FOCUS TRAP ==================== */

const modalStack = [];
let pendingConfirmHandler = null;

function getFocusableElements(container) {
  if (!container) return [];
  const selector = [
    'button:not([disabled]):not([hidden])',
    'input:not([disabled]):not([type="hidden"]):not([hidden])',
    'select:not([disabled]):not([hidden])',
    'textarea:not([disabled]):not([hidden])',
    'a[href]',
    '[tabindex]:not([tabindex="-1"])'
  ].join(',');

  return Array.from(container.querySelectorAll(selector)).filter(
    (el) => !el.closest('[hidden]') && el.offsetParent !== null
  );
}

export function getTopModalId() {
  return modalStack.length > 0 ? modalStack[modalStack.length - 1].id : null;
}

export function openModal(modalId, triggerEl = document.activeElement) {
  const el = document.getElementById(modalId);
  if (!el) return;

  const existingIdx = modalStack.findIndex((entry) => entry.id === modalId);
  if (existingIdx !== -1) {
    modalStack.splice(existingIdx, 1);
  }

  modalStack.push({
    id: modalId,
    restoreFocusEl: triggerEl instanceof HTMLElement ? triggerEl : null
  });

  el.hidden = false;
  document.body.style.overflow = 'hidden';

  const dialog = el.querySelector('.modal__dialog');
  const preferred = dialog ? dialog.querySelector('[data-autofocus]') : null;
  const focusTarget = preferred || getFocusableElements(dialog)[0] || null;
  if (focusTarget) {
    requestAnimationFrame(() => focusTarget.focus());
  }
}

export function closeModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.hidden = true;

  const idx = modalStack.findIndex((entry) => entry.id === modalId);
  let entry = null;
  if (idx !== -1) {
    entry = modalStack.splice(idx, 1)[0];
  }

  if (modalStack.length === 0) {
    document.body.style.overflow = '';
  }

  if (modalId === 'deleteModal') {
    pendingConfirmHandler = null;
  }

  if (entry && entry.restoreFocusEl && entry.restoreFocusEl.isConnected) {
    requestAnimationFrame(() => {
      try {
        entry.restoreFocusEl.focus();
      } catch (_err) {
        // Елемент міг стати невидимим
      }
    });
  }
}

export function closeTopModal() {
  const topId = getTopModalId();
  if (!topId) return false;
  closeModal(topId);
  return true;
}

export function trapModalTabKey(event) {
  if (event.key !== 'Tab') return;
  const topId = getTopModalId();
  if (!topId) return;

  const modalEl = document.getElementById(topId);
  const dialog = modalEl ? modalEl.querySelector('.modal__dialog') : null;
  const focusables = getFocusableElements(dialog);
  if (focusables.length === 0) return;

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;

  if (event.shiftKey) {
    if (active === first || !dialog.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !dialog.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

export function openConfirmModal({
  title,
  description,
  confirmLabel = 'Видалити',
  onConfirm,
  triggerEl = document.activeElement
}) {
  const titleEl = document.getElementById('deleteModalTitle');
  const descEl = document.getElementById('deleteModalDesc');
  const confirmBtn = document.getElementById('confirmDeleteBtn');

  if (titleEl) titleEl.textContent = title || 'Підтвердіть дію';
  if (descEl) descEl.textContent = description || 'Дію неможливо скасувати.';
  if (confirmBtn) confirmBtn.textContent = confirmLabel;

  pendingConfirmHandler = typeof onConfirm === 'function' ? onConfirm : null;
  openModal('deleteModal', triggerEl);
}

export async function runPendingConfirm() {
  const handler = pendingConfirmHandler;
  pendingConfirmHandler = null;
  closeModal('deleteModal');
  if (handler) {
    await handler();
  }
}

/* ==================== TOAST З ПІДТРИМКОЮ UNDO ==================== */

let toastTimer = null;
let toastActionHandler = null;

export function hideToast() {
  const toast = document.getElementById('toast');
  if (!toast) return;
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastActionHandler = null;
  toast.classList.remove('toast--interactive');
  toast.hidden = true;
}

export function showToast(message, options = {}) {
  const toast = document.getElementById('toast');
  const msgEl = document.getElementById('toastMessage');
  const actionBtn = document.getElementById('toastActionBtn');
  const closeBtn = document.getElementById('toastCloseBtn');
  if (!toast || !msgEl) return;

  const duration = options.duration !== undefined ? options.duration : 2800;
  const hasAction = Boolean(options.actionLabel && typeof options.onAction === 'function');
  const showClose = Boolean(options.dismissible || duration === 0);

  msgEl.textContent = message;

  if (actionBtn) {
    if (hasAction) {
      actionBtn.textContent = options.actionLabel;
      actionBtn.hidden = false;
      toastActionHandler = options.onAction;
    } else {
      actionBtn.hidden = true;
      toastActionHandler = null;
    }
  }

  if (closeBtn) {
    closeBtn.hidden = !showClose;
  }

  toast.classList.toggle('toast--interactive', hasAction || showClose);
  toast.hidden = false;

  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  if (duration > 0) {
    toastTimer = setTimeout(() => {
      hideToast();
    }, duration);
  }
}

export function bindToastEvents() {
  const actionBtn = document.getElementById('toastActionBtn');
  const closeBtn = document.getElementById('toastCloseBtn');

  if (actionBtn) {
    actionBtn.addEventListener('click', async () => {
      const handler = toastActionHandler;
      hideToast();
      if (handler) {
        await handler();
      }
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      hideToast();
    });
  }
}

/* ==================== АВТОДОПОВНЕННЯ #ТЕГІВ ==================== */

function highlightTagMatch(tag, prefix) {
  if (!prefix) return escapeHtml(tag);
  const body = tag.slice(1);
  const matchIdx = body.toLowerCase().indexOf(prefix.toLowerCase());
  if (matchIdx === -1) return escapeHtml(tag);

  const before = body.slice(0, matchIdx);
  const match = body.slice(matchIdx, matchIdx + prefix.length);
  const after = body.slice(matchIdx + prefix.length);
  return `#${escapeHtml(before)}<mark class="tag-suggestion-item__match">${escapeHtml(match)}</mark>${escapeHtml(after)}`;
}

/**
 * Підключає випадаюче меню автодоповнення збережених #тегів до текстового поля.
 */
export function attachTagAutocomplete({
  inputEl,
  listEl,
  getExpenses,
  getExtraTexts,
  maxLength = 120,
  appendSpace = true,
  limit = 8,
  onApplied
}) {
  if (!inputEl || !listEl) {
    return { update() {}, hide() {} };
  }

  let currentToken = null;
  let currentItems = [];
  let activeIndex = -1;
  let dismissedKey = null;
  let blurTimer = null;
  let isOpen = false;
  let suppressFocusUpdate = false;

  const getCursorPos = () => {
    try {
      return typeof inputEl.selectionStart === 'number'
        ? inputEl.selectionStart
        : inputEl.value.length;
    } catch (_err) {
      return inputEl.value.length;
    }
  };

  const getDismissKey = () => `${inputEl.value}\0${getCursorPos()}`;

  const updateActiveStyles = ({ scroll = false } = {}) => {
    const buttons = listEl.querySelectorAll('.tag-suggestion-item');
    buttons.forEach((btn, idx) => {
      const selected = idx === activeIndex;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected && scroll && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest' });
      }
    });

    if (isOpen && activeIndex >= 0 && buttons[activeIndex]) {
      inputEl.setAttribute('aria-activedescendant', buttons[activeIndex].id);
    } else {
      inputEl.removeAttribute('aria-activedescendant');
    }
  };

  const updatePosition = () => {
    const rect = inputEl.getBoundingClientRect();
    const viewportHeight = window.visualViewport
      ? window.visualViewport.height
      : window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    listEl.classList.toggle('tag-suggestions--up', spaceBelow < 180 && spaceAbove > spaceBelow);
  };

  const hide = ({ dismiss = false } = {}) => {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = null;
    }
    if (dismiss) {
      dismissedKey = getDismissKey();
    }
    isOpen = false;
    currentToken = null;
    currentItems = [];
    activeIndex = -1;
    listEl.hidden = true;
    listEl.innerHTML = '';
    listEl.classList.remove('tag-suggestions--up');
    inputEl.setAttribute('aria-expanded', 'false');
    inputEl.removeAttribute('aria-activedescendant');
  };

  const render = (token, items) => {
    currentToken = token;
    currentItems = items;
    activeIndex = 0;
    isOpen = true;

    const listId = listEl.id || 'tagSuggestions';
    listEl.innerHTML = items
      .map((item, idx) => {
        const selected = idx === activeIndex;
        const countHtml = item.count > 0
          ? `<span class="tag-suggestion-item__count">${item.count}</span>`
          : '';
        return `
          <button
            type="button"
            class="tag-suggestion-item${selected ? ' is-active' : ''}"
            role="option"
            tabindex="-1"
            id="${escapeHtml(listId)}_opt_${idx}"
            data-tag-suggestion-index="${idx}"
            aria-selected="${selected ? 'true' : 'false'}"
          >
            <span class="tag-suggestion-item__label">${highlightTagMatch(item.tag, token.prefix)}</span>
            ${countHtml}
          </button>
        `;
      })
      .join('');

    updatePosition();
    listEl.hidden = false;
    inputEl.setAttribute('aria-expanded', 'true');
    updateActiveStyles({ scroll: false });
  };

  const update = (force = false) => {
    if (document.activeElement !== inputEl && !force) {
      hide();
      return;
    }
    if (force) {
      dismissedKey = null;
    }

    const key = getDismissKey();
    if (!force && dismissedKey !== null && dismissedKey === key) {
      return;
    }
    if (dismissedKey !== null && dismissedKey !== key) {
      dismissedKey = null;
    }

    try {
      if (
        typeof inputEl.selectionStart === 'number' &&
        typeof inputEl.selectionEnd === 'number' &&
        inputEl.selectionStart !== inputEl.selectionEnd
      ) {
        hide();
        return;
      }
    } catch (_err) {
      // Ігноруємо для типів полів без підтримки selectionStart/selectionEnd
    }

    const expenses = typeof getExpenses === 'function' ? getExpenses() : [];
    const extraTexts = typeof getExtraTexts === 'function' ? getExtraTexts() : [];
    const result = getTagSuggestions(expenses, inputEl.value, getCursorPos(), {
      limit,
      extraTexts
    });

    if (!result.token || result.items.length === 0) {
      hide();
      return;
    }

    render(result.token, result.items);
  };

  const applyIndex = (idx) => {
    if (idx < 0 || idx >= currentItems.length || !currentToken) return;
    const chosen = currentItems[idx];
    const effectiveMax = maxLength > 0 ? maxLength : 0;
    const res = applyTagSuggestion(inputEl.value, currentToken, chosen.tag, {
      maxLength: effectiveMax,
      appendSpace
    });

    if (res.limitReached) {
      showToast('Досягнуто ліміту довжини коментаря (120 символів).');
      hide();
      return;
    }

    inputEl.value = res.text;
    hide();

    suppressFocusUpdate = true;
    try {
      if (document.activeElement !== inputEl) {
        inputEl.focus();
      }
    } finally {
      suppressFocusUpdate = false;
    }
    try {
      inputEl.setSelectionRange(res.cursorPos, res.cursorPos);
    } catch (_err) {
      // Деякі типи полів можуть не підтримувати setSelectionRange
    }
    dismissedKey = getDismissKey();

    if (typeof onApplied === 'function') {
      onApplied(inputEl.value, chosen.tag);
    }
  };

  inputEl.addEventListener('input', () => update(true));
  inputEl.addEventListener('focus', () => {
    if (suppressFocusUpdate) return;
    update(true);
  });
  inputEl.addEventListener('click', () => update(true));
  inputEl.addEventListener('keyup', (event) => {
    if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      update(false);
    }
  });

  inputEl.addEventListener('keydown', (event) => {
    if (!isOpen || currentItems.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activeIndex = (activeIndex + 1) % currentItems.length;
      updateActiveStyles({ scroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      activeIndex = (activeIndex - 1 + currentItems.length) % currentItems.length;
      updateActiveStyles({ scroll: true });
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      if (activeIndex >= 0 && activeIndex < currentItems.length) {
        event.preventDefault();
        applyIndex(activeIndex);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      hide({ dismiss: true });
    }
  });

  inputEl.addEventListener('blur', () => {
    if (blurTimer) clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      blurTimer = null;
      if (document.activeElement !== inputEl) {
        hide();
      }
    }, 150);
  });

  listEl.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });

  listEl.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const item = event.target.closest('[data-tag-suggestion-index]');
    if (!item) return;
    const idx = Number(item.dataset.tagSuggestionIndex);
    if (Number.isInteger(idx) && idx !== activeIndex && idx >= 0 && idx < currentItems.length) {
      activeIndex = idx;
      updateActiveStyles({ scroll: false });
    }
  });

  listEl.addEventListener('click', (event) => {
    const item = event.target.closest('[data-tag-suggestion-index]');
    if (!item) return;
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = null;
    }
    const idx = Number(item.dataset.tagSuggestionIndex);
    if (Number.isInteger(idx)) {
      applyIndex(idx);
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (!isOpen) return;
    if (inputEl.contains(event.target) || listEl.contains(event.target)) return;
    hide();
  });

  return { update, hide };
}
