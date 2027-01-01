import { MONTHS_NOMINATIVE, MONTHS_GENITIVE, MONTHS_SHORT } from './constants.js';

export const TAG_REGEX = /(^|\s)(#[\p{L}\p{N}_-]+)/gu;

/** Екранує текст перед вставкою в HTML (захист від XSS) */
export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Повертає локальну дату у форматі YYYY-MM-DD (без зміщення UTC) */
export function getLocalTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Повертає локальну дату зі зміщенням у днях (напр. -1 для вчора) */
export function getLocalDateWithOffset(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + Number(daysOffset || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Повертає локальний місяць у форматі YYYY-MM */
export function getLocalMonthISO(dateObj) {
  const d = dateObj || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Зміщує YYYY-MM на delta місяців */
export function shiftMonthISO(monthIso, delta) {
  const parts = String(monthIso || '').split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1 + delta, 1);
  return getLocalMonthISO(d);
}

/** Повертає кількість днів у місяці YYYY-MM (28..31) */
export function getDaysInMonth(monthIso) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthIso || ''));
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return new Date(year, month, 0).getDate();
}

/** Форматує YYYY-MM у вигляд «Грудень 2026» */
export function formatMonthLabel(monthIso) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso || '');
  if (!match) return monthIso || '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return monthIso;
  return `${MONTHS_NOMINATIVE[monthIndex]} ${year}`;
}

/** Короткий підпис місяця для графіка («груд.») */
export function formatMonthShort(monthIso) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso || '');
  if (!match) return monthIso || '';
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return monthIso;
  return MONTHS_SHORT[monthIndex];
}

/** Форматує дату YYYY-MM-DD для заголовка дня в історії */
export function formatDayHeading(dateIso) {
  const today = getLocalTodayISO();
  const yesterday = getLocalDateWithOffset(-1);

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso || '');
  if (!match) return dateIso || '';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const base = `${day} ${MONTHS_GENITIVE[monthIdx] || ''}`;

  if (dateIso === today) return `Сьогодні, ${base}`;
  if (dateIso === yesterday) return `Вчора, ${base}`;
  const currentYear = new Date().getFullYear();
  return year === currentYear ? base : `${base} ${year}`;
}

/** Коротко форматує timestamp у вигляд «26 груд. 2026» */
export function formatDateShort(timestampMs) {
  const num = Number(timestampMs);
  if (!Number.isFinite(num) || num <= 0) return '';
  const d = new Date(num);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()] || ''} ${d.getFullYear()}`;
}

/** Форматує копійки у зручний грошовий рядок без зайвих нулів */
export function formatMoney(cents, withSymbol = true) {
  const safeCents = Math.round(Number(cents) || 0);
  const sign = safeCents < 0 ? '−' : '';
  const abs = Math.abs(safeCents);
  const uah = Math.floor(abs / 100);
  const kop = abs % 100;
  const intPart = uah.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  const numStr = kop === 0 ? intPart : `${intPart}.${String(kop).padStart(2, '0')}`;
  return withSymbol === false ? `${sign}${numStr}` : `${sign}${numStr} ₴`;
}

/** Маскує чутливі суми в режимі конфіденційності */
export function formatSensitiveMoney(cents, masked = false, withSymbol = true) {
  if (masked) {
    return withSymbol === false ? '••••' : '•••• ₴';
  }
  return formatMoney(cents, withSymbol);
}

/** Безпечний легкий вібровідгук на підтримуваних смартфонах */
export function triggerHaptic(enabled = true, durationMs = 10) {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch (_err) {
    // Ігноруємо обмеження браузера
  }
}

/** Перетворює копійки в числовий рядок для редактора виразу */
export function centsToExpr(cents) {
  const safe = Math.max(0, Math.round(Number(cents) || 0));
  if (safe === 0) return '0';
  if (safe % 100 === 0) return String(safe / 100);
  return (safe / 100).toFixed(2).replace(/0+$/, '');
}

/** Перетворює копійки (включно з від'ємними) у числовий рядок */
export function signedCentsToExpr(cents) {
  const safe = Math.round(Number(cents) || 0);
  if (safe === 0) return '0';
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (abs % 100 === 0) return `${sign}${abs / 100}`;
  return `${sign}${(abs / 100).toFixed(2).replace(/0+$/, '')}`;
}

/** Відображає вираз із пробілами навколо +, − та × */
export function formatExpressionDisplay(expr) {
  const raw = String(expr || '0');
  return raw.replace(/([+\-*])/g, (op, _p, offset) => {
    if (offset === 0) return op === '-' ? '−' : '';
    if (op === '*') return ' × ';
    return op === '-' ? ' − ' : ' + ';
  });
}

/** Повертає масив #тегів із тексту */
export function extractTags(text) {
  const str = String(text || '');
  const found = [];
  const regex = new RegExp(TAG_REGEX.source, 'gu');
  let match;
  while ((match = regex.exec(str)) !== null) {
    if (match[2]) found.push(match[2]);
  }
  return found;
}

/**
 * Повертає всі збережені #теги зі статистикою використання (без урахування регістру).
 * Додаткові тексти (наприклад, шаблони) додають теги з лічильником 0, якщо їх ще немає у витратах.
 */
export function getSavedTagStats(expenses, extraTexts = []) {
  const counts = new Map();
  const list = Array.isArray(expenses) ? expenses : [];

  for (let i = 0; i < list.length; i++) {
    const exp = list[i];
    if (!exp || !exp.comment) continue;
    const tags = extractTags(exp.comment);
    const seenInExpense = new Set();
    for (let j = 0; j < tags.length; j++) {
      const display = tags[j];
      const key = display.toLowerCase();
      if (seenInExpense.has(key)) continue;
      seenInExpense.add(key);
      if (counts.has(key)) {
        counts.get(key).count += 1;
      } else {
        counts.set(key, { tag: display, count: 1, firstIdx: i });
      }
    }
  }

  const extras = Array.isArray(extraTexts) ? extraTexts : [];
  for (let i = 0; i < extras.length; i++) {
    const text = extras[i];
    if (!text) continue;
    const tags = extractTags(text);
    for (let j = 0; j < tags.length; j++) {
      const display = tags[j];
      const key = display.toLowerCase();
      if (!counts.has(key)) {
        counts.set(key, { tag: display, count: 0, firstIdx: list.length + i });
      }
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.firstIdx - b.firstIdx))
    .map(({ tag, count }) => ({ tag, count }));
}

/**
 * Повертає найпопулярніші #теги зі списку витрат (без урахування регістру).
 */
export function getPopularTags(expenses, limit = 6) {
  return getSavedTagStats(expenses)
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.tag);
}

/**
 * Знаходить активний токен #тегу під курсором (або повертає null).
 */
export function findActiveHashtagToken(text, cursorPos) {
  const str = String(text || '');
  const pos = Math.max(0, Math.min(str.length, Number.isFinite(cursorPos) ? cursorPos : str.length));
  const before = str.slice(0, pos);
  const beforeMatch = before.match(/(?:^|\s)(#[\p{L}\p{N}_-]*)$/u);
  if (!beforeMatch) return null;

  const beforeToken = beforeMatch[1];
  const start = pos - beforeToken.length;
  const after = str.slice(pos);
  const afterMatch = after.match(/^[\p{L}\p{N}_-]+/u);
  const end = pos + (afterMatch ? afterMatch[0].length : 0);

  return {
    start,
    end,
    query: beforeToken,
    prefix: beforeToken.slice(1).toLowerCase(),
    fullToken: str.slice(start, end)
  };
}

/**
 * Повертає підказки збережених #тегів для активного токена під курсором.
 */
export function getTagSuggestions(expenses, text, cursorPos, { limit = 8, extraTexts = [] } = {}) {
  const str = String(text || '');
  const token = findActiveHashtagToken(str, cursorPos);
  if (!token) return { token: null, items: [] };

  const outsideText = `${str.slice(0, token.start)} ${str.slice(token.end)}`;
  const usedOutside = new Set(extractTags(outsideText).map((t) => t.toLowerCase()));
  const stats = getSavedTagStats(expenses, extraTexts);
  const ranked = [];

  for (let i = 0; i < stats.length; i++) {
    const entry = stats[i];
    const tagLower = entry.tag.toLowerCase();
    if (usedOutside.has(tagLower)) continue;
    if (token.prefix.length > 0 && tagLower === `#${token.prefix}`) continue;

    let rank = -1;
    if (token.prefix === '') {
      rank = 0;
    } else {
      const body = tagLower.slice(1);
      if (body.startsWith(token.prefix)) rank = 0;
      else if (body.includes(token.prefix)) rank = 1;
    }
    if (rank === -1) continue;
    ranked.push({ entry, rank, idx: i });
  }

  ranked.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx));
  return {
    token,
    items: ranked.slice(0, Math.max(0, limit)).map((r) => r.entry)
  };
}

/**
 * Підставляє вибраний #тег замість активного токена з дотриманням ліміту довжини.
 */
export function applyTagSuggestion(text, token, tag, { maxLength = 120, appendSpace = true } = {}) {
  const str = String(text || '');
  const cleanTag = String(tag || '').trim();
  if (!token || !Number.isFinite(token.start) || !Number.isFinite(token.end) || !cleanTag) {
    return {
      text: str,
      cursorPos: token && Number.isFinite(token.end) ? token.end : str.length,
      changed: false,
      limitReached: false
    };
  }

  const before = str.slice(0, token.start);
  const after = str.slice(token.end);
  let insert = cleanTag;
  let cursorPos;

  if (after.length > 0) {
    if (maxLength > 0 && (before.length + insert.length + after.length) > maxLength) {
      return { text: str, cursorPos: token.end, changed: false, limitReached: true };
    }
    cursorPos = (appendSpace && /^\s/.test(after))
      ? before.length + cleanTag.length + 1
      : before.length + cleanTag.length;
  } else {
    if (appendSpace) {
      const withSpace = `${cleanTag} `;
      insert = (maxLength > 0 && (before.length + withSpace.length) > maxLength)
        ? cleanTag
        : withSpace;
    }
    if (maxLength > 0 && (before.length + insert.length) > maxLength) {
      return { text: str, cursorPos: token.end, changed: false, limitReached: true };
    }
    cursorPos = before.length + insert.length;
  }

  return {
    text: before + insert + after,
    cursorPos,
    changed: true,
    limitReached: false
  };
}

/**
 * Додає або видаляє #тег у тексті коментаря як окремий токен (case-insensitive).
 */
export function toggleTagInText(currentText, tag, maxLength = 120) {
  const text = String(currentText || '');
  const cleanTag = String(tag || '').trim();
  if (!cleanTag) return { text, changed: false, limitReached: false };

  const targetLower = cleanTag.toLowerCase();
  const tokens = text.split(/(\s+)/);
  let found = false;

  const filtered = tokens.filter((part) => {
    if (!part || /^\s+$/.test(part)) return true;
    if (part.toLowerCase() === targetLower) {
      found = true;
      return false;
    }
    return true;
  });

  if (found) {
    const next = filtered.join('').replace(/\s+/g, ' ').trim();
    return { text: next, changed: true, limitReached: false };
  }

  const trimmed = text.trim();
  const candidate = trimmed ? `${trimmed} ${cleanTag}` : cleanTag;
  if (candidate.length > maxLength) {
    return { text, changed: false, limitReached: true };
  }
  return { text: candidate, changed: true, limitReached: false };
}

/** Підсвічує #теги у коментарі без використання небеспечного HTML */
export function formatCommentHtml(comment, interactive = true) {
  const safe = escapeHtml(comment);
  const regex = new RegExp(TAG_REGEX.source, 'gu');
  if (!interactive) {
    return safe.replace(regex, '$1<span class="tag">$2</span>');
  }
  return safe.replace(
    regex,
    '$1<button type="button" class="tag tag-btn" data-action="filter-by-tag" data-tag="$2">$2</button>'
  );
}

/**
 * Безпечне екранування клітинки CSV із захистом від формульних ін'єкцій.
 */
export function csvSafeCell(value, isNumeric = false) {
  let str = String(value == null ? '' : value);
  if (!isNumeric && /^[\t\r\n ]*[=+\-@|%]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function getTxTypeLabel(expOrType, debtAction) {
  const type = typeof expOrType === 'object' && expOrType ? expOrType.type : expOrType;
  const action = typeof expOrType === 'object' && expOrType ? expOrType.debtAction : debtAction;
  if (type === 'income') return 'Дохід';
  if (type === 'transfer') return 'Переказ';
  if (type === 'debt') {
    if (action === 'repay_in') return 'Борг: мені повернули';
    if (action === 'borrow') return 'Борг: я взяв';
    if (action === 'repay_out') return 'Борг: я повернув';
    return 'Борг: я дав';
  }
  return 'Витрата';
}

/** Формує повний CSV-контент із UTF-8 BOM для коректної кирилиці */
export function buildCsvContent(expenses) {
  const headers = [
    'Дата',
    'ID чека',
    'Категорія',
    'Підкатегорія',
    'Сума (грн)',
    'Рахунок',
    'Коментар',
    'Спліт',
    'Тип'
  ];
  const rows = [headers.map((h) => csvSafeCell(h, false)).join(',')];

  (Array.isArray(expenses) ? expenses : []).forEach((exp) => {
    const typeLabel = getTxTypeLabel(exp);
    let walletCell = exp.wallet || '';
    if (exp.type === 'transfer' && exp.toWallet) {
      walletCell = `${exp.wallet || ''} → ${exp.toWallet}`;
    } else if (exp.type === 'debt') {
      walletCell = exp.skipWallet ? 'Старий борг (без рахунку)' : (exp.wallet || '');
    }
    (exp.items || []).forEach((item) => {
      const amountStr = (item.amountCents / 100).toFixed(2);
      rows.push(
        [
          csvSafeCell(exp.date, false),
          csvSafeCell(exp.id, false),
          csvSafeCell(item.categoryName, false),
          csvSafeCell(item.subcategory || '', false),
          csvSafeCell(amountStr, true),
          csvSafeCell(walletCell, false),
          csvSafeCell(exp.comment || '', false),
          csvSafeCell(exp.isSplit ? 'Так' : 'Ні', false),
          csvSafeCell(typeLabel, false)
        ].join(',')
      );
    });
  });

  return '\uFEFF' + rows.join('\r\n');
}

/** Відкладений виклик (debounce) */
export function debounce(fn, waitMs = 150) {
  let timer = null;
  return function debounced(...args) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args);
    }, waitMs);
  };
}

/** Завантажує файл у браузері через Blob */
export function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
