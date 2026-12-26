import { THEME_STORAGE_KEY } from './constants.js';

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
    metaTheme.setAttribute('content', resolved === 'dark' ? '#0a0a0a' : '#ffffff');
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
