/**
 * Локальний модуль безпеки: хешування PIN-коду (SHA-256), біометрія WebAuthn
 * та контролер екрану блокування #lockScreen.
 */
import { LOCK_STORAGE_KEY } from './constants.js';

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64Url(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const finalStr = mod ? padded + '='.repeat(4 - mod) : padded;
  const binary = atob(finalStr);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Детермінований fallback-хеш на випадок відсутності crypto.subtle (не-HTTPS) */
function fallbackHash(str) {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/** Хешує 4-значний PIN-код через SHA-256 (Web Crypto API) */
export async function hashPin(pin) {
  const clean = String(pin || '').trim();
  if (!/^\d{4}$/.test(clean)) {
    throw new Error('PIN-код повинен складатися рівно з 4 цифр.');
  }
  const salted = 'vmy-fin-pin-v1:' + clean;

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(salted);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return bytesToHex(new Uint8Array(digest));
  }
  return 'fb_' + fallbackHash(salted);
}

export function syncLockFlag(isEnabled) {
  try {
    if (isEnabled) {
      localStorage.setItem(LOCK_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(LOCK_STORAGE_KEY);
      document.documentElement.removeAttribute('data-locked');
    }
  } catch (_err) {
    // Ігноруємо помилки доступу до localStorage
  }
}

export async function isBiometricSupported() {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch (_err) {
    return false;
  }
}

/** Реєструє платформовий біометричний ключ (FaceID / відбиток) */
export async function registerBiometric() {
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new Uint8Array(16);
  crypto.getRandomValues(userId);

  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Витрати' },
      user: {
        id: userId,
        name: 'owner',
        displayName: 'Власник'
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 }
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required'
      },
      timeout: 60000
    }
  });

  if (!cred || !cred.rawId) {
    throw new Error('Не вдалося зареєструвати біометрію.');
  }
  return bytesToBase64Url(cred.rawId);
}

/** Запитує біометричну перевірку користувача */
export async function authenticateBiometric(credentialIdB64) {
  if (!credentialIdB64) return false;
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          type: 'public-key',
          id: base64UrlToBytes(credentialIdB64)
        }
      ],
      userVerification: 'required',
      timeout: 60000
    }
  });

  return Boolean(assertion);
}

/* ==================== КОНТРОЛЕР ЕКРАНУ БЛОКУВАННЯ ==================== */

let pinBuffer = '';
let activeSecurityConfig = { pinHash: '', credentialId: '' };
let onUnlockCallback = null;
let lockBound = false;

function renderLockDots(isError = false) {
  const dotsWrap = document.getElementById('lockPinDots');
  if (!dotsWrap) return;
  dotsWrap.classList.toggle('is-error', isError);
  dotsWrap.querySelectorAll('.pin-dot').forEach((dot, idx) => {
    dot.classList.toggle('is-filled', idx < pinBuffer.length);
  });
}

function setLockError(msg) {
  const errEl = document.getElementById('lockErrorText');
  if (errEl) {
    errEl.textContent = msg || '';
    errEl.hidden = !msg;
  }
}

export function unlockApp() {
  pinBuffer = '';
  renderLockDots(false);
  setLockError('');
  const screen = document.getElementById('lockScreen');
  if (screen) screen.hidden = true;
  document.documentElement.removeAttribute('data-locked');
  if (typeof onUnlockCallback === 'function') {
    onUnlockCallback();
  }
}

export async function lockApp(securityConfig, { onUnlock, tryBio = false } = {}) {
  activeSecurityConfig = securityConfig || { pinHash: '', credentialId: '' };
  onUnlockCallback = onUnlock || null;

  if (!activeSecurityConfig.pinHash) {
    syncLockFlag(false);
    unlockApp();
    return;
  }

  pinBuffer = '';
  renderLockDots(false);
  setLockError('');
  syncLockFlag(true);
  document.documentElement.setAttribute('data-locked', 'true');

  const screen = document.getElementById('lockScreen');
  if (screen) screen.hidden = false;

  const bioBtn = document.getElementById('lockBioBtn');
  if (bioBtn) {
    const canBio = Boolean(activeSecurityConfig.credentialId) && (await isBiometricSupported());
    bioBtn.hidden = !canBio;
    if (canBio && tryBio) {
      try {
        const ok = await authenticateBiometric(activeSecurityConfig.credentialId);
        if (ok) unlockApp();
      } catch (_err) {
        // Користувач скасував — залишаємося на екрані PIN
      }
    }
  }
}

async function handleLockKey(key) {
  if (key === 'clear') {
    pinBuffer = '';
    setLockError('');
    renderLockDots(false);
    return;
  }

  if (key === 'backspace') {
    pinBuffer = pinBuffer.slice(0, -1);
    setLockError('');
    renderLockDots(false);
    return;
  }

  if (!/^\d$/.test(key) || pinBuffer.length >= 4) return;
  pinBuffer += key;
  setLockError('');
  renderLockDots(false);

  if (pinBuffer.length === 4) {
    try {
      const candidateHash = await hashPin(pinBuffer);
      if (candidateHash === activeSecurityConfig.pinHash) {
        unlockApp();
      } else {
        pinBuffer = '';
        renderLockDots(true);
        setLockError('Невірний PIN-код. Спробуйте ще раз.');
      }
    } catch (_err) {
      pinBuffer = '';
      renderLockDots(true);
      setLockError('Помилка перевірки PIN-коду.');
    }
  }
}

export function initLockScreen() {
  if (lockBound) return;
  lockBound = true;

  const keypad = document.getElementById('lockKeypad');
  if (keypad) {
    keypad.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-pin-key]');
      if (!btn) return;
      handleLockKey(btn.dataset.pinKey);
    });
  }

  const bioBtn = document.getElementById('lockBioBtn');
  if (bioBtn) {
    bioBtn.addEventListener('click', async () => {
      if (!activeSecurityConfig.credentialId) return;
      try {
        const ok = await authenticateBiometric(activeSecurityConfig.credentialId);
        if (ok) unlockApp();
      } catch (_err) {
        setLockError('Біометричний вхід скасовано.');
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    const screen = document.getElementById('lockScreen');
    if (!screen || screen.hidden) return;
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      handleLockKey(event.key);
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      handleLockKey('backspace');
    } else if (event.key === 'Escape') {
      event.preventDefault();
      handleLockKey('clear');
    }
  });
}
