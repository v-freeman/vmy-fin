/**
 * Модуль локального сховища даних на базі IndexedDB (window.ExpenseDB).
 * Усі грошові суми зберігаються також у цілих копійках (amountCents),
 * щоб уникнути похибок чисел з рухомою комою.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'vmy_fin_db';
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
      order: 0
    },
    {
      id: 'cat_home',
      name: 'Побут',
      subcategories: ['Комунальні', 'Для дому', 'Побутова хімія', 'Одяг'],
      order: 1
    },
    {
      id: 'cat_transport',
      name: 'Транспорт',
      subcategories: ['Громадський', 'Таксі', 'Пальне', 'Обслуговування'],
      order: 2
    },
    {
      id: 'cat_health',
      name: "Здоров'я",
      subcategories: ['Аптека', 'Лікарі', 'Спорт', 'Догляд'],
      order: 3
    },
    {
      id: 'cat_fun',
      name: 'Розваги',
      subcategories: ['Кафе та ресторани', 'Кіно / Події', 'Хобі', 'Подарунки'],
      order: 4
    },
    {
      id: 'cat_subs',
      name: 'Підписки',
      subcategories: ['Стрімінг', 'Хмарні сервіси', "Мобільний зв'язок", 'Інтернет'],
      order: 5
    },
    {
      id: 'cat_other',
      name: 'Інше',
      subcategories: ['Непередбачене', 'Благодійність', 'Послуги'],
      order: 6
    }
  ];

  /** Базові налаштування додатку */
  const DEFAULT_SETTINGS = {
    theme: 'light',
    walletsEnabled: true,
    wallets: ['Картка', 'Готівка'],
    defaultWallet: 'Картка'
  };

  let dbInstance = null;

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
  function generateId(prefix) {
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
        let cents = Number.isInteger(item.amountCents)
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
    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('cat'),
      name,
      subcategories: subs,
      order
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

    return {
      theme,
      walletsEnabled,
      wallets: safeWallets,
      defaultWallet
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
          order: cat.order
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

  /**
   * Ініціалізує IndexedDB, створює об'єктні сховища та заповнює стартові дані.
   * @returns {Promise<IDBDatabase>}
   */
  function init() {
    if (dbInstance) return Promise.resolve(dbInstance);

    if (!('indexedDB' in global)) {
      return Promise.reject(new Error('Ваш браузер не підтримує IndexedDB.'));
    }

    return new Promise((resolve, reject) => {
      const openReq = global.indexedDB.open(DB_NAME, DB_VERSION);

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
        dbInstance.onversionchange = () => {
          dbInstance.close();
          dbInstance = null;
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
   * @returns {Promise<Array<Object>>}
   */
  async function getAllExpenses() {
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

  /**
   * Створює або оновлює запис витрати.
   * @param {Object} expense Дані витрати
   * @returns {Promise<Object>} Збережений запис
   */
  async function saveExpense(expense) {
    const db = await ensureDb();
    const sanitized = sanitizeExpense(expense);
    const tx = db.transaction(STORE_EXPENSES, 'readwrite');
    tx.objectStore(STORE_EXPENSES).put(sanitized);
    await txDone(tx);
    return sanitized;
  }

  /**
   * Видаляє запис витрати за ідентифікатором.
   * @param {string} id Ідентифікатор запису
   * @returns {Promise<void>}
   */
  async function deleteExpense(id) {
    const db = await ensureDb();
    const tx = db.transaction(STORE_EXPENSES, 'readwrite');
    tx.objectStore(STORE_EXPENSES).delete(id);
    await txDone(tx);
  }

  /**
   * Повертає всі категорії, відсортовані за полем order.
   * @returns {Promise<Array<Object>>}
   */
  async function getCategories() {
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
   * Створює або оновлює категорію. Якщо назва існуючої категорії змінилась,
   * оновлює categoryName у відповідних позиціях витрат в одній транзакції.
   * @param {Object} category Дані категорії
   * @returns {Promise<Object>} Збережена категорія
   */
  async function saveCategory(category) {
    const db = await ensureDb();
    const sanitized = sanitizeCategory(category, 999);
    const tx = db.transaction([STORE_CATEGORIES, STORE_EXPENSES], 'readwrite');
    const catStore = tx.objectStore(STORE_CATEGORIES);
    const expStore = tx.objectStore(STORE_EXPENSES);

    const existing = await requestToPromise(catStore.get(sanitized.id));
    if (!Number.isFinite(Number(category.order))) {
      if (existing && Number.isFinite(existing.order)) {
        sanitized.order = existing.order;
      } else {
        const allCats = await requestToPromise(catStore.getAll());
        const maxOrder = allCats.reduce((max, c) => Math.max(max, Number.isFinite(c.order) ? c.order : -1), -1);
        sanitized.order = maxOrder + 1;
      }
    }

    catStore.put(sanitized);

    // Синхронізація назви категорії в історичних витратах при перейменуванні
    if (existing && existing.name !== sanitized.name) {
      const allExpenses = await requestToPromise(expStore.getAll());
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
          expStore.put(Object.assign({}, exp, { items: nextItems, updatedAt: Date.now() }));
        }
      });
    }

    await txDone(tx);
    return sanitized;
  }

  /**
   * Видаляє категорію (не дозволяє видалити останню категорію).
   * Існуючі записи зберігають знімок назви categoryName.
   * @param {string} id Ідентифікатор категорії
   * @returns {Promise<void>}
   */
  async function deleteCategory(id) {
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

  /**
   * Повертає об'єкт налаштувань, об'єднаний зі значеннями за замовчуванням.
   * @returns {Promise<Object>}
   */
  async function getSettings() {
    const db = await ensureDb();
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const rows = await requestToPromise(tx.objectStore(STORE_SETTINGS).getAll());
    await txDone(tx);

    const merged = {
      theme: DEFAULT_SETTINGS.theme,
      walletsEnabled: DEFAULT_SETTINGS.walletsEnabled,
      wallets: DEFAULT_SETTINGS.wallets.slice(),
      defaultWallet: DEFAULT_SETTINGS.defaultWallet
    };

    rows.forEach((row) => {
      if (row && row.key in merged) {
        merged[row.key] = row.value;
      }
    });

    return sanitizeSettings(merged);
  }

  /**
   * Зберігає одне налаштування за ключем.
   * @param {string} key Ключ налаштування
   * @param {*} value Значення
   * @returns {Promise<void>}
   */
  async function saveSetting(key, value) {
    const db = await ensureDb();
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put({ key, value });
    await txDone(tx);
  }

  /**
   * Формує повну резервну копію даних у форматі JSON-об'єкта.
   * @returns {Promise<Object>}
   */
  async function exportBackup() {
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
   * @param {Object} payload Дані резервної копії
   * @param {'merge'|'replace'} mode Режим: об'єднати або замінити
   * @returns {Promise<{expensesCount: number, categoriesCount: number}>}
   */
  async function importBackup(payload, mode) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Некоректний формат файлу резервної копії.');
    }
    if (!Array.isArray(payload.expenses)) {
      throw new Error('У файлі відсутній масив витрат ("expenses").');
    }

    const importMode = mode === 'replace' ? 'replace' : 'merge';
    const cleanExpenses = [];
    payload.expenses.forEach((raw) => {
      cleanExpenses.push(sanitizeExpense(raw));
    });

    const hasCategories = Array.isArray(payload.categories) && payload.categories.length > 0;
    const cleanCategories = hasCategories
      ? payload.categories.map((cat, idx) => sanitizeCategory(cat, idx))
      : [];

    const hasSettings = payload.settings && typeof payload.settings === 'object';
    const cleanSettings = hasSettings ? sanitizeSettings(payload.settings) : null;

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

      const settingsToWrite = cleanSettings || DEFAULT_SETTINGS;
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

  global.ExpenseDB = {
    init,
    getAllExpenses,
    saveExpense,
    deleteExpense,
    getCategories,
    saveCategory,
    deleteCategory,
    getSettings,
    saveSetting,
    exportBackup,
    importBackup,
    generateId
  };
})(window);
