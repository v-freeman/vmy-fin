/**
 * Спільні константи додатку «Витрати».
 */
export const MONTHS_NOMINATIVE = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
];

export const MONTHS_GENITIVE = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'
];

export const MONTHS_SHORT = [
  'січ.', 'лют.', 'бер.', 'квіт.', 'трав.', 'черв.',
  'лип.', 'серп.', 'вер.', 'жовт.', 'лист.', 'груд.'
];

export const INCOME_SOURCES = [
  'Зарплата',
  'Фріланс',
  'Кешбек',
  'Подарунок',
  'Інший дохід'
];

export const DEBT_ACTIONS = ['lend', 'repay_in', 'borrow', 'repay_out'];

export const DEBT_ACTION_META = {
  lend: {
    label: 'Я дав у борг',
    shortLabel: 'Дав у борг',
    walletInflow: false,
    personDeltaSign: 1
  },
  repay_in: {
    label: 'Мені повернули',
    shortLabel: 'Повернули мені',
    walletInflow: true,
    personDeltaSign: -1
  },
  borrow: {
    label: 'Я взяв у борг',
    shortLabel: 'Взяв у борг',
    walletInflow: true,
    personDeltaSign: -1
  },
  repay_out: {
    label: 'Я повернув',
    shortLabel: 'Я повернув',
    walletInflow: false,
    personDeltaSign: 1
  }
};

export const SUPPORTED_CURRENCIES = ['UAH', 'USD', 'EUR'];

export const CURRENCY_SYMBOLS = {
  UAH: '₴',
  USD: '$',
  EUR: '€'
};

/** Базові курси в копійках за 1 одиницю валюти */
export const DEFAULT_FX_RATES = {
  USD: 4150,
  EUR: 4500
};

export const MAX_SPLIT_PARTS = 3;
export const MIN_SPLIT_PARTS = 2;

export const HISTORY_PAGE_SIZE = 50;

export const BACKUP_REMINDER_MS = 30 * 24 * 60 * 60 * 1000;
export const BACKUP_REMINDER_MIN_EXPENSES = 5;

export const THEME_STORAGE_KEY = 'vmy_fin_theme';
export const LOCK_STORAGE_KEY = 'vmy_fin_locked';
export const PRIVACY_STORAGE_KEY = 'vmy_fin_privacy';
