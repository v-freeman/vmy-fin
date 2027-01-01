import {
  evaluateExpression,
  applyKeypadKey,
  convertCurrencyToUahCents,
  computeSplitSummary
} from './calculator.js';
import {
  csvSafeCell,
  buildCsvContent,
  extractTags,
  getSavedTagStats,
  getPopularTags,
  findActiveHashtagToken,
  getTagSuggestions,
  applyTagSuggestion,
  toggleTagInText,
  getDaysInMonth,
  formatSensitiveMoney,
  signedCentsToExpr
} from './utils.js';
import {
  isExpenseRecord,
  matchesHistoryFilter,
  getMatchingExpenseCents,
  getFilteredHistoryExpenses,
  computeMonthComparison,
  computeBudgetMetrics,
  getEffectiveMonthBudget,
  computeFullBudgetOverview,
  computeWalletBalances,
  computeAdjustedInitialBalances,
  computeDebtOverview,
  computeCashflowMetrics,
  computeDailySpendingSeries,
  computeSixMonthTrend,
  computeTagAnalytics,
  computeGroupedCategoryBreakdown
} from './state.js';
import { hashPin } from './security.js';
import ExpenseDB from './db.js';
import {
  ILLUSTRATION_OPTIONS,
  resolveCategoryIllustrationKey,
  getCategoryIllustrationSvg,
  getIllustrationSvgByKey,
  WALLET_ICON_OPTIONS,
  resolveWalletIconKey,
  getWalletIconSvgByKey,
  SUBCATEGORY_ICON_OPTIONS,
  getSubcategoryIconSvgByKey,
  getSubcategoryIconSvg
} from './illustrations.js';

const TEST_DB_NAME = 'vmy_fin_test_db';

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}: очікувалося ${JSON.stringify(expected)}, отримано ${JSON.stringify(actual)}`);
  }
}

function assertDeepEqual(actual, expected, message) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message}: очікувалося ${b}, отримано ${a}`);
  }
}

function assertTrue(condition, message) {
  if (!condition) {
    throw new Error(message || 'Умова не виконана');
  }
}

async function assertRejects(asyncFn, message) {
  let threw = false;
  try {
    await asyncFn();
  } catch (_err) {
    threw = true;
  }
  if (!threw) {
    throw new Error(`${message}: очікувалася помилка, але операція завершилась успішно`);
  }
}

function deleteTestDb() {
  ExpenseDB.close();
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(TEST_DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

const tests = [
  // === 1. Calculator ===
  ['calculator: точність 0.1+0.2 в копійках', () => {
    const res = evaluateExpression('0.1+0.2');
    assertEqual(res.isValid, true, 'isValid');
    assertEqual(res.totalCents, 30, 'totalCents');
    assertEqual(res.hasOperator, true, 'hasOperator');
  }],
  ['calculator: ланцюжок +/− та кома замість крапки', () => {
    const res = evaluateExpression('120,50 + 30 - 10.5');
    assertEqual(res.totalCents, 14000, 'totalCents');
    assertEqual(res.isValid, true, 'isValid');
  }],
  ['calculator: ігнорування хвостового оператора', () => {
    const res = evaluateExpression('45+55+');
    assertEqual(res.totalCents, 10000, 'totalCents');
    assertEqual(res.hasOperator, true, 'hasOperator');
  }],
  ['calculator: обмеження клавіатури (2 знаки після крапки та 9 цілих)', () => {
    assertEqual(applyKeypadKey('12.34', '5'), '12.34', 'не більше 2 знаків після крапки');
    assertEqual(applyKeypadKey('123456789', '0'), '123456789', 'не більше 9 цілих цифр');
    assertEqual(applyKeypadKey('10+', '.'), '10+0.', 'авто-нуль перед крапкою після оператора');
    assertEqual(applyKeypadKey('10+20', '='), '30', 'обчислення =');
    assertEqual(applyKeypadKey('12.', '+'), '12+', 'прибирає висячу крапку перед +');
  }],
  ['calculator: розрахунок залишку спліт-чека', () => {
    const summary = computeSplitSummary('500', [{ expr: '120+80' }, { expr: '150' }]);
    assertEqual(summary.totalCents, 50000, 'totalCents');
    assertEqual(summary.partsSumCents, 35000, 'partsSumCents');
    assertEqual(summary.remainderCents, 15000, 'remainderCents');
  }],

  // === 2. Utils: CSV Injection & Tags ===
  ['utils: захист CSV від формульної ін’єкції та екранування лапок', () => {
    assertEqual(csvSafeCell('=1+1'), '"\'=1+1"', 'початок з =');
    assertEqual(csvSafeCell('+10%'), '"\'+10%"', 'початок з +');
    assertEqual(csvSafeCell('-25 грн'), '"\'-25 грн"', 'початок з -');
    assertEqual(csvSafeCell('@SUM(A1)'), '"\'@SUM(A1)"', 'початок з @');
    assertEqual(csvSafeCell('\t=cmd'), '"\'\t=cmd"', 'початок з tab+=');
    assertEqual(csvSafeCell('Магазин "Сільпо"'), '"Магазин ""Сільпо"""', 'подвійні лапки');
    assertEqual(csvSafeCell('-10.50', true), '"-10.50"', 'числова клітинка не змінюється');
  }],
  ['utils: buildCsvContent додає BOM та екранує коментарі', () => {
    const csv = buildCsvContent([
      {
        id: 'exp_1',
        date: '2026-12-26',
        isSplit: false,
        wallet: 'Картка',
        comment: '=HYPERLINK("bad")',
        items: [{ categoryName: 'Інше', subcategory: '', amountCents: 15050 }]
      }
    ]);
    assertTrue(csv.startsWith('\uFEFF'), 'починається з UTF-8 BOM');
    assertTrue(csv.includes('"\'=HYPERLINK(""bad"")"'), 'формула нейтралізована');
    assertTrue(csv.includes('"150.50"'), 'сума у форматі 150.50');
  }],
  ['utils: extractTags та getPopularTags (case-insensitive)', () => {
    assertDeepEqual(extractTags('Кава #сільпо та #АТБ!'), ['#сільпо', '#АТБ'], 'витяг тегів');
    const expenses = [
      { comment: '#Сільпо продукти #кава' },
      { comment: '#сільпо хліб' },
      { comment: '#атб вода' },
      { comment: '#кава латте #кава' }
    ];
    assertDeepEqual(getPopularTags(expenses, 3), ['#Сільпо', '#кава', '#атб'], 'сортування популярності');
  }],
  ['utils: toggleTagInText додає, видаляє та дотримується ліміту', () => {
    assertDeepEqual(
      toggleTagInText('Обід', '#кава', 120),
      { text: 'Обід #кава', changed: true, limitReached: false },
      'додавання'
    );
    assertDeepEqual(
      toggleTagInText('Обід #Кава смачно', '#кава', 120),
      { text: 'Обід смачно', changed: true, limitReached: false },
      'видалення'
    );
    assertDeepEqual(
      toggleTagInText('a'.repeat(118), '#кава', 120),
      { text: 'a'.repeat(118), changed: false, limitReached: true },
      'ліміт довжини'
    );
  }],
  ['utils: getSavedTagStats рахує частоту, дедуплікує та додає extraTexts', () => {
    const expenses = [
      { comment: '#Кава ранок #кава' },
      { comment: '#сільпо #кава' },
      { comment: '#атб вода' },
      { comment: '#сільпо хліб' }
    ];
    assertDeepEqual(
      getSavedTagStats(expenses, ['#АТБ дубль', '#аптека ліки']),
      [
        { tag: '#Кава', count: 2 },
        { tag: '#сільпо', count: 2 },
        { tag: '#атб', count: 1 },
        { tag: '#аптека', count: 0 }
      ],
      'статистика тегів з шаблонами'
    );
  }],
  ['utils: findActiveHashtagToken знаходить токен під курсором та ігнорує невалідні позиції', () => {
    assertDeepEqual(
      findActiveHashtagToken('#', 1),
      { start: 0, end: 1, query: '#', prefix: '', fullToken: '#' },
      'голий #'
    );
    assertDeepEqual(
      findActiveHashtagToken('Кава #сі', 8),
      { start: 5, end: 8, query: '#сі', prefix: 'сі', fullToken: '#сі' },
      'префікс усередині фрази'
    );
    assertDeepEqual(
      findActiveHashtagToken('#сільпо', 5),
      { start: 0, end: 7, query: '#сіль', prefix: 'сіль', fullToken: '#сільпо' },
      'курсор всередині існуючого тегу'
    );
    assertEqual(findActiveHashtagToken('#сільпо ', 8), null, 'після пробілу');
    assertEqual(findActiveHashtagToken('test#tag', 8), null, '# без пробілу попереду');
  }],
  ['utils: getTagSuggestions фільтрує, ранжує та виключає вже використані/точні теги', () => {
    const expenses = [
      { comment: '#сільпо #сільпо_доставка' },
      { comment: '#кава_сільпо' },
      { comment: '#кава' },
      { comment: '#Сільпо' },
      { comment: '#metro' }
    ];
    const allOnHash = getTagSuggestions(expenses, '#', 1, { limit: 3 });
    assertDeepEqual(
      allOnHash.items.map((i) => i.tag),
      ['#сільпо', '#сільпо_доставка', '#кава_сільпо'],
      'показ популярних тегів на # з limit'
    );
    const ranked = getTagSuggestions(expenses, '#сіль', 5);
    assertDeepEqual(
      ranked.items.map((i) => i.tag),
      ['#сільпо', '#сільпо_доставка', '#кава_сільпо'],
      'startsWith має вищий пріоритет за includes'
    );
    const latinCase = getTagSuggestions(expenses, '#ME', 3);
    assertDeepEqual(
      latinCase.items.map((i) => i.tag),
      ['#metro'],
      'case-insensitive пошук латиницею'
    );
    const exclUsed = getTagSuggestions(expenses, '#сільпо #', 9);
    assertTrue(
      !exclUsed.items.some((i) => i.tag.toLowerCase() === '#сільпо'),
      'вже доданий тег не пропонується повторно'
    );
    const exclExact = getTagSuggestions(expenses, '#кава', 5);
    assertDeepEqual(
      exclExact.items.map((i) => i.tag),
      ['#кава_сільпо'],
      'точний збіг виключається, лишається довший'
    );
  }],
  ['utils: applyTagSuggestion підставляє тег, уникає подвійних пробілів і дотримується ліміту', () => {
    const tok1 = findActiveHashtagToken('Чек #сі', 7);
    assertDeepEqual(
      applyTagSuggestion('Чек #сі', tok1, '#сільпо', { maxLength: 120, appendSpace: true }),
      { text: 'Чек #сільпо ', cursorPos: 12, changed: true, limitReached: false },
      'заміна з пробілом'
    );
    const tokMid = findActiveHashtagToken('#сі смачно', 3);
    assertDeepEqual(
      applyTagSuggestion('#сі смачно', tokMid, '#сільпо', { maxLength: 120, appendSpace: true }),
      { text: '#сільпо смачно', cursorPos: 8, changed: true, limitReached: false },
      'заміна в середині без дублювання пробілу'
    );
    const tokNoSpace = findActiveHashtagToken('#сі', 3);
    assertDeepEqual(
      applyTagSuggestion('#сі', tokNoSpace, '#сільпо', { maxLength: 0, appendSpace: false }),
      { text: '#сільпо', cursorPos: 7, changed: true, limitReached: false },
      'appendSpace: false'
    );
    const exactBase = 'a'.repeat(112) + ' #сі';
    const tokExact = findActiveHashtagToken(exactBase, exactBase.length);
    assertDeepEqual(
      applyTagSuggestion(exactBase, tokExact, '#сільпо', { maxLength: 120, appendSpace: true }),
      { text: 'a'.repeat(112) + ' #сільпо', cursorPos: 120, changed: true, limitReached: false },
      'вміщується рівно в maxLength без хвостового пробілу'
    );
    const overBase = 'a'.repeat(113) + ' #сі';
    const tokOver = findActiveHashtagToken(overBase, overBase.length);
    assertDeepEqual(
      applyTagSuggestion(overBase, tokOver, '#сільпо', { maxLength: 120, appendSpace: true }),
      { text: overBase, cursorPos: overBase.length, changed: false, limitReached: true },
      'перевищення maxLength'
    );
  }],
  ['utils: getDaysInMonth враховує високосний рік', () => {
    assertEqual(getDaysInMonth('2024-02'), 29, 'високосний лютий');
    assertEqual(getDaysInMonth('2026-02'), 28, 'звичайний лютий');
    assertEqual(getDaysInMonth('2026-12'), 31, 'грудень');
  }],

  // === 3. State Selectors & Analytics ===
  ['state: чесне порівняння поточного місяця (1..todayDay) проти минулого', () => {
    const expenses = [
      { date: '2026-12-05', amountCents: 10000 },
      { date: '2026-12-10', amountCents: 20000 },
      { date: '2026-11-05', amountCents: 15000 },
      { date: '2026-11-25', amountCents: 50000 } // не входить у вікно 1..10
    ];
    const comp = computeMonthComparison(expenses, '2026-12', '2026-12-10');
    assertEqual(comp.isCurrentMonth, true, 'isCurrentMonth');
    assertEqual(comp.compareCurrentCents, 30000, 'поточне вікно 1..10');
    assertEqual(comp.compareBaseCents, 15000, 'минуле вікно 1..10');
    assertEqual(comp.dailyAvgCents, 3000, 'середньоденна витрата');

    const past = computeMonthComparison(expenses, '2026-11', '2026-12-10');
    assertEqual(past.isCurrentMonth, false, 'минулий місяць');
    assertEqual(past.monthTotalCents, 65000, 'повний листопад');
    assertEqual(past.elapsedDays, 30, 'днів у листопаді');
  }],
  ['state: computeBudgetMetrics (залишок, перевищення, ліміт на день)', () => {
    assertEqual(computeBudgetMetrics(10000, 0, '2026-12', '2026-12-26'), null, 'без ліміту');
    const ok = computeBudgetMetrics(100000, 400000, '2026-12', '2026-12-26');
    assertEqual(ok.remainingCents, 300000, 'залишок');
    assertEqual(ok.isOver, false, 'не перевищено');
    assertEqual(ok.daysLeft, 6, '26..31 включно = 6 днів');
    assertEqual(ok.safeDailyCents, 50000, 'доступно на день');

    const over = computeBudgetMetrics(500000, 400000, '2026-12', '2026-12-26');
    assertEqual(over.isOver, true, 'перевищено');
    assertEqual(over.remainingCents, -100000, 'негативний залишок');
  }],
  ['state: фільтрація історії та підрахунок позицій спліт-чека', () => {
    const splitExp = {
      date: '2026-12-20',
      wallet: 'Моно',
      comment: 'Великий чек #сільпо',
      amountCents: 30000,
      isSplit: true,
      items: [
        { categoryName: 'Продукти', subcategory: 'Супермаркет', amountCents: 18000 },
        { categoryName: 'Побут', subcategory: 'Для дому', amountCents: 12000 }
      ]
    };
    const catFilter = { type: 'category', categoryName: 'Продукти' };
    const subFilter = { type: 'subcategory', categoryName: 'Побут', subcategory: 'Для дому' };
    const walletFilter = { type: 'wallet', wallet: 'Моно' };

    assertEqual(matchesHistoryFilter(splitExp, catFilter), true, 'matches category');
    assertEqual(getMatchingExpenseCents(splitExp, catFilter), 18000, 'тільки позиція Продукти');
    assertEqual(getMatchingExpenseCents(splitExp, subFilter), 12000, 'тільки позиція Для дому');
    assertEqual(getMatchingExpenseCents(splitExp, walletFilter), 30000, 'повний чек для рахунку');

    const filtered = getFilteredHistoryExpenses([splitExp], {
      historyMonth: '2026-12',
      historyAllMonths: false,
      historyFilter: catFilter,
      historyQuery: '#сільпо'
    });
    assertEqual(filtered.length, 1, 'комбінований фільтр');
  }],

  // === 4. IndexedDB Integration ===
  ['db: синхронізація перейменування категорії', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);
    const cats = await ExpenseDB.getCategories();
    const food = cats.find((c) => c.id === 'cat_food');
    await ExpenseDB.saveExpense({
      id: 'e1',
      date: '2026-12-20',
      wallet: 'Картка',
      comment: 'test',
      items: [{ categoryId: food.id, categoryName: food.name, subcategory: 'Супермаркет', amountCents: 5000 }]
    });
    await ExpenseDB.saveCategory({ ...food, name: 'Їжа' });
    const exps = await ExpenseDB.getAllExpenses();
    assertEqual(exps[0].items[0].categoryName, 'Їжа', 'categoryName синхронізовано');
  }],
  ['db: захист від дубліката назви категорії', async () => {
    await assertRejects(async () => {
      await ExpenseDB.saveCategory({ id: 'cat_dup', name: 'побут', subcategories: [] });
    }, 'дублікат категорії');
  }],
  ['db: перейменування підкатегорії + синхронізація + захист від дубліката', async () => {
    await ExpenseDB.renameSubcategory('cat_food', 0, 'Маркет');
    const exps = await ExpenseDB.getAllExpenses();
    assertEqual(exps[0].items[0].subcategory, 'Маркет', 'subcategory синхронізовано');

    await assertRejects(async () => {
      await ExpenseDB.renameSubcategory('cat_food', 0, 'овочі та фрукти');
    }, 'дублікат підкатегорії');
  }],
  ['db: перейменування рахунку + defaultWallet + синхронізація + захист від дубліката', async () => {
    await ExpenseDB.renameWallet(0, 'Монобанк');
    const settings = await ExpenseDB.getSettings();
    assertEqual(settings.wallets[0], 'Монобанк', 'wallets[0] оновлено');
    assertEqual(settings.defaultWallet, 'Монобанк', 'defaultWallet оновлено');
    const exps = await ExpenseDB.getAllExpenses();
    assertEqual(exps[0].wallet, 'Монобанк', 'wallet у витраті синхронізовано');

    await assertRejects(async () => {
      await ExpenseDB.renameWallet(0, 'готівка');
    }, 'дублікат рахунку');
  }],
  ['db: зміна порядку категорій reorderCategories', async () => {
    const before = await ExpenseDB.getCategories();
    const reversedIds = [before[1].id, before[0].id, ...before.slice(2).map((c) => c.id)];
    const after = await ExpenseDB.reorderCategories(reversedIds);
    assertEqual(after[0].id, before[1].id, 'перша категорія помінялася');
    assertEqual(after[1].id, before[0].id, 'друга категорія помінялася');
  }],
  ['db: збереження бюджету, lastBackupAt та export/import backup', async () => {
    await ExpenseDB.saveSetting('monthlyBudgetCents', 1500000);
    await ExpenseDB.saveSetting('lastBackupAt', 1766700000000);
    const backup = await ExpenseDB.exportBackup();
    assertEqual(backup.settings.monthlyBudgetCents, 1500000, 'бюджет у бекапі');
    assertEqual(backup.settings.lastBackupAt, 1766700000000, 'lastBackupAt у бекапі');

    // merge зберігає існуючі та додає нові
    await ExpenseDB.importBackup({
      expenses: [{
        id: 'e2',
        date: '2026-12-21',
        wallet: 'Готівка',
        comment: 'merged',
        items: [{ categoryId: 'cat_other', categoryName: 'Інше', subcategory: '', amountCents: 2500 }]
      }]
    }, 'merge');
    const merged = await ExpenseDB.getAllExpenses();
    assertEqual(merged.length, 2, 'після merge 2 записи');

    // replace замінює все (сумісність зі старим бекапом без budget/lastBackupAt)
    await ExpenseDB.importBackup({
      expenses: [{
        id: 'e3',
        date: '2026-12-22',
        wallet: 'Картка',
        comment: 'replaced',
        items: [{ categoryId: 'cat_other', categoryName: 'Інше', subcategory: '', amountCents: 9900 }]
      }],
      settings: { theme: 'dark', walletsEnabled: true, wallets: ['Картка'], defaultWallet: 'Картка' }
    }, 'replace');
    const replaced = await ExpenseDB.getAllExpenses();
    const afterSettings = await ExpenseDB.getSettings();
    assertEqual(replaced.length, 1, 'після replace 1 запис');
    assertEqual(replaced[0].id, 'e3', 'запис e3');
    assertEqual(afterSettings.theme, 'dark', 'тема збережена');
    assertEqual(afterSettings.lastBackupAt, 1766700000000, 'старий lastBackupAt не затерто');
  }],

  // === 5. Category Illustrations ===
  ['illustrations: усі 12 ілюстрацій рендеряться без дублювання SVG id', () => {
    assertEqual(ILLUSTRATION_OPTIONS.length, 12, 'кількість опцій ілюстрацій');
    ILLUSTRATION_OPTIONS.forEach((opt) => {
      const svg = getIllustrationSvgByKey(opt.key);
      assertTrue(svg.includes('<svg') && svg.includes('</svg>'), `валідний SVG для ${opt.key}`);
      assertTrue(!/\bid="/.test(svg), `без id-атрибутів у ${opt.key}`);
    });
  }],
  ['illustrations: resolveCategoryIllustrationKey (явний icon, id, ключові слова, fallback)', () => {
    assertEqual(resolveCategoryIllustrationKey({ id: 'cat_food', name: 'Інше' }), 'food', 'за системним id');
    assertEqual(resolveCategoryIllustrationKey({ id: 'cat_food', name: 'Продукти', icon: 'finance' }), 'finance', 'явний icon має пріоритет');
    assertEqual(resolveCategoryIllustrationKey({ id: 'custom_1', name: 'Мої фінанси' }), 'finance', 'ключове слово фінанс');
    assertEqual(resolveCategoryIllustrationKey({ id: 'custom_2', name: 'Книги та освіта' }), 'docs', 'ключове слово книг/освіт');
    assertEqual(resolveCategoryIllustrationKey({ id: 'custom_3', name: 'Щось незвичне' }), 'other', 'fallback other');
    assertTrue(getCategoryIllustrationSvg({ name: 'Транспорт' }).includes('<svg'), 'getCategoryIllustrationSvg повертає SVG');
  }],
  ['db: збереження та збереження поля icon при перейменуванні категорії', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);
    const created = await ExpenseDB.saveCategory({
      id: 'cat_custom_icon',
      name: 'Фріланс',
      subcategories: [],
      icon: 'work'
    });
    assertEqual(created.icon, 'work', 'icon збережено при створенні');

    await ExpenseDB.saveCategory({
      id: 'cat_custom_icon',
      name: 'Бізнес',
      subcategories: []
    });
    const allCats = await ExpenseDB.getCategories();
    const updated = allCats.find((c) => c.id === 'cat_custom_icon');
    assertEqual(updated.name, 'Бізнес', 'назва оновлена');
    assertEqual(updated.icon, 'work', 'icon збережено при перейменуванні без поля icon');
  }],

  // === 6. Multiplication, FX Conversion & Privacy ===
  ['calculator: пріоритет множення × та клавіатура *', () => {
    const res = evaluateExpression('100 + 3 * 45.50');
    assertEqual(res.isValid, true, 'isValid');
    assertEqual(res.totalCents, 23650, '100 + 136.50 = 236.50');
    assertEqual(res.hasOperator, true, 'hasOperator');

    const res2 = evaluateExpression('2,5 × 40 - 10');
    assertEqual(res2.totalCents, 9000, '2.5 * 40 - 10 = 90');

    assertEqual(applyKeypadKey('0', '*'), '0', 'не дозволяє * на початку');
    assertEqual(applyKeypadKey('12+', '*'), '12*', 'заміна оператора на *');
    assertEqual(applyKeypadKey('3*45.5', '='), '136.5', 'обчислення =');
    assertEqual(applyKeypadKey('10*', '.'), '10*0.', 'авто-нуль після *');
  }],
  ['calculator: конвертація валют convertCurrencyToUahCents', () => {
    assertEqual(convertCurrencyToUahCents(2000, 'USD', { USD: 4150, EUR: 4500 }), 83000, '$20 -> 830 ₴');
    assertEqual(convertCurrencyToUahCents(1000, 'EUR', { USD: 4150, EUR: 4500 }), 45000, '€10 -> 450 ₴');
    assertEqual(convertCurrencyToUahCents(1234, 'UAH', { USD: 4150 }), 1234, 'UAH без змін');
  }],
  ['utils: formatSensitiveMoney маскує суми', () => {
    assertEqual(formatSensitiveMoney(125000, true), '•••• ₴', 'замасковано з символом');
    assertEqual(formatSensitiveMoney(125000, true, false), '••••', 'замасковано без символу');
    assertTrue(formatSensitiveMoney(125000, false).includes('1') && formatSensitiveMoney(125000, false).includes('250'), 'відкрито');
  }],

  // === 7. Income/Transfer, Balances & Full Budgeting ===
  ['state: доходи та перекази не спотворюють витрати у звіті', () => {
    const ops = [
      { type: 'expense', date: '2026-12-10', amountCents: 20000, wallet: 'Картка' },
      { type: 'income', date: '2026-12-10', amountCents: 500000, wallet: 'Картка' },
      { type: 'transfer', date: '2026-12-11', amountCents: 100000, wallet: 'Картка', toWallet: 'Готівка' }
    ];
    assertEqual(isExpenseRecord(ops[0]), true, 'expense');
    assertEqual(isExpenseRecord(ops[1]), false, 'income');
    assertEqual(isExpenseRecord(ops[2]), false, 'transfer');

    const comp = computeMonthComparison(ops, '2026-12', '2026-12-15');
    assertEqual(comp.monthTotalCents, 20000, 'тільки витрати');
    assertEqual(comp.receiptCount, 1, 'тільки 1 витратний чек');

    const cf = computeCashflowMetrics(ops, '2026-12');
    assertEqual(cf.incomeCents, 500000, 'доходи');
    assertEqual(cf.expenseCents, 20000, 'витрати');
    assertEqual(cf.netCents, 480000, 'чистий залишок');
    assertEqual(cf.transferCount, 1, 'кількість переказів');
  }],
  ['state: computeWalletBalances враховує початковий баланс, дохід, витрату і переказ', () => {
    const settings = {
      wallets: ['Картка', 'Готівка'],
      walletInitialBalances: { 'Картка': 100000, 'Готівка': 20000 }
    };
    const ops = [
      { type: 'income', amountCents: 50000, wallet: 'Картка' },
      { type: 'expense', amountCents: 15000, wallet: 'Картка' },
      { type: 'transfer', amountCents: 30000, wallet: 'Картка', toWallet: 'Готівка' }
    ];
    const { balances, totalBalanceCents } = computeWalletBalances(ops, settings);
    assertEqual(balances['Картка'], 105000, 'Картка: 1000+500-150-300=1050');
    assertEqual(balances['Готівка'], 50000, 'Готівка: 200+300=500');
    assertEqual(totalBalanceCents, 155000, 'загальний баланс');
  }],
  ['state: getEffectiveMonthBudget та computeFullBudgetOverview', () => {
    const cfg = {
      baseTotalCents: 1000000,
      baseCategories: { cat_food: 500000, cat_fun: 200000 },
      monthlyOverrides: {
        '2026-12': { totalCents: 1200000, categories: { cat_fun: 300000 } }
      }
    };
    const effBase = getEffectiveMonthBudget(cfg, '2026-11');
    assertEqual(effBase.effectiveTotalCents, 1000000, 'базовий тотал');
    assertEqual(effBase.unallocatedCents, 300000, 'базовий резерв 10к - 7к');

    const effOv = getEffectiveMonthBudget(cfg, '2026-12');
    assertEqual(effOv.hasOverride, true, 'є перевизначення');
    assertEqual(effOv.effectiveTotalCents, 1200000, 'перевизначений тотал');
    assertEqual(effOv.categoryLimits.cat_fun, 300000, 'перевизначений ліміт Розваг');

    const cats = [{ id: 'cat_food', name: 'Продукти' }, { id: 'cat_fun', name: 'Розваги' }];
    const exps = [
      { type: 'expense', date: '2026-12-10', amountCents: 450000, recurringId: 'rec_1', items: [{ categoryId: 'cat_food', categoryName: 'Продукти', amountCents: 450000 }] },
      { type: 'expense', date: '2026-12-12', amountCents: 350000, items: [{ categoryId: 'cat_fun', categoryName: 'Розваги', amountCents: 350000 }] }
    ];
    const recs = [
      { id: 'rec_1', title: 'Інтернет', amountCents: 30000, dayOfMonth: 5, active: true },
      { id: 'rec_2', title: 'Мобільний', amountCents: 20000, dayOfMonth: 15, active: true }
    ];
    const ov = computeFullBudgetOverview(exps, cats, cfg, recs, '2026-12', '2026-12-20');
    assertEqual(ov.categoryRows[0].status, 'warn', 'Продукти 90% -> warn');
    assertEqual(ov.categoryRows[1].status, 'over', 'Розваги >100% -> over');
    assertEqual(ov.recurringRows[0].isPaid, true, 'rec_1 оплачено');
    assertEqual(ov.recurringRows[1].isPaid, false, 'rec_2 очікує');
    assertEqual(ov.unpaidRecurringCents, 20000, 'сума неоплачених регулярних');
  }],
  ['state: графік по днях, 6-місячний тренд та аналітика за #тегами', () => {
    const exps = [
      { type: 'expense', date: '2026-12-05', amountCents: 10000, comment: '#сільпо їжа', items: [{ categoryName: 'Продукти', amountCents: 10000 }] },
      { type: 'expense', date: '2026-12-05', amountCents: 5000, comment: '#Сільпо вода', items: [{ categoryName: 'Продукти', amountCents: 5000 }] },
      { type: 'expense', date: '2026-11-12', amountCents: 20000, comment: '#відпустка', items: [{ categoryName: 'Розваги', amountCents: 20000 }] }
    ];
    const daily = computeDailySpendingSeries(exps, '2026-12');
    assertEqual(daily.days.length, 31, '31 день у грудні');
    assertEqual(daily.peakDay, 5, 'пік 5 числа');
    assertEqual(daily.maxCents, 15000, 'сума пікового дня');

    const trend = computeSixMonthTrend(exps, '2026-12', 'Продукти');
    assertEqual(trend.months.length, 6, '6 місяців');
    assertEqual(trend.months[5].cents, 15000, 'грудень Продукти');
    assertEqual(trend.months[4].cents, 0, 'листопад без Продуктів');

    const tags = computeTagAnalytics(exps, '2026-12');
    assertEqual(tags.length, 1, '1 тег у грудні');
    assertEqual(tags[0].totalCents, 15000, 'сума #сільпо');
    assertEqual(tags[0].count, 2, '2 чеки');
  }],
  ['security: детермінований SHA-256 hashPin та відмова для некоректного PIN', async () => {
    const h1 = await hashPin('1234');
    const h2 = await hashPin('1234');
    const h3 = await hashPin('4321');
    assertEqual(h1, h2, 'однаковий хеш');
    assertTrue(h1 !== h3, 'різні PIN -> різні хеші');
    assertTrue(h1.length >= 16, 'достатня довжина хешу');
    await assertRejects(() => hashPin('12'), 'закороткий PIN');
  }],
  ['db: income/transfer, sync при перейменуванні рахунку та гігієна securityConfig у бекапі', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);

    await ExpenseDB.saveSetting('walletInitialBalances', { 'Картка': 50000 });
    await ExpenseDB.saveSetting('quickTemplates', [
      { id: 'tpl_1', title: 'Кава', amountCents: 6000, categoryId: 'cat_food', categoryName: 'Продукти', wallet: 'Картка' }
    ]);
    await ExpenseDB.saveSetting('recurringItems', [
      { id: 'rec_1', title: 'Net', amountCents: 30000, dayOfMonth: 1, categoryId: 'cat_subs', categoryName: 'Підписки', wallet: 'Картка', active: true }
    ]);
    await ExpenseDB.saveSetting('securityConfig', { pinHash: 'secret_hash', credentialId: 'cred_123' });

    await ExpenseDB.saveExpense({
      id: 'inc_1',
      type: 'income',
      date: '2026-12-01',
      amountCents: 100000,
      wallet: 'Картка',
      incomeSource: 'Зарплата'
    });
    await ExpenseDB.saveExpense({
      id: 'tr_1',
      type: 'transfer',
      date: '2026-12-02',
      amountCents: 20000,
      wallet: 'Готівка',
      toWallet: 'Картка'
    });

    await ExpenseDB.renameWallet(0, 'Монобанк');
    const settings = await ExpenseDB.getSettings();
    const ops = await ExpenseDB.getAllExpenses();
    const tr = ops.find((e) => e.id === 'tr_1');
    assertEqual(tr.toWallet, 'Монобанк', 'toWallet синхронізовано');
    assertEqual(settings.walletInitialBalances['Монобанк'], 50000, 'поч. баланс синхронізовано');
    assertEqual(settings.quickTemplates[0].wallet, 'Монобанк', 'шаблон синхронізовано');
    assertEqual(settings.recurringItems[0].wallet, 'Монобанк', 'регулярний платіж синхронізовано');

    const backup = await ExpenseDB.exportBackup();
    assertEqual(backup.settings.securityConfig.pinHash, '', 'PIN не потрапляє в експорт');

    await ExpenseDB.importBackup(backup, 'replace');
    const afterImport = await ExpenseDB.getSettings();
    assertEqual(afterImport.securityConfig.pinHash, 'secret_hash', 'локальний PIN збережено при імпорті');

    const budgetCfg = await ExpenseDB.saveBudgetConfig({
      baseTotalCents: 900000,
      baseCategories: { cat_food: 300000 },
      monthlyOverrides: {}
    });
    const afterBudget = await ExpenseDB.getSettings();
    assertEqual(afterBudget.monthlyBudgetCents, 900000, 'legacy monthlyBudgetCents синхронізовано');
    assertEqual(budgetCfg.baseCategories.cat_food, 300000, 'ліміт категорії збережено');
  }],

  // === 8. Quick Balance Card & Adjustment ===
  ['utils: signedCentsToExpr форматує додатні, від’ємні та дробові суми', () => {
    assertEqual(signedCentsToExpr(0), '0', 'нуль');
    assertEqual(signedCentsToExpr(1500000), '15000', 'ціла додатна');
    assertEqual(signedCentsToExpr(-45000), '-450', 'ціла від’ємна');
    assertEqual(signedCentsToExpr(-45050), '-450.5', 'від’ємна з десятковими');
    assertEqual(signedCentsToExpr(1205), '12.05', 'додатна з копійками');
    assertEqual(signedCentsToExpr(-5), '-0.05', 'мала від’ємна');
  }],
  ['state: computeWalletBalances враховує операції без рахунку (walletsEnabled=false)', () => {
    const settings = {
      wallets: ['Картка', 'Готівка'],
      walletInitialBalances: { 'Картка': 100000 }
    };
    const ops = [
      { type: 'income', amountCents: 50000, wallet: '' },
      { type: 'expense', amountCents: 20000, wallet: '' },
      { type: 'expense', amountCents: 10000, wallet: 'Картка' }
    ];
    const res = computeWalletBalances(ops, settings);
    assertEqual(Object.prototype.hasOwnProperty.call(res.balances, ''), false, 'немає порожнього ключа в balances');
    assertEqual(res.balances['Картка'], 90000, 'Картка: 1000-100=900');
    assertEqual(res.balances['Готівка'], 0, 'Готівка: 0');
    assertEqual(res.unassignedBalanceCents, 30000, 'нерозподілені: 500-200=300');
    assertEqual(res.totalBalanceCents, 120000, 'загальний баланс: 900+300=1200');
  }],
  ['state: computeAdjustedInitialBalances коригує початкові баланси під фактичний залишок', () => {
    const settings = {
      wallets: ['Картка', 'Готівка'],
      defaultWallet: 'Картка',
      walletInitialBalances: { 'Картка': 100000, 'Готівка': 20000 }
    };
    const ops = [
      { type: 'income', amountCents: 50000, wallet: 'Картка' },
      { type: 'expense', amountCents: 15000, wallet: 'Картка' },
      { type: 'transfer', amountCents: 30000, wallet: 'Картка', toWallet: 'Готівка' }
    ];
    // Поточні баланси: Картка = 105000, Готівка = 50000, всього = 155000

    // Коригування кожного рахунку окремо (включаючи від'ємний баланс)
    const adj1 = computeAdjustedInitialBalances(ops, settings, {
      walletTargets: { 'Картка': 150000, 'Готівка': -10000 }
    });
    const after1 = computeWalletBalances(ops, Object.assign({}, settings, { walletInitialBalances: adj1 }));
    assertEqual(after1.balances['Картка'], 150000, 'Картка стала 1500 ₴');
    assertEqual(after1.balances['Готівка'], -10000, 'Готівка стала -100 ₴');
    assertEqual(after1.totalBalanceCents, 140000, 'разом 1400 ₴');

    // Ідемпотентність: якщо передати поточний баланс, початкові значення не змінюються
    const idem = computeAdjustedInitialBalances(ops, settings, {
      walletTargets: { 'Картка': 105000, 'Готівка': 50000 }
    });
    assertDeepEqual(idem, settings.walletInitialBalances, 'ідемпотентне збереження');

    // Режим totalTargetCents (walletsEnabled=false)
    const adjTotal = computeAdjustedInitialBalances(ops, settings, {
      totalTargetCents: 200000
    });
    const afterTotal = computeWalletBalances(ops, Object.assign({}, settings, { walletInitialBalances: adjTotal }));
    assertEqual(afterTotal.totalBalanceCents, 200000, 'загальний баланс став 2000 ₴');
  }],

  // === 9. Editable Income Sources ===
  ['db: джерела доходу (збереження, перейменування з синхронізацією історії, дублікати, бекап)', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);

    const initial = await ExpenseDB.getSettings();
    assertEqual(initial.incomeSources.length, 5, '5 базових джерел доходу');
    assertEqual(initial.incomeSources[0], 'Зарплата', 'перше джерело — Зарплата');
    assertEqual(initial.defaultIncomeSource, 'Зарплата', 'джерело за замовчуванням — Зарплата');

    await ExpenseDB.saveExpense({
      id: 'inc_sync_1',
      type: 'income',
      date: '2026-12-20',
      amountCents: 250000,
      wallet: 'Картка',
      incomeSource: 'Фріланс'
    });
    await ExpenseDB.saveSetting('defaultIncomeSource', 'Фріланс');

    const res = await ExpenseDB.renameIncomeSource(1, 'Консалтинг');
    assertEqual(res.oldName, 'Фріланс', 'oldName');
    assertEqual(res.newName, 'Консалтинг', 'newName');

    const afterRename = await ExpenseDB.getSettings();
    assertEqual(afterRename.incomeSources[1], 'Консалтинг', 'список оновлено');
    assertEqual(afterRename.defaultIncomeSource, 'Консалтинг', 'defaultIncomeSource оновлено');

    const ops = await ExpenseDB.getAllExpenses();
    const rec = ops.find((e) => e.id === 'inc_sync_1');
    assertEqual(rec.incomeSource, 'Консалтинг', 'incomeSource синхронізовано');
    assertEqual(rec.items[0].categoryName, 'Консалтинг', 'items[0].categoryName синхронізовано');

    await assertRejects(() => ExpenseDB.renameIncomeSource(1, 'зарплата'), 'дублікат джерела (case-insensitive)');
    await assertRejects(() => ExpenseDB.renameIncomeSource(1, '  '), 'порожня назва джерела');

    const customList = ['Зарплата', 'Консалтинг', 'Дивіденди'];
    await ExpenseDB.saveSetting('incomeSources', customList);
    await ExpenseDB.saveSetting('defaultIncomeSource', 'Дивіденди');
    const backup = await ExpenseDB.exportBackup();
    assertDeepEqual(backup.settings.incomeSources, customList, 'incomeSources у бекапі');
    assertEqual(backup.settings.defaultIncomeSource, 'Дивіденди', 'defaultIncomeSource у бекапі');

    await ExpenseDB.importBackup(backup, 'replace');
    const restored = await ExpenseDB.getSettings();
    assertDeepEqual(restored.incomeSources, customList, 'incomeSources відновлено');
    assertEqual(restored.defaultIncomeSource, 'Дивіденди', 'defaultIncomeSource відновлено');
  }],

  // === 10. Wallet Icons & Category Groups ===
  ['illustrations: усі 12 іконок рахунків рендеряться без id та resolveWalletIconKey працює', () => {
    assertEqual(WALLET_ICON_OPTIONS.length, 12, '12 опцій іконок рахунків');
    WALLET_ICON_OPTIONS.forEach((opt) => {
      const svg = getWalletIconSvgByKey(opt.key);
      assertTrue(svg.includes('<svg') && svg.includes('</svg>'), `валідний SVG для ${opt.key}`);
      assertTrue(!/\bid="/.test(svg), `без id у ${opt.key}`);
    });
    assertEqual(resolveWalletIconKey('Готівка'), 'cash', 'ключове слово готівка');
    assertEqual(resolveWalletIconKey('Монобанк'), 'bank', 'ключове слово моно');
    assertEqual(resolveWalletIconKey('Банка на відпустку'), 'piggy', 'ключове слово банка');
    assertEqual(resolveWalletIconKey('USD картка'), 'globe', 'ключове слово USD');
    assertEqual(resolveWalletIconKey('Монобанк', { 'Монобанк': 'star' }), 'star', 'явна іконка має пріоритет');
    assertEqual(resolveWalletIconKey('Незвичний рахунок'), 'card', 'fallback card');
  }],
  ['state: computeGroupedCategoryBreakdown групує без подвійного підрахунку та з «Без групи»', () => {
    const cats = [
      { id: 'cat_food', name: 'Продукти' },
      { id: 'cat_home', name: 'Побут' },
      { id: 'cat_fun', name: 'Розваги' },
      { id: 'cat_other', name: 'Інше' }
    ];
    const groups = [
      { id: 'g1', name: "Обов'язкові", categoryIds: ['cat_food', 'cat_home'], color: '#26a665' },
      { id: 'g2', name: 'Вільні', categoryIds: ['cat_home', 'cat_fun'], color: '#64748b' } // cat_home дублюється -> лишається у g1
    ];
    const exps = [
      { type: 'expense', items: [{ categoryId: 'cat_food', categoryName: 'Продукти', amountCents: 30000 }] },
      { type: 'expense', items: [{ categoryId: 'cat_home', categoryName: 'Побут', amountCents: 20000 }] },
      { type: 'expense', items: [{ categoryId: 'cat_fun', categoryName: 'Розваги', amountCents: 15000 }] },
      { type: 'expense', items: [{ categoryId: 'cat_other', categoryName: 'Інше', amountCents: 5000 }] }
    ];
    const { sortedCats, sortedGroups } = computeGroupedCategoryBreakdown(exps, cats, groups);
    assertEqual(sortedCats.length, 4, '4 окремі категорії');
    assertEqual(sortedGroups.length, 3, '2 групи + Без групи');
    assertEqual(sortedGroups[0].name, "Обов'язкові", 'перша група за сумою');
    assertEqual(sortedGroups[0].totalCents, 50000, 'Продукти + Побут = 50000');
    assertEqual(sortedGroups[1].name, 'Вільні', 'друга група');
    assertEqual(sortedGroups[1].totalCents, 15000, 'тільки Розваги (без дубля Побут)');
    assertEqual(sortedGroups[2].name, 'Без групи', 'Інше потрапило у Без групи');
    assertEqual(sortedGroups[2].totalCents, 5000, 'сума Без групи');
  }],
  ['db: walletIcons синхронізується при перейменуванні рахунку та зберігається у бекапі', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);
    await ExpenseDB.saveSetting('walletIcons', { 'Картка': 'bank', 'Готівка': 'cash' });
    await ExpenseDB.renameWallet(0, 'Моно');
    const settings = await ExpenseDB.getSettings();
    assertEqual(settings.walletIcons['Моно'], 'bank', 'іконку синхронізовано на нову назву');
    assertEqual(settings.walletIcons['Картка'], undefined, 'стару назву видалено');

    const backup = await ExpenseDB.exportBackup();
    assertEqual(backup.settings.walletIcons['Моно'], 'bank', 'walletIcons у бекапі');
    await ExpenseDB.importBackup(backup, 'replace');
    const restored = await ExpenseDB.getSettings();
    assertEqual(restored.walletIcons['Моно'], 'bank', 'walletIcons відновлено');
  }],
  ['db: categoryGroups зберігається, дедуплікує categoryIds і відновлюється з бекапу', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);
    await ExpenseDB.saveSetting('categoryGroups', [
      { id: 'grp_1', name: "Обов'язкові", categoryIds: ['cat_food', 'cat_home'], color: '#26a665' },
      { id: 'grp_2', name: 'Дозвілля', categoryIds: ['cat_home', 'cat_fun'], color: '#52b788' }
    ]);
    const s = await ExpenseDB.getSettings();
    assertEqual(s.categoryGroups.length, 2, '2 групи');
    assertDeepEqual(s.categoryGroups[0].categoryIds, ['cat_food', 'cat_home'], 'група 1');
    assertDeepEqual(s.categoryGroups[1].categoryIds, ['cat_fun'], 'дублікат cat_home видалено з групи 2');

    const backup = await ExpenseDB.exportBackup();
    await ExpenseDB.importBackup(backup, 'replace');
    const restored = await ExpenseDB.getSettings();
    assertEqual(restored.categoryGroups.length, 2, 'categoryGroups відновлено з бекапу');
  }],
  ['illustrations: усі 59 кольорових іконок підкатегорій рендеряться без id', () => {
    assertEqual(SUBCATEGORY_ICON_OPTIONS.length, 59, '59 опцій іконок підкатегорій');
    SUBCATEGORY_ICON_OPTIONS.forEach((opt) => {
      const svg = getSubcategoryIconSvgByKey(opt.key);
      assertTrue(svg.includes('<svg') && svg.includes('</svg>'), `валідний SVG для ${opt.key}`);
      assertTrue(!/\bid="/.test(svg), `без id у ${opt.key}`);
    });
    assertTrue(
      getSubcategoryIconSvg({ subIcons: { 'Вода': 'water' } }, 'Вода').includes('<svg'),
      'getSubcategoryIconSvg повертає SVG для призначеної іконки'
    );
    assertEqual(
      getSubcategoryIconSvg({ subIcons: { 'Вода': 'water' } }, 'Сік'),
      '',
      'непризначена підкатегорія повертає порожній рядок'
    );
  }],
  ['db: subIcons зберігається, синхронізується при перейменуванні та очищується при видаленні підкатегорії', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);
    const catId = 'cat_subicons_test';
    await ExpenseDB.saveCategory({
      id: catId,
      name: 'Напої тест',
      subcategories: ['Вода', 'Сік'],
      subIcons: { 'Вода': 'water', 'Сік': 'juice' }
    });
    await ExpenseDB.renameSubcategory(catId, 0, 'Мінеральна вода');
    let cats = await ExpenseDB.getCategories();
    let updated = cats.find((c) => c.id === catId);
    assertEqual(updated.subIcons['Мінеральна вода'], 'water', 'subIcons перенесено на нову назву');
    assertEqual(updated.subIcons['Вода'], undefined, 'стару назву видалено з subIcons');

    await ExpenseDB.saveCategory({
      id: catId,
      name: 'Напої тест',
      subcategories: ['Мінеральна вода'],
      subIcons: updated.subIcons
    });
    cats = await ExpenseDB.getCategories();
    updated = cats.find((c) => c.id === catId);
    assertEqual(updated.subIcons['Сік'], undefined, 'іконку видаленої підкатегорії очищено');
    assertEqual(updated.subIcons['Мінеральна вода'], 'water', 'іконка решти підкатегорій збережена');

    const backup = await ExpenseDB.exportBackup();
    await ExpenseDB.importBackup(backup, 'replace');
    const restoredCats = await ExpenseDB.getCategories();
    const restored = restoredCats.find((c) => c.id === catId);
    assertEqual(restored.subIcons['Мінеральна вода'], 'water', 'subIcons відновлено з бекапу');
  }],

  // === 11. Debt System ===
  ['state: computeWalletBalances для боргів (lend, repay_in на іншу картку, borrow, repay_out та skipWallet)', () => {
    const settings = {
      wallets: ['Монобанк', 'Приват', 'Готівка'],
      walletInitialBalances: { 'Монобанк': 500000, 'Приват': 100000, 'Готівка': 50000 }
    };
    const ops = [
      { type: 'debt', debtAction: 'lend', debtPerson: 'Тарас', amountCents: 100000, wallet: 'Монобанк', skipWallet: false },
      { type: 'debt', debtAction: 'repay_in', debtPerson: 'Тарас', amountCents: 40000, wallet: 'Приват', skipWallet: false },
      { type: 'debt', debtAction: 'borrow', debtPerson: 'Олена', amountCents: 80000, wallet: 'Готівка', skipWallet: false },
      { type: 'debt', debtAction: 'repay_out', debtPerson: 'Олена', amountCents: 30000, wallet: 'Монобанк', skipWallet: false },
      { type: 'debt', debtAction: 'lend', debtPerson: 'Андрій', amountCents: 50000, wallet: '', skipWallet: true },
      { type: 'debt', debtAction: 'borrow', debtPerson: 'Ігор', amountCents: 70000, wallet: 'Приват', skipWallet: true }
    ];
    const res = computeWalletBalances(ops, settings);
    assertEqual(res.balances['Монобанк'], 370000, 'Монобанк: 5000 - 1000 - 300 = 3700');
    assertEqual(res.balances['Приват'], 140000, 'Приват: 1000 + 400 = 1400 (skipWallet Ігоря ігнорується)');
    assertEqual(res.balances['Готівка'], 130000, 'Готівка: 500 + 800 = 1300');
    assertEqual(res.unassignedBalanceCents, 0, 'skipWallet Андрія не потрапляє у unassigned');
    assertEqual(res.totalBalanceCents, 640000, 'загальний баланс: 3700 + 1400 + 1300 = 6400');
  }],
  ['state: борги не спотворюють витрати, доходи, грошовий потік, бюджет і графіки', () => {
    const cats = [{ id: 'cat_food', name: 'Продукти' }];
    const ops = [
      { type: 'expense', date: '2026-12-10', amountCents: 20000, wallet: 'Картка', items: [{ categoryId: 'cat_food', categoryName: 'Продукти', amountCents: 20000 }] },
      { type: 'income', date: '2026-12-10', amountCents: 500000, wallet: 'Картка' },
      { type: 'debt', debtAction: 'lend', debtPerson: 'Тарас', date: '2026-12-11', amountCents: 100000, wallet: 'Картка' },
      { type: 'debt', debtAction: 'repay_in', debtPerson: 'Тарас', date: '2026-12-12', amountCents: 40000, wallet: 'Готівка' },
      { type: 'debt', debtAction: 'borrow', debtPerson: 'Олена', date: '2026-12-13', amountCents: 75000, wallet: 'Картка' },
      { type: 'debt', debtAction: 'repay_out', debtPerson: 'Олена', date: '2026-12-14', amountCents: 25000, wallet: 'Готівка' }
    ];
    ops.slice(2).forEach((d, idx) => {
      assertEqual(isExpenseRecord(d), false, `борг #${idx + 1} не є витратою`);
    });

    const comp = computeMonthComparison(ops, '2026-12', '2026-12-20');
    assertEqual(comp.monthTotalCents, 20000, 'витрати місяця без боргів');
    assertEqual(comp.receiptCount, 1, 'тільки 1 витратний чек');

    const cf = computeCashflowMetrics(ops, '2026-12');
    assertEqual(cf.incomeCents, 500000, 'доходи без боргів');
    assertEqual(cf.expenseCents, 20000, 'витрати без боргів');
    assertEqual(cf.netCents, 480000, 'чистий потік без боргів');

    const ov = computeFullBudgetOverview(
      ops,
      cats,
      { baseTotalCents: 100000, baseCategories: { cat_food: 50000 }, monthlyOverrides: {} },
      [],
      '2026-12',
      '2026-12-20'
    );
    assertEqual(ov.totalSpentCents, 20000, 'бюджет не включає борги');

    const daily = computeDailySpendingSeries(ops, '2026-12');
    assertEqual(daily.totalCents, 20000, 'денний графік без боргів');

    const { sortedCats } = computeGroupedCategoryBreakdown(ops, cats, []);
    assertEqual(sortedCats.length, 1, 'кільцева діаграма лише з Продукти');
    assertEqual(sortedCats[0].totalCents, 20000, 'сума категорії Продукти без змін');
  }],
  ['state: computeDebtOverview (сальдо по людях, часткові повернення, новий цикл, фільтр debtPerson)', () => {
    const ops = [
      // Тарас: дав 1000, повернув 400, дав ще 200 -> винен мені 800, цикл 1200, повернуто 400 (33.3%)
      { id: 'd1', type: 'debt', debtAction: 'lend', debtPerson: 'Тарас', date: '2026-12-01', amountCents: 100000, wallet: 'Моно', comment: 'на ремонт', createdAt: 1 },
      { id: 'd2', type: 'debt', debtAction: 'repay_in', debtPerson: 'тарас', date: '2026-12-05', amountCents: 40000, wallet: 'Приват', comment: 'частина', createdAt: 2 },
      { id: 'd3', type: 'debt', debtAction: 'lend', debtPerson: 'Тарас', date: '2026-12-08', amountCents: 20000, wallet: 'Готівка', comment: '', createdAt: 3 },
      // Олена: цикл 1 (взяв 500, віддав 500 -> 0), цикл 2 (взяв 1500, віддав 300 -> -1200, цикл 1500, повернуто 300)
      { id: 'd4', type: 'debt', debtAction: 'borrow', debtPerson: 'Олена', date: '2026-11-01', amountCents: 50000, wallet: 'Картка', createdAt: 4 },
      { id: 'd5', type: 'debt', debtAction: 'repay_out', debtPerson: 'Олена', date: '2026-11-10', amountCents: 50000, wallet: 'Картка', createdAt: 5 },
      { id: 'd6', type: 'debt', debtAction: 'borrow', debtPerson: 'Олена', date: '2026-12-02', amountCents: 150000, wallet: 'Картка', createdAt: 6 },
      { id: 'd7', type: 'debt', debtAction: 'repay_out', debtPerson: 'Олена', date: '2026-12-12', amountCents: 30000, wallet: 'Картка', createdAt: 7 },
      // Марія: повністю розрахувались
      { id: 'd8', type: 'debt', debtAction: 'lend', debtPerson: 'Марія', date: '2026-11-05', amountCents: 30000, wallet: 'Картка', createdAt: 8 },
      { id: 'd9', type: 'debt', debtAction: 'repay_in', debtPerson: 'Марія', date: '2026-11-12', amountCents: 30000, wallet: 'Картка', createdAt: 9 }
    ];
    const ov = computeDebtOverview(ops, ['Тарас', 'Олена', 'Марія']);
    assertEqual(ov.totalOwedToMeCents, 80000, 'мені винні 800');
    assertEqual(ov.totalIOweCents, 120000, 'я винен 1200');
    assertEqual(ov.netDebtBalanceCents, -40000, 'сальдо -400');
    assertEqual(ov.owedToMeCount, 1, '1 людина винна мені');
    assertEqual(ov.iOweCount, 1, '1 людині винен я');
    assertEqual(ov.activeCount, 2, '2 активні контакти');
    assertEqual(ov.settledCount, 1, '1 закритий контакт');

    const olena = ov.people.find((p) => p.key === 'олена');
    assertEqual(olena.netCents, -120000, 'Олена сальдо -1200');
    assertEqual(olena.cyclePrincipalCents, 150000, 'Олена новий цикл 1500');
    assertEqual(olena.cycleRepaidCents, 30000, 'Олена повернуто 300 у новому циклі');

    const taras = ov.people.find((p) => p.key === 'тарас');
    assertEqual(taras.txCount, 3, 'case-insensitive об’єднання Тараса');
    assertEqual(taras.netCents, 80000, 'Тарас винен 800');
    assertEqual(taras.cyclePrincipalCents, 120000, 'Тарас цикл 1200');
    assertEqual(taras.cycleRepaidCents, 40000, 'Тарас повернуто 400');

    // Фільтрація історії за debtPerson та пошуком
    const filteredPerson = getFilteredHistoryExpenses(ops, {
      historyAllMonths: true,
      historyFilter: { type: 'debtPerson', person: 'ТАРАС' },
      historyQuery: 'ремонт'
    });
    assertEqual(filteredPerson.length, 1, 'фільтр debtPerson + пошук');
    assertEqual(filteredPerson[0].id, 'd1', 'знайдено d1');
    assertEqual(matchesHistoryFilter({ type: 'debt', debtPerson: 'Тарас', wallet: '', skipWallet: true }, { type: 'wallet', wallet: '' }), false, 'skipWallet не матчить wallet filter');
    assertEqual(getMatchingExpenseCents(ops[0], { type: 'debtPerson', person: 'Тарас' }), 100000, 'сума для debtPerson');
  }],
  ['db: операції боргів, валідація, renameWallet, renameDebtPerson, CSV та бекап (merge/replace)', async () => {
    await deleteTestDb();
    await ExpenseDB.init(TEST_DB_NAME);

    await assertRejects(() => ExpenseDB.saveExpense({
      type: 'debt',
      debtAction: 'lend',
      debtPerson: '   ',
      date: '2026-12-10',
      amountCents: 10000,
      wallet: 'Картка'
    }), 'борг без імені');

    await assertRejects(() => ExpenseDB.saveExpense({
      type: 'debt',
      debtAction: 'lend',
      debtPerson: 'Тарас',
      date: '2026-12-10',
      amountCents: 0,
      wallet: 'Картка'
    }), 'борг з сумою 0');

    await ExpenseDB.saveExpense({
      id: 'debt_db_1',
      type: 'debt',
      debtAction: 'lend',
      debtPerson: 'Тарас',
      date: '2026-12-10',
      amountCents: 100000,
      wallet: 'Картка',
      comment: 'позичка'
    });
    await ExpenseDB.saveExpense({
      id: 'debt_db_2',
      type: 'debt',
      debtAction: 'repay_in',
      debtPerson: 'Тарас',
      date: '2026-12-15',
      amountCents: 40000,
      wallet: 'Готівка',
      skipWallet: true
    });
    await ExpenseDB.saveSetting('debtContacts', ['Тарас', 'Олена']);

    const saved = await ExpenseDB.getAllExpenses();
    const skipRec = saved.find((e) => e.id === 'debt_db_2');
    assertEqual(skipRec.wallet, '', 'skipWallet очищує поле wallet');
    assertEqual(skipRec.skipWallet, true, 'skipWallet збережено');

    await ExpenseDB.renameWallet(0, 'Монобанк');
    const afterWalletRename = await ExpenseDB.getAllExpenses();
    assertEqual(afterWalletRename.find((e) => e.id === 'debt_db_1').wallet, 'Монобанк', 'renameWallet синхронізує борг');

    await assertRejects(() => ExpenseDB.renameDebtPerson('Тарас', 'олена'), 'дублікат контакту боргу');
    await ExpenseDB.renameDebtPerson('Тарас', 'тарас');
    await ExpenseDB.renameDebtPerson('тарас', 'Тарас К.');
    const afterPersonRename = await ExpenseDB.getAllExpenses();
    assertEqual(afterPersonRename.find((e) => e.id === 'debt_db_1').debtPerson, 'Тарас К.', 'debtPerson синхронізовано');
    assertEqual(afterPersonRename.find((e) => e.id === 'debt_db_1').items[0].categoryName, 'Тарас К.', 'items[0].categoryName синхронізовано');

    const csv = buildCsvContent(afterPersonRename);
    assertTrue(csv.includes('Борг: я дав'), 'тип у CSV для lend');
    assertTrue(csv.includes('Борг: мені повернули'), 'тип у CSV для repay_in');
    assertTrue(csv.includes('Старий борг (без рахунку)'), 'рахунок у CSV для skipWallet');

    // merge зі старим бекапом без debtContacts не затирає існуючі контакти
    await ExpenseDB.importBackup({
      expenses: [{
        id: 'debt_db_3',
        type: 'debt',
        debtAction: 'borrow',
        debtPerson: 'Максим',
        date: '2026-12-20',
        amountCents: 25000,
        wallet: 'Монобанк'
      }],
      settings: { theme: 'light', walletsEnabled: true, wallets: ['Монобанк', 'Готівка'], defaultWallet: 'Монобанк' }
    }, 'merge');
    const afterMerge = await ExpenseDB.getSettings();
    assertTrue(afterMerge.debtContacts.includes('Тарас К.'), 'merge зберіг Тарас К.');
    assertTrue(afterMerge.debtContacts.includes('Олена'), 'merge зберіг Олена');
    assertTrue(afterMerge.debtContacts.includes('Максим'), 'merge додав Максим із expenses');

    const backup = await ExpenseDB.exportBackup();
    await ExpenseDB.importBackup(backup, 'replace');
    const afterReplace = await ExpenseDB.getSettings();
    assertDeepEqual(afterReplace.debtContacts, afterMerge.debtContacts, 'replace відновив debtContacts');
    const afterReplaceOps = await ExpenseDB.getAllExpenses();
    assertEqual(afterReplaceOps.filter((e) => e.type === 'debt').length, 3, 'replace відновив 3 записи боргів');
  }]
];

async function runAll() {
  const summaryEl = document.getElementById('testSummary');
  const resultsEl = document.getElementById('testResults');
  let passed = 0;
  let failed = 0;

  for (const [name, fn] of tests) {
    const li = document.createElement('li');
    try {
      await fn();
      passed += 1;
      li.className = 'test-item';
      li.textContent = `✓ ${name}`;
    } catch (err) {
      failed += 1;
      li.className = 'test-item test-item--fail';
      const errDiv = document.createElement('div');
      errDiv.className = 'test-err';
      errDiv.textContent = err && err.message ? err.message : String(err);
      li.textContent = `✕ ${name}`;
      li.appendChild(errDiv);
    }
    resultsEl.appendChild(li);
  }

  await deleteTestDb();

  const status = failed === 0 ? 'passed' : 'failed';
  summaryEl.dataset.status = status;
  summaryEl.dataset.passed = String(passed);
  summaryEl.dataset.failed = String(failed);
  summaryEl.textContent =
    failed === 0
      ? `Усі тести пройдено: ${passed}/${tests.length}`
      : `Пройдено ${passed}/${tests.length}, помилок: ${failed}`;
}

runAll();
