/**
 * Модуль локального сховища даних на базі IndexedDB (ES-модуль + window.ExpenseDB).
 * Усі грошові суми зберігаються також у цілих копійках (amountCents),
 * щоб уникнути похибок чисел з рухомою комою.
 */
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

/** Базові налаштування додатку */
const DEFAULT_SETTINGS = {
  theme: 'light',
  walletsEnabled: true,
  wallets: ['Картка', 'Готівка'],
  defaultWallet: 'Картка',
  monthlyBudgetCents: 0,
  lastBackupAt: 0
};

let dbInstance = null;
let currentDbName = null;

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

/** Очищує та нормалізує один запис витрати */
function sanitizeExpense(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Некоректний запис витрати.');
  }

  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ? raw.date
    : '';
  if (!date) {
    throw new Error('Некоректна дата витрати (очікується РРРР-ММ-ДД).');
  }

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
  const now = Date.now();
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : now;
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : now;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('exp'),
    date,
    amountCents: totalCents,
    amount: totalCents / 100,
    isSplit: items.length > 1 || Boolean(raw.isSplit && items.length > 1),
    items,
    wallet: String(raw.wallet || '').trim(),
    comment: String(raw.comment || '').trim(),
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
    icon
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

  const rawBudget = Number(src.monthlyBudgetCents);
  const monthlyBudgetCents = Number.isFinite(rawBudget) && rawBudget >= 0
    ? Math.round(rawBudget)
    : 0;

  const rawBackup = Number(src.lastBackupAt);
  const lastBackupAt = Number.isFinite(rawBackup) && rawBackup > 0
    ? Math.round(rawBackup)
    : 0;

  return {
    theme,
    walletsEnabled,
    wallets: safeWallets,
    defaultWallet,
    monthlyBudgetCents,
    lastBackupAt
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
      const val = Array.isArray(DEFAULT_SETTINGS[key])
        ? DEFAULT_SETTINGS[key].slice()
        : DEFAULT_SETTINGS[key];
      setStore.put({ key, value: val });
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

/**
 * Ініціалізує IndexedDB, створює об'єктні сховища та заповнює стартові дані.
 * @param {string} [customDbName] Ім'я бази даних (для ізольованих тестів)
 * @returns {Promise<IDBDatabase>}
 */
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

/**
 * Повертає всі записи витрат, відсортовані за датою (найновіші зверху),
 * а в межах дня — за часом створення (найновіші зверху).
 */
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

/** Створює або оновлює запис витрати */
export async function saveExpense(expense) {
  const db = await ensureDb();
  const sanitized = sanitizeExpense(expense);
  const tx = db.transaction(STORE_EXPENSES, 'readwrite');
  tx.objectStore(STORE_EXPENSES).put(sanitized);
  await txDone(tx);
  return sanitized;
}

/** Видаляє запис витрати за ідентифікатором */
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
 * Створює або оновлює категорію. Перевіряє унікальність назви (без урахування регістру).
 * Якщо назва існуючої категорії змінилась, оновлює categoryName у відповідних позиціях витрат.
 */
export async function saveCategory(category) {
  const db = await ensureDb();
  const sanitized = sanitizeCategory(category, 999);
  const tx = db.transaction([STORE_CATEGORIES, STORE_EXPENSES], 'readwrite');
  const catStore = tx.objectStore(STORE_CATEGORIES);
  const expStore = tx.objectStore(STORE_EXPENSES);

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

  // Синхронізація назви категорії в історичних витратах при перейменуванні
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
  }

  await txDone(tx);
  return sanitized;
}

/**
 * Перейменовує підкатегорію та синхронізує назву в історичних витратах в одній транзакції.
 */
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
  const updatedCat = Object.assign({}, cat, { subcategories: subs });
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

/**
 * Оновлює порядок категорій згідно з переданим масивом ідентифікаторів.
 */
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

  const merged = {
    theme: DEFAULT_SETTINGS.theme,
    walletsEnabled: DEFAULT_SETTINGS.walletsEnabled,
    wallets: DEFAULT_SETTINGS.wallets.slice(),
    defaultWallet: DEFAULT_SETTINGS.defaultWallet,
    monthlyBudgetCents: DEFAULT_SETTINGS.monthlyBudgetCents,
    lastBackupAt: DEFAULT_SETTINGS.lastBackupAt
  };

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
  tx.objectStore(STORE_SETTINGS).put({ key, value });
  await txDone(tx);
}

/**
 * Перейменовує рахунок, перевіряє дублікати, оновлює defaultWallet
 * та синхронізує назву в історичних витратах в одній транзакції.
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
    const allExpenses = await requestToPromise(expStore.getAll());
    const now = Date.now();
    allExpenses.forEach((exp) => {
      if (exp && exp.wallet === oldName) {
        expStore.put(Object.assign({}, exp, { wallet: newName, updatedAt: now }));
      }
    });
  }

  await txDone(tx);
  return { oldName, newName };
}

/** Формує повну резервну копію даних у форматі JSON-об'єкта */
export async function exportBackup() {
  const [expenses, categories, settings] = await Promise.all([
    getAllExpenses(),
    getCategories(),
    getSettings()
  ]);

  return {
    app: 'vmy-fin',
    version: 1,
    exportedAt: new Date().toISOString(),
    expenses,
    categories,
    settings
  };
}

/**
 * Імпортує резервну копію JSON в одній транзакції.
 * Сумісно з резервними копіями version: 1 без нових полів налаштувань.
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
      lastBackupAt: existingSettings.lastBackupAt || 0
    });
    Object.keys(settingsToWrite).forEach((key) => {
      const val = Array.isArray(settingsToWrite[key])
        ? settingsToWrite[key].slice()
        : settingsToWrite[key];
      setStore.put({ key, value: val });
    });
  } else {
    cleanCategories.forEach((cat) => catStore.put(cat));
    if (cleanSettings) {
      Object.keys(cleanSettings).forEach((key) => {
        const val = Array.isArray(cleanSettings[key])
          ? cleanSettings[key].slice()
          : cleanSettings[key];
        setStore.put({ key, value: val });
      });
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
  renameWallet,
  exportBackup,
  importBackup,
  generateId
};

if (typeof window !== 'undefined') {
  window.ExpenseDB = ExpenseDB;
}

export default ExpenseDB;
