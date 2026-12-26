import { centsToExpr } from './utils.js';

/**
 * Безпечно обчислює вираз із операторами + та − у цілих копійках (без eval).
 * Наприклад: "45+120+35" -> { totalCents: 20000, hasOperator: true, isValid: true }.
 * Якщо вираз закінчується оператором (напр. "45+120+"), ігнорує хвостовий оператор.
 */
export function evaluateExpression(rawExpr) {
  const normalized = String(rawExpr || '')
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/−/g, '-');

  if (!normalized || normalized === '-') {
    return { expression: '0', totalCents: 0, isValid: true, hasOperator: false };
  }

  // Видаляємо хвостові оператори лише для попереднього підрахунку
  const stripped = normalized.replace(/[+-]+$/, '');
  if (!stripped) {
    return { expression: normalized, totalCents: 0, isValid: true, hasOperator: false };
  }

  // Розбиваємо на токени зі знаком: [+-]?\d*(\.\d*)?
  const tokens = stripped.match(/[+-]?(\d+\.?\d*|\.\d+)/g);
  if (!tokens || tokens.join('') !== stripped) {
    return {
      expression: normalized,
      totalCents: 0,
      isValid: false,
      hasOperator: /[+-]/.test(stripped.slice(1))
    };
  }

  let totalCents = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const num = Number(token);
    if (!Number.isFinite(num)) {
      return { expression: normalized, totalCents: 0, isValid: false, hasOperator: true };
    }
    totalCents += Math.round(num * 100);
  }

  const hasOperator = /[+-]/.test(stripped.slice(1)) || /[+-]$/.test(normalized);
  return {
    expression: normalized,
    totalCents,
    isValid: true,
    hasOperator
  };
}

/** Застосовує натискання клавіші калькулятора до поточного рядка виразу */
export function applyKeypadKey(currentExpr, key) {
  let expr = String(currentExpr || '0');

  if (key === 'clear') return '0';

  if (key === 'backspace') {
    if (expr.length <= 1) return '0';
    const next = expr.slice(0, -1);
    return next === '' || next === '-' ? '0' : next;
  }

  if (key === '=') {
    const result = evaluateExpression(expr);
    if (!result.isValid) return expr;
    return result.totalCents <= 0 ? '0' : centsToExpr(result.totalCents);
  }

  if (key === '+' || key === '-') {
    if (expr === '0' && key === '+') return '0';
    if (expr === '0' && key === '-') return '0';
    // Якщо останній символ уже оператор — замінюємо його
    if (/[+-]$/.test(expr)) {
      return expr.slice(0, -1) + key;
    }
    // Прибираємо висячу крапку перед оператором
    if (expr.endsWith('.')) {
      expr = expr.slice(0, -1);
    }
    return expr + key;
  }

  if (key === '.') {
    const parts = expr.split(/[+-]/);
    const lastTerm = parts[parts.length - 1];
    if (lastTerm.includes('.')) return expr;
    if (lastTerm === '' || /[+-]$/.test(expr)) {
      return expr + '0.';
    }
    return expr + '.';
  }

  // Цифри 0–9
  if (/^\d$/.test(key)) {
    const match = /([^+-]*)$/.exec(expr);
    const lastTerm = match ? match[1] : expr;

    // Обмеження до 2 цифр після крапки
    const dotIdx = lastTerm.indexOf('.');
    if (dotIdx !== -1 && lastTerm.length - dotIdx > 2) {
      return expr;
    }

    // Обмеження довжини одного числа до 9 цілих цифр
    if (dotIdx === -1 && lastTerm.length >= 9) {
      return expr;
    }

    if (expr === '0') {
      return key;
    }

    if (lastTerm === '0' && /[+-]0$/.test(expr)) {
      return expr.slice(0, -1) + key;
    }

    return expr + key;
  }

  return expr;
}

/** Обчислює підсумок і залишок для режиму «Спліт чека» */
export function computeSplitSummary(splitTotalExpr, splitParts) {
  const totalEval = evaluateExpression(splitTotalExpr);
  const totalCents = Math.max(0, totalEval.totalCents);
  let partsSumCents = 0;
  const partEvals = (Array.isArray(splitParts) ? splitParts : []).map((part) => {
    const ev = evaluateExpression(part.expr);
    partsSumCents += Math.max(0, ev.totalCents);
    return ev;
  });
  return {
    totalEval,
    totalCents,
    partEvals,
    partsSumCents,
    remainderCents: totalCents - partsSumCents
  };
}
