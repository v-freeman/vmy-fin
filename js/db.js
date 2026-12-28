/**
 * Модуль локального сховища даних на базі IndexedDB (ES-модуль + window.ExpenseDB).
 * DB_VERSION залишається 1 для повної зворотної сумісності з відкритими вкладками та v1-бекапами.
 */
import { DEFAULT_FX_RATES, INCOME_SOURCES, DEBT_ACTIONS, DEBT_ACTION_META } from './constants.js';

const DEFAULT_DB_NAME = 'vmy_fin_db';
const DB_VERSION = 1;

const STORE_EXPENSES = 'expenses';
const STORE_CATEGORIES = 'categories';
const STORE_SETTINGS = 'settings';

/** Базовий набір категорій та підкатегорій */
const DEFAULT_CATEGORIES = [
  {
    id: 'cat_food',
    name: 'Продукти',
    subcategories: ['Супермаркет', 'Овочі та фрукти', 'Кава / Перекус', "М'ясо та риба"],
    order: 0,
    icon: 'food'
  },
  {
    id: 'cat_home',
    name: 'Побут',
    subcategories: ['Комунальні', 'Для дому', 'Побутова хімія', 'Одяг'],
    order: 1,
    icon: 'home'
  },
  {
    id: 'cat_transport',
    name: 'Транспорт',
    subcategories: ['Громадський', 'Таксі', 'Пальне', 'Обслуговування'],
    order: 2,
    icon: 'transport'
  },
  {
    id: 'cat_health',
    name: "Здоров'я",
    subcategories: ['Аптека', 'Лікарі', 'Спорт', 'Догляд'],
    order: 3,
    icon: 'health'
  },
  {
    id: 'cat_fun',
    name: 'Розваги',
    subcategories: ['Кафе та ресторани', 'Кіно / Події', 'Хобі', 'Подарунки'],
    order: 4,
    icon: 'fun'
  },
  {
    id: 'cat_subs',
    name: 'Підписки',
    subcategories: ['Стрімінг', 'Хмарні сервіси', "Мобільний зв'язок", 'Інтернет'],
    order: 5,
    icon: 'subs'
  },
  {
    id: 'cat_other',
    name: 'Інше',
    subcategories: ['Непередбачене', 'Благодійність', 'Послуги'],
    order: 6,
    icon: 'other'
  }
];

function createEmptyBudgetConfig(baseTotalCents = 0) {
  return {
    baseTotalCents: Math.max(0, Math.round(Number(baseTotalCents) || 0)),
    baseCategories: {},
    monthlyOverrides: {}
  };
}

/** Базові налаштування додатку */
const DEFAULT_SETTINGS = {
  theme: 'light',
  walletsEnabled: true,
  wallets: ['Картка', 'Готівка'],
  defaultWallet: 'Картка',
  incomeSources: INCOME_SOURCES.slice(),
  defaultIncomeSource: INCOME_SOURCES[0],
  monthlyBudgetCents: 0,
  lastBackupAt: 0,
  budgetConfig: createEmptyBudgetConfig(0),
  walletInitialBalances: {},
  walletIcons: {},
  categoryGroups: [],
  debtContacts: [],
  quickTemplates: [],
  recurringItems: [],
  fxRates: { USD: DEFAULT_FX_RATES.USD, EUR: DEFAULT_FX_RATES.EUR },
  hapticsEnabled: true,
  privacyMask: false,
  securityConfig: { pinHash: '', credentialId: '' }
};

let dbInstance = null;
let currentDbName = null;

function cloneSettingValue(val) {
  if (val && typeof val === 'object') {
    return JSON.parse(JSON.stringify(val));
  }
  return val;
}

/** Перетворює IDBRequest на Promise */
function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Помилка IndexedDB'));
  });
}

/** Очікує завершення транзакції IndexedDB */
function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Помилка транзакції IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('Транзакцію IndexedDB перервано'));
  });
}

/** Генерує унікальний ідентифікатор */
export function generateId(prefix) {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

/** Гарантує відкрите з'єднання з базою даних */
function ensureDb() {
  if (!dbInstance) {
    return Promise.reject(new Error('База даних ще не ініціалізована. Викличте init().'));
  }
  return Promise.resolve(dbInstance);
}

function sanitizeCurrencyMeta(rawMeta) {
  if (!rawMeta || typeof rawMeta !== 'object') return null;
  const code = String(rawMeta.code || '').toUpperCase();
  if (code !== 'USD' && code !== 'EUR') return null;
  const originalCents = Math.round(Number(rawMeta.originalCents));
  const rateCents = Math.round(Number(rawMeta.rateCents));
  if (!Number.isFinite(originalCents) || originalCents <= 0) return null;
  if (!Number.isFinite(rateCents) || rateCents <= 0) return null;
  return { code, originalCents, rateCents };
}

function resolveRawCents(raw) {
  if (Number.isInteger(raw.amountCents)) return raw.amountCents;
  const fromAmount = Math.round(Number(raw.amount) * 100);
  if (Number.isFinite(fromAmount) && fromAmount > 0) return fromAmount;
  const first = Array.isArray(raw.items) && raw.items[0] ? raw.items[0] : null;
  if (first) {
    if (Number.isInteger(first.amountCents)) return first.amountCents;
    const fromItem = Math.round(Number(first.amount) * 100);
    if (Number.isFinite(fromItem) && fromItem > 0) return fromItem;
  }
  return 0;
}

/** Очищує та нормалізує один запис (витрата, дохід або переказ) */
function sanitizeExpense(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Некоректний запис операції.');
  }

  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ? raw.date
    : '';
  if (!date) {
    throw new Error('Некоректна дата операції (очікується РРРР-ММ-ДД).');
  }

  const rawType = raw.type;
  const type = rawType === 'income' || rawType === 'transfer' || rawType === 'debt' ? rawType : 'expense';
  const now = Date.now();
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : now;
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : now;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('exp');
  const wallet = String(raw.wallet || '').trim();
  const comment = String(raw.comment || '').trim();
  const currencyMeta = sanitizeCurrencyMeta(raw.currencyMeta);

  if (type === 'income') {
    const cents = resolveRawCents(raw);
    if (!Number.isFinite(cents) || cents <= 0) {
      throw new Error('Сума доходу повинна бути більшою за 0.');
    }
    const incomeSource =
      String(raw.incomeSource || (raw.items && raw.items[0] && raw.items[0].categoryName) || 'Інший дохід').trim() ||
      'Інший дохід';
    return {
      id,
      type: 'income',
      date,
      amountCents: cents,
      amount: cents / 100,
      isSplit: false,
      items: [
        {
          categoryId: 'inc_source',
          categoryName: incomeSource,
          subcategory: '',
          amountCents: cents,
          amount: cents / 100
        }
      ],
      wallet,
      toWallet: '',
      incomeSource,
      comment,
      currencyMeta,
      recurringId: '',
      createdAt,
      updatedAt
    };
  }

  if (type === 'transfer') {
    const cents = resolveRawCents(raw);
    if (!Number.isFinite(cents) || cents <= 0) {
      throw new Error('Сума переказу повинна бути більшою за 0.');
    }
    const toWallet = String(
      raw.toWallet || (raw.items && raw.items[0] && raw.items[0].subcategory) || ''
    ).trim();
    if (!wallet || !toWallet || wallet === toWallet) {
      throw new Error('Оберіть різні рахунки для переказу.');
    }
    return {
      id,
      type: 'transfer',
      date,
      amountCents: cents,
      amount: cents / 100,
      isSplit: false,
      items: [
        {
          categoryId: 'transfer',
          categoryName: 'Переказ',
          subcategory: toWallet,
          amountCents: cents,
          amount: cents / 100
        }
      ],
      wallet,
      toWallet,
      incomeSource: '',
      comment,
      currencyMeta,
      recurringId: '',
      createdAt,
      updatedAt
    };
  }

  if (type === 'debt') {
    const cents = resolveRawCents(raw);
    if (!Number.isFinite(cents) || cents <= 0) {
      throw new Error('Сума боргу повинна бути більшою за 0.');
    }
    const debtAction = DEBT_ACTIONS.includes(raw.debtAction) ? raw.debtAction : 'lend';
    const debtPerson = String(
      raw.debtPerson || (raw.items && raw.items[0] && raw.items[0].categoryName) || ''
    )
      .trim()
      .slice(0, 50);
    if (!debtPerson) {
      throw new Error("Вкажіть ім'я людини для боргу.");
    }
    const skipWallet = Boolean(raw.skipWallet);
    const cleanWallet = skipWallet ? '' : wallet;
    const actionLabel = DEBT_ACTION_META[debtAction].label;
    return {
      id,
      type: 'debt',
      debtAction,
      debtPerson,
      skipWallet,
      date,
      amountCents: cents,
      amount: cents / 100,
      isSplit: false,
      items: [
        {
          categoryId: 'debt',
          categoryName: debtPerson,
          subcategory: actionLabel,
          amountCents: cents,
          amount: cents / 100
        }
      ],
      wallet: cleanWallet,
      toWallet: '',
      incomeSource: '',
      comment,
      currencyMeta,
      recurringId: '',
      createdAt,
      updatedAt
    };
  }

  // Звичайна витрата або спліт чека
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const cents = Number.isInteger(item.amountCents)
        ? item.amountCents
        : Math.round(Number(item.amount) * 100);
      if (!Number.isFinite(cents) || cents <= 0) return null;

      const categoryId = String(item.categoryId || '').trim() || 'cat_other';
      const categoryName = String(item.categoryName || '').trim() || 'Інше';
      const subcategory = String(item.subcategory || '').trim();

      return {
        categoryId,
        categoryName,
        subcategory,
        amountCents: cents,
        amount: cents / 100
      };
    })
    .filter(Boolean);

  if (items.length === 0) {
    throw new Error('Витрата повинна містити щонайменше одну позицію із сумою > 0.');
  }

  const totalCents = items.reduce((sum, item) => sum + item.amountCents, 0);
  const recurringId = typeof raw.recurringId === 'string' ? raw.recurringId.trim() : '';

  return {
    id,
    type: 'expense',
    date,
    amountCents: totalCents,
    amount: totalCents / 100,
    isSplit: items.length > 1 || Boolean(raw.isSplit && items.length > 1),
    items,
    wallet,
    toWallet: '',
    incomeSource: '',
    comment,
    currencyMeta,
    recurringId,
    createdAt,
    updatedAt
  };
}

/** Очищує та нормалізує категорію */
function sanitizeCategory(raw, fallbackOrder) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Некоректна категорія.');
  }
  const name = String(raw.name || '').trim();
  if (!name) {
    throw new Error('Назва категорії не може бути порожньою.');
  }
  const subs = Array.isArray(raw.subcategories)
    ? Array.from(
        new Set(
          raw.subcategories
            .map((s) => String(s || '').trim())
            .filter(Boolean)
        )
      )
    : [];
  const order = Number.isFinite(Number(raw.order)) ? Number(raw.order) : fallbackOrder;
  const icon = typeof raw.icon === 'string' ? raw.icon.trim() : '';
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('cat'),
    name,
    subcategories: subs,
    order,
    icon,
    subIcons: sanitizeSubIcons(raw.subIcons, subs)
  };
}

/** Залишає лише іконки для існуючих підкатегорій: { 'Назва підкатегорії': 'ключ' } */
function sanitizeSubIcons(rawMap, subs) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  subs.forEach((s) => {
    const key = typeof rawMap[s] === 'string' ? rawMap[s].trim() : '';
    if (key && key.length <= 30) out[s] = key;
  });
  return out;
}

function sanitizePositiveMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  Object.keys(rawMap).forEach((key) => {
    const cleanKey = String(key || '').trim();
    const val = Math.round(Number(rawMap[key]));
    if (cleanKey && Number.isFinite(val) && val > 0) {
      out[cleanKey] = val;
    }
  });
  return out;
}

function sanitizeBudgetConfig(rawConfig, fallbackMonthlyBudgetCents) {
  const hasRaw = rawConfig && typeof rawConfig === 'object';
  const baseTotalCents = hasRaw && Number.isFinite(Number(rawConfig.baseTotalCents))
    ? Math.max(0, Math.round(Number(rawConfig.baseTotalCents)))
    : Math.max(0, Math.round(Number(fallbackMonthlyBudgetCents) || 0));

  const baseCategories = hasRaw ? sanitizePositiveMap(rawConfig.baseCategories) : {};
  const monthlyOverrides = {};

  if (hasRaw && rawConfig.monthlyOverrides && typeof rawConfig.monthlyOverrides === 'object') {
    Object.keys(rawConfig.monthlyOverrides).forEach((monthIso) => {
      if (!/^\d{4}-\d{2}$/.test(monthIso)) return;
      const ov = rawConfig.monthlyOverrides[monthIso];
      if (!ov || typeof ov !== 'object') return;
      const hasTotal = ov.totalCents !== null && ov.totalCents !== undefined && Number.isFinite(Number(ov.totalCents));
      const totalCents = hasTotal ? Math.max(0, Math.round(Number(ov.totalCents))) : null;
      const categories = {};
      if (ov.categories && typeof ov.categories === 'object') {
        Object.keys(ov.categories).forEach((catId) => {
          const val = Math.round(Number(ov.categories[catId]));
          if (catId && Number.isFinite(val) && val >= 0) {
            categories[catId] = val;
          }
        });
      }
      if (totalCents !== null || Object.keys(categories).length > 0) {
        monthlyOverrides[monthIso] = { totalCents, categories };
      }
    });
  }

  return {
    baseTotalCents,
    baseCategories,
    monthlyOverrides
  };
}

function sanitizeWalletInitialBalances(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  Object.keys(rawMap).forEach((w) => {
    const key = String(w || '').trim();
    const val = Math.round(Number(rawMap[w]));
    if (key && Number.isFinite(val)) {
      out[key] = val;
    }
  });
  return out;
}

function sanitizeWalletIcons(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  Object.keys(rawMap).forEach((w) => {
    const key = String(w || '').trim();
    const icon = typeof rawMap[w] === 'string' ? rawMap[w].trim() : '';
    if (key && icon) {
      out[key] = icon;
    }
  });
  return out;
}

function sanitizeCategoryGroups(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set();
  const usedCatIds = new Set();
  return rawList
    .map((g) => {
      if (!g || typeof g !== 'object') return null;
      const name = String(g.name || '').trim();
      if (!name) return null;
      let id = typeof g.id === 'string' && g.id.trim() ? g.id.trim() : generateId('grp');
      if (seenIds.has(id)) id = generateId('grp');
      seenIds.add(id);
      const rawCats = Array.isArray(g.categoryIds) ? g.categoryIds : [];
      const categoryIds = [];
      rawCats.forEach((cid) => {
        const cleanCid = String(cid || '').trim();
        if (cleanCid && !usedCatIds.has(cleanCid)) {
          usedCatIds.add(cleanCid);
          categoryIds.push(cleanCid);
        }
      });
      const color = typeof g.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(g.color.trim())
        ? g.color.trim()
        : '';
      return {
        id,
        name: name.slice(0, 40),
        categoryIds,
        color
      };
    })
    .filter(Boolean);
}

function sanitizeDebtContacts(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  rawList.forEach((raw) => {
    const clean = String(raw || '').trim().slice(0, 50);
    if (!clean) return;
    const low = clean.toLowerCase();
    if (seen.has(low)) return;
    seen.add(low);
    out.push(clean);
  });
  return out;
}

function sanitizeQuickTemplates(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .slice(0, 24)
    .map((t) => {
      if (!t || typeof t !== 'object') return null;
      const title = String(t.title || '').trim();
      const amountCents = Math.round(Number(t.amountCents));
      if (!title || !Number.isFinite(amountCents) || amountCents <= 0) return null;
      return {
        id: typeof t.id === 'string' && t.id.trim() ? t.id.trim() : generateId('tpl'),
        title: title.slice(0, 40),
        amountCents,
        categoryId: String(t.categoryId || 'cat_other').trim() || 'cat_other',
        categoryName: String(t.categoryName || 'Інше').trim() || 'Інше',
        subcategory: String(t.subcategory || '').trim(),
        wallet: String(t.wallet || '').trim(),
        comment: String(t.comment || '').trim().slice(0, 120)
      };
    })
    .filter(Boolean);
}

function sanitizeRecurringItems(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((r) => {
      if (!r || typeof r !== 'object') return null;
      const title = String(r.title || '').trim();
      const amountCents = Math.round(Number(r.amountCents));
      const dayRaw = Math.round(Number(r.dayOfMonth));
      const dayOfMonth = Number.isFinite(dayRaw) ? Math.max(1, Math.min(31, dayRaw)) : 1;
      if (!title || !Number.isFinite(amountCents) || amountCents <= 0) return null;
      return {
        id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : generateId('rec'),
        title: title.slice(0, 50),
        amountCents,
        dayOfMonth,
        categoryId: String(r.categoryId || 'cat_subs').trim() || 'cat_subs',
        categoryName: String(r.categoryName || 'Підписки').trim() || 'Підписки',
        subcategory: String(r.subcategory || '').trim(),
        wallet: String(r.wallet || '').trim(),
        comment: String(r.comment || '').trim().slice(0, 120),
        active: typeof r.active === 'boolean' ? r.active : true
      };
    })
    .filter(Boolean);
}

function sanitizeFxRates(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const usd = Math.round(Number(src.USD));
  const eur = Math.round(Number(src.EUR));
  return {
    USD: Number.isFinite(usd) && usd > 0 ? usd : DEFAULT_FX_RATES.USD,
    EUR: Number.isFinite(eur) && eur > 0 ? eur : DEFAULT_FX_RATES.EUR
  };
}

function sanitizeSecurityConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    pinHash: typeof src.pinHash === 'string' ? src.pinHash.trim() : '',
    credentialId: typeof src.credentialId === 'string' ? src.credentialId.trim() : ''
  };
}

/** Очищує та нормалізує налаштування */
function sanitizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const validThemes = ['light', 'dark', 'system'];
  const theme = validThemes.includes(src.theme) ? src.theme : DEFAULT_SETTINGS.theme;
  const walletsEnabled =
    typeof src.walletsEnabled === 'boolean'
      ? src.walletsEnabled
      : DEFAULT_SETTINGS.walletsEnabled;
  const wallets = Array.isArray(src.wallets)
    ? Array.from(new Set(src.wallets.map((w) => String(w || '').trim()).filter(Boolean)))
    : DEFAULT_SETTINGS.wallets.slice();
  const safeWallets = wallets.length > 0 ? wallets : DEFAULT_SETTINGS.wallets.slice();
  const defaultWallet = safeWallets.includes(String(src.defaultWallet || '').trim())
    ? String(src.defaultWallet).trim()
    : safeWallets[0];

  const rawIncList = Array.isArray(src.incomeSources)
    ? src.incomeSources.map((s) => String(s || '').trim()).filter(Boolean)
    : DEFAULT_SETTINGS.incomeSources.slice();
  const seenInc = new Set();
  const dedupedInc = rawIncList.filter((s) => {
    const low = s.toLowerCase();
    if (seenInc.has(low)) return false;
    seenInc.add(low);
    return true;
  });
  const safeIncomeSources = dedupedInc.length > 0 ? dedupedInc : DEFAULT_SETTINGS.incomeSources.slice();
  const defaultIncomeSource = safeIncomeSources.includes(String(src.defaultIncomeSource || '').trim())
    ? String(src.defaultIncomeSource).trim()
    : safeIncomeSources[0];

  const rawBudget = Number(src.monthlyBudgetCents);
  const legacyBudgetCents = Number.isFinite(rawBudget) && rawBudget >= 0
    ? Math.round(rawBudget)
    : 0;

  const hasBudgetConfig = src.budgetConfig && typeof src.budgetConfig === 'object';
  const budgetConfig = sanitizeBudgetConfig(src.budgetConfig, legacyBudgetCents);
  const monthlyBudgetCents = hasBudgetConfig ? budgetConfig.baseTotalCents : legacyBudgetCents;

  const rawBackup = Number(src.lastBackupAt);
  const lastBackupAt = Number.isFinite(rawBackup) && rawBackup > 0
    ? Math.round(rawBackup)
    : 0;

  return {
    theme,
    walletsEnabled,
    wallets: safeWallets,
    defaultWallet,
    incomeSources: safeIncomeSources,
    defaultIncomeSource,
    monthlyBudgetCents,
    lastBackupAt,
    budgetConfig,
    walletInitialBalances: sanitizeWalletInitialBalances(src.walletInitialBalances),
    walletIcons: sanitizeWalletIcons(src.walletIcons),
    categoryGroups: sanitizeCategoryGroups(src.categoryGroups),
    debtContacts: sanitizeDebtContacts(src.debtContacts),
    quickTemplates: sanitizeQuickTemplates(src.quickTemplates),
    recurringItems: sanitizeRecurringItems(src.recurringItems),
    fxRates: sanitizeFxRates(src.fxRates),
    hapticsEnabled: typeof src.hapticsEnabled === 'boolean' ? src.hapticsEnabled : true,
    privacyMask: typeof src.privacyMask === 'boolean' ? src.privacyMask : false,
    securityConfig: sanitizeSecurityConfig(src.securityConfig)
  };
}

/** Заповнює порожню базу стартовими категоріями та налаштуваннями */
async function seedDefaultsIfNeeded(db) {
  const tx = db.transaction([STORE_CATEGORIES, STORE_SETTINGS], 'readwrite');
  const catStore = tx.objectStore(STORE_CATEGORIES);
  const setStore = tx.objectStore(STORE_SETTINGS);

  const catCount = await requestToPromise(catStore.count());
  if (catCount === 0) {
    DEFAULT_CATEGORIES.forEach((cat) => {
      catStore.put({
        id: cat.id,
        name: cat.name,
        subcategories: cat.subcategories.slice(),
        order: cat.order,
        icon: cat.icon || ''
      });
    });
  }

  const setCount = await requestToPromise(setStore.count());
  if (setCount === 0) {
    Object.keys(DEFAULT_SETTINGS).forEach((key) => {
      setStore.put({ key, value: cloneSettingValue(DEFAULT_SETTINGS[key]) });
    });
  }

  await txDone(tx);
}

/** Закриває поточне з'єднання з IndexedDB */
export function close() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    currentDbName = null;
  }
}

/** Ініціалізує IndexedDB */
export function init(customDbName = DEFAULT_DB_NAME) {
  const targetName = String(customDbName || DEFAULT_DB_NAME).trim() || DEFAULT_DB_NAME;

  if (dbInstance && currentDbName === targetName) {
    return Promise.resolve(dbInstance);
  }
  if (dbInstance && currentDbName !== targetName) {
    close();
  }

  if (typeof globalThis === 'undefined' || !('indexedDB' in globalThis)) {
    return Promise.reject(new Error('Ваш браузер не підтримує IndexedDB.'));
  }

  return new Promise((resolve, reject) => {
    const openReq = globalThis.indexedDB.open(targetName, DB_VERSION);

    openReq.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORE_EXPENSES)) {
        const expStore = db.createObjectStore(STORE_EXPENSES, { keyPath: 'id' });
        expStore.createIndex('by_date', 'date', { unique: false });
        expStore.createIndex('by_createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_CATEGORIES)) {
        db.createObjectStore(STORE_CATEGORIES, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };

    openReq.onsuccess = async () => {
      dbInstance = openReq.result;
      currentDbName = targetName;
      dbInstance.onversionchange = () => {
        close();
      };
      try {
        await seedDefaultsIfNeeded(dbInstance);
        resolve(dbInstance);
      } catch (err) {
        reject(err);
      }
    };

    openReq.onerror = () => {
      reject(openReq.error || new Error('Не вдалося відкрити IndexedDB.'));
    };
  });
}

/** Повертає всі операції, відсортовані за датою (найновіші зверху) */
export async function getAllExpenses() {
  const db = await ensureDb();
  const tx = db.transaction(STORE_EXPENSES, 'readonly');
  const store = tx.objectStore(STORE_EXPENSES);
  const items = await requestToPromise(store.getAll());
  await txDone(tx);

  return items.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

/** Створює або оновлює запис операції */
export async function saveExpense(expense) {
  const db = await ensureDb();
  const sanitized = sanitizeExpense(expense);
  const tx = db.transaction(STORE_EXPENSES, 'readwrite');
  tx.objectStore(STORE_EXPENSES).put(sanitized);
  await txDone(tx);
  return sanitized;
}

/** Видаляє запис за ідентифікатором */
export async function deleteExpense(id) {
  const db = await ensureDb();
  const tx = db.transaction(STORE_EXPENSES, 'readwrite');
  tx.objectStore(STORE_EXPENSES).delete(id);
  await txDone(tx);
}

/** Повертає всі категорії, відсортовані за полем order */
export async function getCategories() {
  const db = await ensureDb();
  const tx = db.transaction(STORE_CATEGORIES, 'readonly');
  const categories = await requestToPromise(tx.objectStore(STORE_CATEGORIES).getAll());
  await txDone(tx);

  return categories.sort((a, b) => {
    const ao = Number.isFinite(a.order) ? a.order : 9999;
    const bo = Number.isFinite(b.order) ? b.order : 9999;
    if (ao !== bo) return ao - bo;
    return String(a.name).localeCompare(String(b.name), 'uk');
  });
}

/**
 * Створює або оновлює категорію. Перевіряє дублікати та синхронізує
 * categoryName в історії витрат, швидких шаблонах і регулярних платежах.
 */
export async function saveCategory(category) {
  const db = await ensureDb();
  const sanitized = sanitizeCategory(category, 999);
  const tx = db.transaction([STORE_CATEGORIES, STORE_EXPENSES, STORE_SETTINGS], 'readwrite');
  const catStore = tx.objectStore(STORE_CATEGORIES);
  const expStore = tx.objectStore(STORE_EXPENSES);
  const setStore = tx.objectStore(STORE_SETTINGS);

  const allCats = await requestToPromise(catStore.getAll());
  const duplicate = allCats.find(
    (c) => c.id !== sanitized.id && String(c.name || '').toLowerCase() === sanitized.name.toLowerCase()
  );
  if (duplicate) {
    tx.abort();
    throw new Error('Категорія з такою назвою вже існує.');
  }

  const existing = allCats.find((c) => c.id === sanitized.id) || null;
  if (category.icon === undefined && existing && existing.icon) {
    sanitized.icon = existing.icon;
  }
  if (category.subIcons === undefined && existing && existing.subIcons) {
    sanitized.subIcons = sanitizeSubIcons(existing.subIcons, sanitized.subcategories);
  }
  if (!Number.isFinite(Number(category.order))) {
    if (existing && Number.isFinite(existing.order)) {
      sanitized.order = existing.order;
    } else {
      const maxOrder = allCats.reduce(
        (max, c) => Math.max(max, Number.isFinite(c.order) ? c.order : -1),
        -1
      );
      sanitized.order = maxOrder + 1;
    }
  }

  catStore.put(sanitized);

  if (existing && existing.name !== sanitized.name) {
    const allExpenses = await requestToPromise(expStore.getAll());
    const now = Date.now();
    allExpenses.forEach((exp) => {
      if (!Array.isArray(exp.items)) return;
      let changed = false;
      const nextItems = exp.items.map((item) => {
        if (item.categoryId === sanitized.id && item.categoryName !== sanitized.name) {
          changed = true;
          return Object.assign({}, item, { categoryName: sanitized.name });
        }
        return item;
      });
      if (changed) {
        expStore.put(Object.assign({}, exp, { items: nextItems, updatedAt: now }));
      }
    });

    const tplRow = await requestToPromise(setStore.get('quickTemplates'));
    if (tplRow && Array.isArray(tplRow.value)) {
      let changed = false;
      const nextTpls = tplRow.value.map((t) => {
        if (t && t.categoryId === sanitized.id && t.categoryName !== sanitized.name) {
          changed = true;
          return Object.assign({}, t, { categoryName: sanitized.name });
        }
        return t;
      });
      if (changed) setStore.put({ key: 'quickTemplates', value: nextTpls });
    }

    const recRow = await requestToPromise(setStore.get('recurringItems'));
    if (recRow && Array.isArray(recRow.value)) {
      let changed = false;
      const nextRecs = recRow.value.map((r) => {
        if (r && r.categoryId === sanitized.id && r.categoryName !== sanitized.name) {
          changed = true;
          return Object.assign({}, r, { categoryName: sanitized.name });
        }
        return r;
      });
      if (changed) setStore.put({ key: 'recurringItems', value: nextRecs });
    }
  }

  await txDone(tx);
  return sanitized;
}

/** Перейменовує підкатегорію та синхронізує назву в історичних витратах */
export async function renameSubcategory(catId, subIndex, rawNewName) {
  const newName = String(rawNewName || '').trim();
  if (!newName) {
    throw new Error('Назва підкатегорії не може бути порожньою.');
  }

  const db = await ensureDb();
  const tx = db.transaction([STORE_CATEGORIES, STORE_EXPENSES], 'readwrite');
  const catStore = tx.objectStore(STORE_CATEGORIES);
  const expStore = tx.objectStore(STORE_EXPENSES);

  const cat = await requestToPromise(catStore.get(catId));
  if (!cat) {
    tx.abort();
    throw new Error('Категорію не знайдено.');
  }

  const subs = Array.isArray(cat.subcategories) ? cat.subcategories.slice() : [];
  if (!Number.isInteger(subIndex) || subIndex < 0 || subIndex >= subs.length) {
    tx.abort();
    throw new Error('Підкатегорію не знайдено.');
  }

  const duplicate = subs.some(
    (s, i) => i !== subIndex && String(s || '').toLowerCase() === newName.toLowerCase()
  );
  if (duplicate) {
    tx.abort();
    throw new Error('Така підкатегорія вже існує.');
  }

  const oldName = subs[subIndex];
  subs[subIndex] = newName;
  const nextSubIcons = Object.assign({}, cat.subIcons || {});
  if (Object.prototype.hasOwnProperty.call(nextSubIcons, oldName)) {
    nextSubIcons[newName] = nextSubIcons[oldName];
    delete nextSubIcons[oldName];
  }
  const updatedCat = Object.assign({}, cat, { subcategories: subs, subIcons: nextSubIcons });
  catStore.put(updatedCat);

  if (oldName !== newName) {
    const allExpenses = await requestToPromise(expStore.getAll());
    const now = Date.now();
    allExpenses.forEach((exp) => {
      if (!Array.isArray(exp.items)) return;
      let changed = false;
      const nextItems = exp.items.map((item) => {
        const belongsToCategory = item.categoryId === catId || item.categoryName === cat.name;
        if (belongsToCategory && item.subcategory === oldName) {
          changed = true;
          return Object.assign({}, item, { subcategory: newName });
        }
        return item;
      });
      if (changed) {
        expStore.put(Object.assign({}, exp, { items: nextItems, updatedAt: now }));
      }
    });
  }

  await txDone(tx);
  return { category: updatedCat, oldName, newName };
}

/** Оновлює порядок категорій */
export async function reorderCategories(orderedIds) {
  const db = await ensureDb();
  const tx = db.transaction(STORE_CATEGORIES, 'readwrite');
  const catStore = tx.objectStore(STORE_CATEGORIES);
  const allCats = await requestToPromise(catStore.getAll());

  const byId = new Map(allCats.map((c) => [c.id, c]));
  const result = [];
  const used = new Set();

  (Array.isArray(orderedIds) ? orderedIds : []).forEach((id) => {
    if (byId.has(id) && !used.has(id)) {
      result.push(byId.get(id));
      used.add(id);
    }
  });

  const rest = allCats
    .filter((c) => !used.has(c.id))
    .sort((a, b) => {
      const ao = Number.isFinite(a.order) ? a.order : 9999;
      const bo = Number.isFinite(b.order) ? b.order : 9999;
      if (ao !== bo) return ao - bo;
      return String(a.name).localeCompare(String(b.name), 'uk');
    });

  const finalList = result.concat(rest).map((cat, idx) => {
    const next = Object.assign({}, cat, { order: idx });
    catStore.put(next);
    return next;
  });

  await txDone(tx);
  return finalList;
}

/** Видаляє категорію (не дозволяє видалити останню категорію) */
export async function deleteCategory(id) {
  const db = await ensureDb();
  const tx = db.transaction(STORE_CATEGORIES, 'readwrite');
  const catStore = tx.objectStore(STORE_CATEGORIES);
  const count = await requestToPromise(catStore.count());
  if (count <= 1) {
    tx.abort();
    throw new Error('Повинна залишатися щонайменше одна категорія.');
  }
  catStore.delete(id);
  await txDone(tx);
}

/** Повертає об'єкт налаштувань, об'єднаний зі значеннями за замовчуванням */
export async function getSettings() {
  const db = await ensureDb();
  const tx = db.transaction(STORE_SETTINGS, 'readonly');
  const rows = await requestToPromise(tx.objectStore(STORE_SETTINGS).getAll());
  await txDone(tx);

  const merged = {};
  Object.keys(DEFAULT_SETTINGS).forEach((k) => {
    merged[k] = cloneSettingValue(DEFAULT_SETTINGS[k]);
  });

  rows.forEach((row) => {
    if (row && row.key in merged) {
      merged[row.key] = row.value;
    }
  });

  return sanitizeSettings(merged);
}

/** Зберігає одне налаштування за ключем */
export async function saveSetting(key, value) {
  const db = await ensureDb();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  const setStore = tx.objectStore(STORE_SETTINGS);
  setStore.put({ key, value: cloneSettingValue(value) });

  // Синхронізуємо legacy monthlyBudgetCents -> budgetConfig.baseTotalCents
  if (key === 'monthlyBudgetCents') {
    const existingCfg = await requestToPromise(setStore.get('budgetConfig'));
    const nextCfg = sanitizeBudgetConfig(existingCfg && existingCfg.value, value);
    nextCfg.baseTotalCents = Math.max(0, Math.round(Number(value) || 0));
    setStore.put({ key: 'budgetConfig', value: nextCfg });
  }

  // Синхронізуємо budgetConfig -> legacy monthlyBudgetCents
  if (key === 'budgetConfig') {
    const nextCfg = sanitizeBudgetConfig(value, 0);
    setStore.put({ key: 'budgetConfig', value: nextCfg });
    setStore.put({ key: 'monthlyBudgetCents', value: nextCfg.baseTotalCents });
  }

  await txDone(tx);
}

/** Зручна обгортка для атомарного збереження budgetConfig */
export async function saveBudgetConfig(budgetConfig) {
  const clean = sanitizeBudgetConfig(budgetConfig, 0);
  await saveSetting('budgetConfig', clean);
  return clean;
}

/**
 * Перейменовує рахунок та синхронізує wallet, toWallet, defaultWallet,
 * walletInitialBalances, quickTemplates та recurringItems в одній транзакції.
 */
export async function renameWallet(walletIndex, rawNewName) {
  const newName = String(rawNewName || '').trim();
  if (!newName) {
    throw new Error('Назва рахунку не може бути порожньою.');
  }

  const settings = await getSettings();
  if (!Number.isInteger(walletIndex) || walletIndex < 0 || walletIndex >= settings.wallets.length) {
    throw new Error('Рахунок не знайдено.');
  }

  const duplicate = settings.wallets.some(
    (w, i) => i !== walletIndex && String(w || '').toLowerCase() === newName.toLowerCase()
  );
  if (duplicate) {
    throw new Error('Такий рахунок уже існує.');
  }

  const oldName = settings.wallets[walletIndex];
  const nextWallets = settings.wallets.slice();
  nextWallets[walletIndex] = newName;

  const db = await ensureDb();
  const tx = db.transaction([STORE_SETTINGS, STORE_EXPENSES], 'readwrite');
  const setStore = tx.objectStore(STORE_SETTINGS);
  const expStore = tx.objectStore(STORE_EXPENSES);

  setStore.put({ key: 'wallets', value: nextWallets });
  if (settings.defaultWallet === oldName) {
    setStore.put({ key: 'defaultWallet', value: newName });
  }

  if (oldName !== newName) {
    // Синхронізація початкового балансу
    const nextBalances = Object.assign({}, settings.walletInitialBalances);
    if (Object.prototype.hasOwnProperty.call(nextBalances, oldName)) {
      nextBalances[newName] = nextBalances[oldName];
      delete nextBalances[oldName];
      setStore.put({ key: 'walletInitialBalances', value: nextBalances });
    }

    // Синхронізація іконки рахунку
    const nextIcons = Object.assign({}, settings.walletIcons);
    if (Object.prototype.hasOwnProperty.call(nextIcons, oldName)) {
      nextIcons[newName] = nextIcons[oldName];
      delete nextIcons[oldName];
      setStore.put({ key: 'walletIcons', value: nextIcons });
    }

    // Синхронізація шаблонів
    const nextTemplates = settings.quickTemplates.map((t) =>
      t.wallet === oldName ? Object.assign({}, t, { wallet: newName }) : t
    );
    setStore.put({ key: 'quickTemplates', value: nextTemplates });

    // Синхронізація регулярних платежів
    const nextRecurring = settings.recurringItems.map((r) =>
      r.wallet === oldName ? Object.assign({}, r, { wallet: newName }) : r
    );
    setStore.put({ key: 'recurringItems', value: nextRecurring });

    // Синхронізація витрат, доходів і переказів (wallet та toWallet)
    const allExpenses = await requestToPromise(expStore.getAll());
    const now = Date.now();
    allExpenses.forEach((exp) => {
      if (!exp) return;
      let changed = false;
      const nextExp = Object.assign({}, exp);
      if (exp.wallet === oldName) {
        nextExp.wallet = newName;
        changed = true;
      }
      if (exp.type === 'transfer' && exp.toWallet === oldName) {
        nextExp.toWallet = newName;
        if (Array.isArray(exp.items) && exp.items[0]) {
          nextExp.items = [Object.assign({}, exp.items[0], { subcategory: newName })];
        }
        changed = true;
      }
      if (changed) {
        nextExp.updatedAt = now;
        expStore.put(nextExp);
      }
    });
  }

  await txDone(tx);
  return { oldName, newName };
}

/**
 * Перейменовує джерело доходу та синхронізує defaultIncomeSource,
 * exp.incomeSource і exp.items[0].categoryName в одній транзакції.
 */
export async function renameIncomeSource(sourceIndex, rawNewName) {
  const newName = String(rawNewName || '').trim();
  if (!newName) {
    throw new Error('Назва джерела доходу не може бути порожньою.');
  }

  const settings = await getSettings();
  if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= settings.incomeSources.length) {
    throw new Error('Джерело доходу не знайдено.');
  }

  const duplicate = settings.incomeSources.some(
    (s, i) => i !== sourceIndex && String(s || '').toLowerCase() === newName.toLowerCase()
  );
  if (duplicate) {
    throw new Error('Таке джерело доходу вже існує.');
  }

  const oldName = settings.incomeSources[sourceIndex];
  const nextSources = settings.incomeSources.slice();
  nextSources[sourceIndex] = newName;

  const db = await ensureDb();
  const tx = db.transaction([STORE_SETTINGS, STORE_EXPENSES], 'readwrite');
  const setStore = tx.objectStore(STORE_SETTINGS);
  const expStore = tx.objectStore(STORE_EXPENSES);

  setStore.put({ key: 'incomeSources', value: nextSources });
  if (settings.defaultIncomeSource === oldName) {
    setStore.put({ key: 'defaultIncomeSource', value: newName });
  }

  if (oldName !== newName) {
    const allExpenses = await requestToPromise(expStore.getAll());
    const now = Date.now();
    allExpenses.forEach((exp) => {
      if (!exp || exp.type !== 'income') return;
      const itemMatch = Array.isArray(exp.items) && exp.items[0] && exp.items[0].categoryName === oldName;
      if (exp.incomeSource === oldName || itemMatch) {
        const nextExp = Object.assign({}, exp, { incomeSource: newName, updatedAt: now });
        if (Array.isArray(exp.items) && exp.items[0]) {
          nextExp.items = [Object.assign({}, exp.items[0], { categoryName: newName })];
        }
        expStore.put(nextExp);
      }
    });
  }

  await txDone(tx);
  return { oldName, newName };
}

/**
 * Перейменовує контакт боргу та синхронізує debtContacts і всі записи type === 'debt'
 * в одній транзакції IndexedDB.
 */
export async function renameDebtPerson(rawOldName, rawNewName) {
  const oldName = String(rawOldName || '').trim().slice(0, 50);
  const newName = String(rawNewName || '').trim().slice(0, 50);
  if (!oldName || !newName) {
    throw new Error("Ім'я контакту не може бути порожнім.");
  }

  const oldLower = oldName.toLowerCase();
  const newLower = newName.toLowerCase();

  const db = await ensureDb();
  const tx = db.transaction([STORE_SETTINGS, STORE_EXPENSES], 'readwrite');
  const setStore = tx.objectStore(STORE_SETTINGS);
  const expStore = tx.objectStore(STORE_EXPENSES);

  const contactsRow = await requestToPromise(setStore.get('debtContacts'));
  const currentContacts = sanitizeDebtContacts(contactsRow && contactsRow.value);
  const allExpenses = await requestToPromise(expStore.getAll());

  if (oldLower !== newLower) {
    const contactCollision = currentContacts.some((c) => c.toLowerCase() === newLower);
    const expenseCollision = allExpenses.some(
      (exp) => exp && exp.type === 'debt' && String(exp.debtPerson || '').trim().toLowerCase() === newLower
    );
    if (contactCollision || expenseCollision) {
      tx.abort();
      throw new Error("Людина з таким ім'ям уже існує.");
    }
  }

  let replacedInContacts = false;
  const updatedContacts = currentContacts.map((c) => {
    if (c.toLowerCase() === oldLower) {
      replacedInContacts = true;
      return newName;
    }
    return c;
  });
  if (!replacedInContacts) {
    updatedContacts.push(newName);
  }
  setStore.put({ key: 'debtContacts', value: sanitizeDebtContacts(updatedContacts) });

  const now = Date.now();
  allExpenses.forEach((exp) => {
    if (!exp || exp.type !== 'debt') return;
    if (String(exp.debtPerson || '').trim().toLowerCase() === oldLower) {
      const nextExp = Object.assign({}, exp, { debtPerson: newName, updatedAt: now });
      if (Array.isArray(exp.items) && exp.items[0]) {
        nextExp.items = [Object.assign({}, exp.items[0], { categoryName: newName })];
      }
      expStore.put(nextExp);
    }
  });

  await txDone(tx);
  return { oldName, newName };
}

/** Видаляє контакт зі списку збережених контактів боргів */
export async function deleteDebtContact(rawName) {
  const targetLower = String(rawName || '').trim().toLowerCase();
  if (!targetLower) return;

  const db = await ensureDb();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  const setStore = tx.objectStore(STORE_SETTINGS);
  const row = await requestToPromise(setStore.get('debtContacts'));
  const currentContacts = sanitizeDebtContacts(row && row.value);
  const nextContacts = currentContacts.filter((c) => c.toLowerCase() !== targetLower);
  setStore.put({ key: 'debtContacts', value: nextContacts });
  await txDone(tx);
}

/**
 * Формує повну резервну копію JSON.
 * Поле securityConfig НЕ експортується, щоб не розкривати PIN-хеш або біометричний ключ.
 */
export async function exportBackup() {
  const [expenses, categories, settings] = await Promise.all([
    getAllExpenses(),
    getCategories(),
    getSettings()
  ]);

  const safeSettings = Object.assign({}, settings);
  safeSettings.securityConfig = { pinHash: '', credentialId: '' };

  return {
    app: 'vmy-fin',
    version: 1,
    exportedAt: new Date().toISOString(),
    expenses,
    categories,
    settings: safeSettings
  };
}

/**
 * Імпортує резервну копію JSON в одній транзакції.
 * Зберігає локальний securityConfig пристрою.
 */
export async function importBackup(payload, mode) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Некоректний формат файлу резервної копії.');
  }
  if (!Array.isArray(payload.expenses)) {
    throw new Error('У файлі відсутній масив витрат ("expenses").');
  }

  const importMode = mode === 'replace' ? 'replace' : 'merge';
  const cleanExpenses = payload.expenses.map((raw) => sanitizeExpense(raw));

  const hasCategories = Array.isArray(payload.categories) && payload.categories.length > 0;
  const cleanCategories = hasCategories
    ? payload.categories.map((cat, idx) => sanitizeCategory(cat, idx))
    : [];

  const existingSettings = await getSettings();
  const hasSettings = payload.settings && typeof payload.settings === 'object';
  let cleanSettings = null;
  if (hasSettings) {
    const mergedRaw = Object.assign({}, payload.settings);
    if (!Number(mergedRaw.lastBackupAt) && existingSettings.lastBackupAt > 0) {
      mergedRaw.lastBackupAt = existingSettings.lastBackupAt;
    }
    // Завжди зберігаємо локальні налаштування безпеки цього пристрою
    mergedRaw.securityConfig = existingSettings.securityConfig;
    cleanSettings = sanitizeSettings(mergedRaw);
  }

  const db = await ensureDb();
  const tx = db.transaction([STORE_EXPENSES, STORE_CATEGORIES, STORE_SETTINGS], 'readwrite');
  const expStore = tx.objectStore(STORE_EXPENSES);
  const catStore = tx.objectStore(STORE_CATEGORIES);
  const setStore = tx.objectStore(STORE_SETTINGS);

  if (importMode === 'replace') {
    expStore.clear();
    catStore.clear();
    setStore.clear();

    const catsToWrite = cleanCategories.length > 0 ? cleanCategories : DEFAULT_CATEGORIES;
    catsToWrite.forEach((cat) => catStore.put(cat));

    const settingsToWrite = cleanSettings || Object.assign({}, DEFAULT_SETTINGS, {
      lastBackupAt: existingSettings.lastBackupAt || 0,
      securityConfig: existingSettings.securityConfig
    });
    Object.keys(settingsToWrite).forEach((key) => {
      setStore.put({ key, value: cloneSettingValue(settingsToWrite[key]) });
    });
  } else {
    cleanCategories.forEach((cat) => catStore.put(cat));
    const debtPeopleFromExpenses = cleanExpenses
      .filter((e) => e && e.type === 'debt' && e.debtPerson)
      .map((e) => e.debtPerson);
    const mergedDebtContacts = sanitizeDebtContacts(
      []
        .concat(existingSettings.debtContacts || [])
        .concat((cleanSettings && cleanSettings.debtContacts) || [])
        .concat(debtPeopleFromExpenses)
    );
    if (cleanSettings) {
      cleanSettings.debtContacts = mergedDebtContacts;
      Object.keys(cleanSettings).forEach((key) => {
        setStore.put({ key, value: cloneSettingValue(cleanSettings[key]) });
      });
    } else if (mergedDebtContacts.length > 0) {
      setStore.put({ key: 'debtContacts', value: mergedDebtContacts });
    }
  }

  cleanExpenses.forEach((exp) => expStore.put(exp));

  await txDone(tx);
  return {
    expensesCount: cleanExpenses.length,
    categoriesCount: cleanCategories.length
  };
}

const ExpenseDB = {
  init,
  close,
  getAllExpenses,
  saveExpense,
  deleteExpense,
  getCategories,
  saveCategory,
  renameSubcategory,
  reorderCategories,
  deleteCategory,
  getSettings,
  saveSetting,
  saveBudgetConfig,
  renameWallet,
  renameIncomeSource,
  renameDebtPerson,
  deleteDebtContact,
  exportBackup,
  importBackup,
  generateId
};

if (typeof window !== 'undefined') {
  window.ExpenseDB = ExpenseDB;
}

export default ExpenseDB;
