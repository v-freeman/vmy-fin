/**
 * Ізометричні SVG-ілюстрації для карток категорій у сіро-м'ятній гамі.
 * Без спільних id у <defs>, щоб уникнути колізій при рендері багатьох карток.
 */

export const CARD_ARROW_SVG =
  '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
  '<path d="M3 9L9 3"></path><path d="M4.5 3H9v4.5"></path></svg>';

export const CARD_CHECK_SVG =
  '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
  '<path d="M2.5 6.2L5 8.7L9.5 3.5"></path></svg>';

function wrapSvg(inner) {
  return `<svg viewBox="0 0 112 88" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** 12 ізометричних ілюстрацій (сірий 3D + м'ятно-смарагдовий акцент) */
export const ILLUSTRATIONS = {
  /** Продукти: ізометричний кошик/ящик із пакетом, зеленню та чеком */
  food: wrapSvg(`
    <polygon points="18,74 72,54 106,68 54,86" fill="rgba(130,142,136,0.14)"/>
    <polygon points="34,70 72,56 96,67 58,81" fill="rgba(130,142,136,0.16)"/>
    <!-- Коробка/кошик -->
    <polygon points="30,44 62,32 94,45 62,58" fill="#dce2e5"/>
    <polygon points="30,44 62,58 62,76 30,62" fill="#b9c3c8"/>
    <polygon points="62,58 94,45 94,63 62,76" fill="#7a8489"/>
    <!-- Вміст: зелений пакет продуктів -->
    <polygon points="44,24 63,17 75,22 56,29" fill="#6ce3a6"/>
    <polygon points="44,24 56,29 56,51 44,46" fill="#2ebc75"/>
    <polygon points="56,29 75,22 75,44 56,51" fill="#1a8850"/>
    <!-- Смуга/етикетка на пакеті -->
    <polygon points="59,36 72,31 72,36 59,41" fill="#6ce3a6" fill-opacity="0.7"/>
    <!-- Свіже яблуко/плід та листок -->
    <circle cx="80" cy="36" r="10" fill="#2ebc75"/>
    <ellipse cx="77" cy="33" rx="3.2" ry="2.2" transform="rotate(-25 77 33)" fill="#6ce3a6" fill-opacity="0.75"/>
    <path d="M80 26C81 21 86 19 89 20C88 24 84 27 80 26Z" fill="#1a8850"/>
    <!-- Чек / цінник -->
    <polygon points="36,34 49,29 52,47 39,52" fill="#eef2f3"/>
    <line x1="41" y1="36" x2="47" y2="34" stroke="#7a8489" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="42" y1="41" x2="48" y2="39" stroke="#2ebc75" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="42.5" y1="46" x2="47.5" y2="44" stroke="#9aa5aa" stroke-width="1.4" stroke-linecap="round"/>
    <!-- Передня грань ящика (бордюр) -->
    <polygon points="30,44 62,58 62,64 30,50" fill="#eef2f3"/>
    <polygon points="62,58 94,45 94,51 62,64" fill="#95a0a6"/>
    <!-- Проріз-ручка -->
    <polygon points="41,60 51,64.2 51,67.2 41,63" fill="#464e52"/>
  `),

  /** Побут: архітектурний блок / дім у сірому 3D з м'ятним дахом і вікнами */
  home: wrapSvg(`
    <polygon points="10,74 70,50 108,65 50,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Прибудова зліва (як на референсі) -->
    <polygon points="24,47 42,40 58,47 40,54" fill="#6ce3a6"/>
    <polygon points="24,47 40,54 40,70 24,63" fill="#cfd6da"/>
    <polygon points="40,54 58,47 58,63 40,70" fill="#9aa5aa"/>
    <polygon points="29,57 35,59.5 35,68 29,65.5" fill="#464e52"/>
    <!-- Головний корпус -->
    <polygon points="48,22 74,12 99,22 73,32" fill="#6ce3a6"/>
    <polygon points="48,22 73,32 73,74 48,64" fill="#eef2f3"/>
    <polygon points="73,32 99,22 99,64 73,74" fill="#95a0a6"/>
    <!-- Смуга парапету -->
    <polygon points="48,22 73,32 73,37 48,27" fill="#2ebc75"/>
    <polygon points="73,32 99,22 99,27 73,37" fill="#1a8850"/>
    <!-- Вікна фасаду -->
    <polygon points="53,36 60,39 60,46 53,43" fill="#2ebc75" fill-opacity="0.85"/>
    <polygon points="62,40 69,43 69,50 62,47" fill="#7a8489"/>
    <polygon points="53,48 60,51 60,58 53,55" fill="#7a8489"/>
    <polygon points="62,52 69,55 69,62 62,59" fill="#2ebc75" fill-opacity="0.85"/>
    <!-- Вікна бокової грані -->
    <polygon points="78,41 84,38.5 84,45.5 78,48" fill="#464e52"/>
    <polygon points="87,37.2 93,34.7 93,41.7 87,44.2" fill="#6ce3a6" fill-opacity="0.8"/>
    <polygon points="78,53 84,50.5 84,57.5 78,60" fill="#6ce3a6" fill-opacity="0.8"/>
    <polygon points="87,49.2 93,46.7 93,53.7 87,56.2" fill="#464e52"/>
  `),

  /** Транспорт: 3D колесо з протектором + м'ятна каністра та ключ */
  transport: wrapSvg(`
    <ellipse cx="64" cy="76" rx="38" ry="8" fill="rgba(130,142,136,0.16)"/>
    <!-- Шина / колесо (задній шар) -->
    <ellipse cx="64" cy="44" rx="25" ry="29" fill="#464e52"/>
    <ellipse cx="58" cy="45" rx="24" ry="29" fill="#646f75"/>
    <ellipse cx="55" cy="45" rx="22" ry="27" fill="#464e52"/>
    <!-- Диск -->
    <ellipse cx="55" cy="45" rx="13" ry="16" fill="#cfd6da"/>
    <ellipse cx="54" cy="45" rx="10" ry="12.5" fill="#eef2f3"/>
    <ellipse cx="54" cy="45" rx="4" ry="5" fill="#7a8489"/>
    <circle cx="54" cy="37" r="1.6" fill="#7a8489"/>
    <circle cx="54" cy="53" r="1.6" fill="#7a8489"/>
    <circle cx="48" cy="45" r="1.5" fill="#7a8489"/>
    <circle cx="60" cy="45" r="1.5" fill="#7a8489"/>
    <!-- Бокові насічки протектора -->
    <path d="M76 26L83 24M80 35L87 33M81 45L88 43M79 55L86 53M74 64L81 62" stroke="#2f3639" stroke-width="2.4" stroke-linecap="round"/>
    <!-- М'ятна каністра спереду -->
    <polygon points="69,48 85,42 97,47 81,53" fill="#6ce3a6"/>
    <polygon points="69,48 81,53 81,77 69,72" fill="#2ebc75"/>
    <polygon points="81,53 97,47 97,71 81,77" fill="#1a8850"/>
    <!-- Ручка та горловина -->
    <polygon points="73,44 79,41.6 81,43 75,45.4" fill="#12633a"/>
    <rect x="86" y="40" width="6" height="5" rx="1" fill="#464e52"/>
    <path d="M84 56L94 52M84 69L94 65M84 56L94 65M94 52L84 69" stroke="#6ce3a6" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Гайковий ключ -->
    <path d="M62 72L73 56" stroke="#cfd6da" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M62 72L73 56" stroke="#95a0a6" stroke-width="2" stroke-linecap="round"/>
    <circle cx="74" cy="54" r="4.5" fill="#eef2f3"/>
    <polygon points="73,51 77,50 76,55" fill="#464e52"/>
  `),

  /** Здоров'я: сіра ізометрична аптечка з м'ятним 3D-хрестом і капсулами */
  health: wrapSvg(`
    <polygon points="18,73 72,52 106,66 52,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Ручка аптечки -->
    <path d="M51 31L51 24C51 21 53 20 56 21L68 26C70 27 71 29 71 31L71 35" stroke="#464e52" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Основна коробка -->
    <polygon points="28,42 66,27 98,40 60,55" fill="#eef2f3"/>
    <polygon points="28,42 60,55 60,77 28,64" fill="#cfd6da"/>
    <polygon points="60,55 98,40 98,62 60,77" fill="#7a8489"/>
    <!-- М'ятний 3D-хрест на верхній кришці -->
    <polygon points="56,36 64,33 70,35.5 62,38.5" fill="#2ebc75"/>
    <polygon points="48,41 72,38 77,40 53,43" fill="#6ce3a6"/>
    <polygon points="55,34 65,38 69,46 59,42" fill="#2ebc75"/>
    <polygon points="54,43 68,37.5 72,39.2 58,44.7" fill="#1a8850"/>
    <!-- М'ятна смуга замка -->
    <polygon points="28,47 60,60 60,63 28,50" fill="#2ebc75"/>
    <polygon points="60,60 98,45 98,48 60,63" fill="#12633a"/>
    <polygon points="75,52 83,48.8 83,55.8 75,59" fill="#eef2f3"/>
    <!-- Капсула спереду -->
    <g transform="rotate(-18 36 72)">
      <rect x="22" y="65" width="22" height="10" rx="5" fill="#eef2f3" stroke="#9aa5aa" stroke-width="0.8"/>
      <path d="M33 65H39C41.76 65 44 67.24 44 70C44 72.76 41.76 75 39 75H33V65Z" fill="#2ebc75"/>
      <rect x="25" y="67.2" width="14" height="2" rx="1" fill="#6ce3a6" fill-opacity="0.7"/>
    </g>
  `),

  /** Розваги: м'ятна чашка кави на блюдці + квитки */
  fun: wrapSvg(`
    <polygon points="18,75 74,54 106,67 52,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Квитки позаду -->
    <g transform="rotate(-12 46 42)">
      <rect x="26" y="28" width="42" height="24" rx="4" fill="#cfd6da"/>
      <line x1="34" y1="36" x2="54" y2="36" stroke="#7a8489" stroke-width="2" stroke-linecap="round"/>
      <line x1="34" y1="42" x2="48" y2="42" stroke="#2ebc75" stroke-width="2" stroke-linecap="round"/>
      <circle cx="62" cy="40" r="3.2" fill="#eef2f3"/>
    </g>
    <g transform="rotate(8 52 38)">
      <rect x="34" y="24" width="40" height="22" rx="4" fill="#6ce3a6"/>
      <rect x="38" y="28" width="24" height="14" rx="2" fill="#2ebc75" fill-opacity="0.45"/>
      <line x1="42" y1="33" x2="58" y2="33" stroke="#eef2f3" stroke-width="2" stroke-linecap="round"/>
      <line x1="42" y1="38" x2="52" y2="38" stroke="#12633a" stroke-width="1.8" stroke-linecap="round"/>
    </g>
    <!-- Блюдце -->
    <ellipse cx="70" cy="69" rx="26" ry="9" fill="#b9c3c8"/>
    <ellipse cx="70" cy="67" rx="24" ry="8" fill="#eef2f3"/>
    <ellipse cx="70" cy="67" rx="14" ry="4.6" fill="#cfd6da"/>
    <!-- Ручка чашки -->
    <path d="M84 49C92 49 94 56 89 61C86 64 81 63 80 62" stroke="#1a8850" stroke-width="4" stroke-linecap="round" fill="none"/>
    <!-- Чашка кави (як у картці «Працівники») -->
    <path d="M54 44H86L83 64C82.4 67.5 76.8 69.5 70 69.5C63.2 69.5 57.6 67.5 57 64L54 44Z" fill="#2ebc75"/>
    <path d="M70 44H86L83 64C82.5 67 77.5 69 70 69.5V44Z" fill="#1a8850"/>
    <ellipse cx="70" cy="44" rx="16" ry="5.6" fill="#6ce3a6"/>
    <ellipse cx="70" cy="44.5" rx="12.5" ry="3.8" fill="#464e52"/>
    <path d="M62 43.5C65 42 74 42 78 43.5" stroke="#eef2f3" stroke-opacity="0.35" stroke-width="1.2" stroke-linecap="round"/>
    <!-- Пара -->
    <path d="M65 34C64 31 66 29 65 26" stroke="#6ce3a6" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M73 33C72 30 74 28 73 25" stroke="#2ebc75" stroke-width="1.8" stroke-linecap="round"/>
  `),

  /** Підписки: ноутбук + хмарна картка сервісу та індикатор сигналу */
  subs: wrapSvg(`
    <polygon points="14,74 72,50 108,65 50,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Кришка ноутбука -->
    <polygon points="46,16 98,35 96,61 44,42" fill="#7a8489"/>
    <polygon points="48,19 95,36 93.5,58 46.5,41" fill="#464e52"/>
    <polygon points="50,22 93,37.5 91.8,55.5 48.8,40" fill="#eef2f3"/>
    <!-- Елементи екрану -->
    <polygon points="54,28 72,34.5 72,41 54,34.5" fill="#2ebc75"/>
    <polygon points="54,37.5 84,48.5 84,51 54,40" fill="#cfd6da"/>
    <!-- Клавіатура -->
    <polygon points="44,42 96,61 68,78 16,59" fill="#cfd6da"/>
    <polygon points="16,59 68,78 68,81 16,62" fill="#95a0a6"/>
    <polygon points="68,78 96,61 96,64 68,81" fill="#7a8489"/>
    <polygon points="34,53 74,67.5 64,73.5 24,59" fill="#95a0a6" fill-opacity="0.55"/>
    <!-- Плаваюча м'ятна хмара / play-картка -->
    <rect x="64" y="14" width="34" height="22" rx="5" fill="#2ebc75"/>
    <rect x="66" y="16" width="30" height="18" rx="4" fill="#6ce3a6" fill-opacity="0.25"/>
    <polygon points="77,20 77,30 87,25" fill="#eef2f3"/>
    <!-- Хвилі Wi-Fi -->
    <path d="M29 44C33 40 39 40 43 44" stroke="#2ebc75" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M32 48C34.5 45.5 37.5 45.5 40 48" stroke="#6ce3a6" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="36" cy="52" r="2" fill="#1a8850"/>
  `),

  /** Інше: відкритий контейнер/короб із папками */
  other: wrapSvg(`
    <polygon points="18,74 72,54 106,68 52,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Задня стінка -->
    <polygon points="34,36 74,21 98,31 58,46" fill="#cfd6da"/>
    <!-- Вкладені папки/блоки -->
    <polygon points="42,27 64,19 81,26 59,34" fill="#6ce3a6"/>
    <polygon points="42,27 59,34 59,56 42,49" fill="#2ebc75"/>
    <polygon points="59,34 81,26 81,48 59,56" fill="#1a8850"/>
    <polygon points="52,22 72,15 89,22 69,29" fill="#eef2f3"/>
    <polygon points="52,22 69,29 69,48 52,41" fill="#b9c3c8"/>
    <!-- Сірий блок -->
    <polygon points="64,31 82,24 94,29 76,36" fill="#cfd6da"/>
    <polygon points="64,31 76,36 76,55 64,50" fill="#95a0a6"/>
    <!-- Відкритий короб -->
    <polygon points="28,46 58,58 58,77 28,65" fill="#eef2f3"/>
    <polygon points="58,58 94,44 94,63 58,77" fill="#95a0a6"/>
    <polygon points="28,46 18,41 48,53 58,58" fill="#dfe4e7"/>
    <polygon points="58,58 94,44 102,48 66,62" fill="#cfd6da"/>
    <!-- Виїмка -->
    <polygon points="39,58 49,62 49,66 39,62" fill="#464e52"/>
  `),

  /** Фінанси: ізометрична стопка купюр із сірою смужкою */
  finance: wrapSvg(`
    <polygon points="14,72 72,50 108,64 52,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Тінь пачки -->
    <polygon points="24,62 70,44 102,57 56,75" fill="rgba(130,142,136,0.18)"/>
    <!-- Нижня пачка -->
    <polygon points="26,52 68,35 98,47 56,64" fill="#1a8850"/>
    <polygon points="26,52 56,64 56,74 26,62" fill="#12633a"/>
    <polygon points="56,64 98,47 98,57 56,74" fill="#0d4b2c"/>
    <!-- Верхня купюра -->
    <polygon points="26,44 68,27 98,39 56,56" fill="#6ce3a6"/>
    <polygon points="26,44 56,56 56,64 26,52" fill="#2ebc75"/>
    <polygon points="56,56 98,39 98,47 56,64" fill="#1a8850"/>
    <!-- Рамка та овал номіналу -->
    <polygon points="34,44 68,30.5 90,39.5 56,53" stroke="#1a8850" stroke-width="1.2" fill="none"/>
    <ellipse cx="62" cy="41.5" rx="9" ry="4.8" transform="rotate(-12 62 41.5)" fill="#2ebc75"/>
    <!-- Сіра паперова стрічка (бандероль) -->
    <polygon points="48,35 61,30 91,42 78,47" fill="#eef2f3"/>
    <polygon points="78,47 91,42 91,58 78,63" fill="#b9c3c8"/>
    <polygon points="48,35 55,32 55,58 48,55" fill="#cfd6da" fill-opacity="0.35"/>
    <!-- Позначка ₴ -->
    <text x="61" y="45" font-family="system-ui, sans-serif" font-size="9" font-weight="700" fill="#eef2f3" text-anchor="middle">₴</text>
  `),

  /** Покупки: ізометричні посилки / коробки (як у картці «Купівлі») */
  shop: wrapSvg(`
    <polygon points="16,74 72,52 106,66 50,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Велика задня коробка -->
    <polygon points="50,24 76,14 98,23 72,33" fill="#6ce3a6"/>
    <polygon points="50,24 72,33 72,62 50,53" fill="#2ebc75"/>
    <polygon points="72,33 98,23 98,52 72,62" fill="#1a8850"/>
    <!-- Сірий скотч -->
    <polygon points="60,20 68,17 90,26 82,29" fill="#eef2f3" fill-opacity="0.8"/>
    <polygon points="82,29 90,26 90,34 82,37" fill="#cfd6da" fill-opacity="0.85"/>
    <!-- Менша коробка спереду -->
    <polygon points="28,44 51,35 71,43 48,52" fill="#eef2f3"/>
    <polygon points="28,44 48,52 48,74 28,66" fill="#cfd6da"/>
    <polygon points="48,52 71,43 71,65 48,74" fill="#7a8489"/>
    <!-- М'ятна стрічка -->
    <polygon points="36,41 43,38.2 63,46.2 56,49" fill="#2ebc75"/>
    <polygon points="56,49 63,46.2 63,56 56,58.8" fill="#1a8850"/>
    <!-- Стікер -->
    <polygon points="33,55 42,58.6 42,64.6 33,61" fill="#6ce3a6"/>
  `),

  /** Офіс / Робота: картотека з папками (як у картці «Мої компанії») */
  work: wrapSvg(`
    <polygon points="18,74 72,53 106,67 52,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Корпус лотка -->
    <polygon points="32,36 74,19 98,29 56,46" fill="#cfd6da"/>
    <polygon points="32,36 56,46 56,74 32,64" fill="#eef2f3"/>
    <polygon points="56,46 98,29 98,57 56,74" fill="#95a0a6"/>
    <!-- Верхні папки всередині -->
    <polygon points="42,27 68,16.5 88,24.5 62,35" fill="#6ce3a6"/>
    <polygon points="42,27 62,35 62,48 42,40" fill="#2ebc75"/>
    <polygon points="36,34 62,23.5 84,32.5 58,43" fill="#eef2f3"/>
    <polygon points="48,30 56,26.8 64,30 56,33.2" fill="#1a8850"/>
    <!-- Передня стінка шухляди -->
    <polygon points="28,46 56,58 56,76 28,64" fill="#dfe4e7"/>
    <polygon points="56,58 98,41 98,59 56,76" fill="#7a8489"/>
    <!-- Ручка -->
    <polygon points="38,59 46,62.3 46,65.3 38,62" fill="#464e52"/>
  `),

  /** Документи / Освіта: планшет із бланком і ручкою (як у картці «Задачі») */
  docs: wrapSvg(`
    <polygon points="18,74 72,53 106,67 52,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Планшет / папка -->
    <g transform="rotate(-8 62 46)">
      <rect x="38" y="16" width="46" height="58" rx="6" fill="#7a8489"/>
      <rect x="42" y="21" width="38" height="49" rx="3" fill="#eef2f3"/>
      <!-- Кліпса -->
      <rect x="52" y="13" width="18" height="9" rx="3" fill="#464e52"/>
      <!-- Чекбокси та рядки -->
      <rect x="48" y="31" width="7" height="7" rx="1.5" fill="#2ebc75"/>
      <line x1="59" y1="34.5" x2="74" y2="34.5" stroke="#9aa5aa" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="48" y="43" width="7" height="7" rx="1.5" fill="#2ebc75"/>
      <line x1="59" y1="46.5" x2="74" y2="46.5" stroke="#9aa5aa" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="48" y="55" width="7" height="7" rx="1.5" fill="#cfd6da"/>
      <line x1="59" y1="58.5" x2="70" y2="58.5" stroke="#cfd6da" stroke-width="2.4" stroke-linecap="round"/>
    </g>
    <!-- М'ятна ручка -->
    <g transform="rotate(28 84 52)">
      <rect x="81" y="28" width="6.5" height="38" rx="3" fill="#2ebc75"/>
      <polygon points="81,66 87.5,66 84.2,74" fill="#cfd6da"/>
      <polygon points="83,71 85.5,71 84.2,74" fill="#464e52"/>
      <rect x="81" y="32" width="6.5" height="5" fill="#1a8850"/>
    </g>
  `),

  /** Подарунки / Діти / Благодійність: 3D-коробка з м'ятною стрічкою та бантом */
  gifts: wrapSvg(`
    <polygon points="18,74 72,53 106,67 52,86" fill="rgba(130,142,136,0.14)"/>
    <!-- Коробка -->
    <polygon points="34,42 64,30 94,42 64,54" fill="#eef2f3"/>
    <polygon points="34,42 64,54 64,77 34,65" fill="#cfd6da"/>
    <polygon points="64,54 94,42 94,65 64,77" fill="#7a8489"/>
    <!-- Кришка -->
    <polygon points="30,36 64,22 98,36 64,50" fill="#eef2f3"/>
    <polygon points="30,36 64,50 64,56 30,42" fill="#b9c3c8"/>
    <polygon points="64,50 98,36 98,42 64,56" fill="#646f75"/>
    <!-- Вертикальні м'ятні стрічки -->
    <polygon points="45,42 52,45 52,72 45,69" fill="#2ebc75"/>
    <polygon points="75,45.5 83,42.3 83,69.3 75,72.5" fill="#1a8850"/>
    <!-- Стрічка на кришці -->
    <polygon points="43,31 71,42.2 78,39.4 50,28.2" fill="#2ebc75"/>
    <polygon points="76,26.8 50,37.2 57,40 83,29.6" fill="#6ce3a6"/>
    <!-- Бант -->
    <ellipse cx="56" cy="24" rx="9" ry="5.5" transform="rotate(-18 56 24)" fill="#2ebc75"/>
    <ellipse cx="72" cy="24" rx="9" ry="5.5" transform="rotate(18 72 24)" fill="#1a8850"/>
    <ellipse cx="56" cy="24" rx="4.5" ry="2.2" transform="rotate(-18 56 24)" fill="#6ce3a6"/>
    <circle cx="64" cy="26" r="4" fill="#6ce3a6"/>
  `)
};

export const ILLUSTRATION_OPTIONS = [
  { key: 'food', label: 'Продукти' },
  { key: 'home', label: 'Побут' },
  { key: 'transport', label: 'Транспорт' },
  { key: 'health', label: "Здоров'я" },
  { key: 'fun', label: 'Розваги' },
  { key: 'subs', label: 'Підписки' },
  { key: 'finance', label: 'Фінанси' },
  { key: 'shop', label: 'Покупки' },
  { key: 'work', label: 'Офіс' },
  { key: 'docs', label: 'Документи' },
  { key: 'gifts', label: 'Подарунки' },
  { key: 'other', label: 'Інше' }
];

const DEFAULT_ID_ICON_MAP = {
  cat_food: 'food',
  cat_home: 'home',
  cat_transport: 'transport',
  cat_health: 'health',
  cat_fun: 'fun',
  cat_subs: 'subs',
  cat_other: 'other'
};

const KEYWORD_ICON_RULES = [
  [/продукт|їжа|маркет|супермаркет|овоч/i, 'food'],
  [/побут|дім|дом|житл|комунал|нерухом|склад/i, 'home'],
  [/транспорт|авто|таксі|пальн|бензин|дорог/i, 'transport'],
  [/здоров|аптек|лікар|спорт|медиц/i, 'health'],
  [/розваг|кафе|ресторан|кіно|кава|відпоч|хобі/i, 'fun'],
  [/підписк|інтернет|зв'язок|стрім|хмар|пошт|сервіс/i, 'subs'],
  [/фінанс|бюджет|оренд|банк|кредит|подат|зарплат|продаж/i, 'finance'],
  [/одяг|взут|шопінг|купів|технік|гаджет/i, 'shop'],
  [/офіс|робот|бізнес|компан|працівник/i, 'work'],
  [/документ|освіт|навчан|курс|книг|задач|договір/i, 'docs'],
  [/подарун|діт|сім|улюблен|тварин|благодій|донат/i, 'gifts']
];

/**
 * Визначає ключ ілюстрації для категорії:
 * 1) явно збережене поле category.icon;
 * 2) відомі системні id;
 * 3) ключові слова українською в назві;
 * 4) fallback 'other'.
 */
export function resolveCategoryIllustrationKey(category) {
  if (category && category.icon && Object.prototype.hasOwnProperty.call(ILLUSTRATIONS, category.icon)) {
    return category.icon;
  }

  if (category && category.id && Object.prototype.hasOwnProperty.call(DEFAULT_ID_ICON_MAP, category.id)) {
    return DEFAULT_ID_ICON_MAP[category.id];
  }

  const name = String((category && category.name) || '').toLowerCase();
  if (name) {
    for (let i = 0; i < KEYWORD_ICON_RULES.length; i++) {
      const [pattern, iconKey] = KEYWORD_ICON_RULES[i];
      if (pattern.test(name)) {
        return iconKey;
      }
    }
  }

  return 'other';
}

export function getIllustrationSvgByKey(key) {
  return Object.prototype.hasOwnProperty.call(ILLUSTRATIONS, key)
    ? ILLUSTRATIONS[key]
    : ILLUSTRATIONS.other;
}

export function getCategoryIllustrationSvg(category) {
  return getIllustrationSvgByKey(resolveCategoryIllustrationKey(category));
}

/* ==================== МІНІМАЛІСТИЧНІ ІКОНКИ ДЛЯ РАХУНКІВ / КАРТОК ==================== */

function wrapWalletIcon(inner) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** 12 вбудованих мінімалістичних SVG-іконок для рахунків та банківських карток */
export const WALLET_ICONS = {
  card: wrapWalletIcon(
    '<rect x="2" y="5" width="20" height="14" rx="2.5"></rect>' +
    '<line x1="2" y1="10" x2="22" y2="10"></line>' +
    '<line x1="6" y1="15" x2="10" y2="15"></line>'
  ),
  cash: wrapWalletIcon(
    '<rect x="2" y="6" width="20" height="12" rx="2"></rect>' +
    '<circle cx="12" cy="12" r="2.8"></circle>' +
    '<path d="M6 12h.01M18 12h.01"></path>'
  ),
  wallet: wrapWalletIcon(
    '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"></path>' +
    '<path d="M3 5v14a2 2 0 0 0 2 2h16v-5"></path>' +
    '<path d="M18 12a2 2 0 0 0 0 4h4v-4Z"></path>'
  ),
  bank: wrapWalletIcon(
    '<path d="M3 10h18"></path>' +
    '<path d="M12 3L3 8v2h18V8l-9-5z"></path>' +
    '<path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"></path>' +
    '<path d="M3 20h18"></path>'
  ),
  piggy: wrapWalletIcon(
    '<path d="M19 11a7 7 0 0 0-7-7c-3.8 0-7 2.8-7 6.5V14l-1.5 2v1h2.2l1.3 2h2l1-2h4l1 2h2l1.2-2.2A6.5 6.5 0 0 0 19 11z"></path>' +
    '<path d="M19 10h2a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-2"></path>' +
    '<circle cx="14.5" cy="9.5" r="0.8" fill="currentColor" stroke="none"></circle>'
  ),
  safe: wrapWalletIcon(
    '<rect x="3" y="4" width="18" height="16" rx="2"></rect>' +
    '<circle cx="12" cy="12" r="4"></circle>' +
    '<path d="M12 8v1.5M12 14.5V16M8 12h1.5M14.5 12H16"></path>' +
    '<path d="M6 20v1M18 20v1"></path>'
  ),
  nfc: wrapWalletIcon(
    '<rect x="5" y="2.5" width="14" height="19" rx="2.5"></rect>' +
    '<path d="M10 9.5a4 4 0 0 1 0 5"></path>' +
    '<path d="M13 7.5a7 7 0 0 1 0 9"></path>' +
    '<line x1="11" y1="18.5" x2="13" y2="18.5"></line>'
  ),
  crypto: wrapWalletIcon(
    '<circle cx="12" cy="12" r="9"></circle>' +
    '<path d="M9.5 8h4a2 2 0 0 1 0 4h-4m0 0h4.5a2 2 0 0 1 0 4h-4.5m0-8v8"></path>' +
    '<path d="M11 6v2M11 16v2M13.5 6v2M13.5 16v2"></path>'
  ),
  briefcase: wrapWalletIcon(
    '<rect x="2.5" y="7" width="19" height="13" rx="2"></rect>' +
    '<path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>' +
    '<path d="M2.5 12.5h19"></path>'
  ),
  globe: wrapWalletIcon(
    '<circle cx="12" cy="12" r="9"></circle>' +
    '<ellipse cx="12" cy="12" rx="4" ry="9"></ellipse>' +
    '<path d="M3 12h18"></path>'
  ),
  gift: wrapWalletIcon(
    '<rect x="3" y="9" width="18" height="12" rx="1.5"></rect>' +
    '<path d="M12 9v12"></path>' +
    '<path d="M3 13h18"></path>' +
    '<path d="M12 9H8.5a2.5 2.5 0 1 1 0-5C11 4 12 9 12 9z"></path>' +
    '<path d="M12 9h3.5a2.5 2.5 0 1 0 0-5C13 4 12 9 12 9z"></path>'
  ),
  star: wrapWalletIcon(
    '<polygon points="12 2.5 15 9 22 9.8 16.8 14.5 18.2 21.5 12 18 5.8 21.5 7.2 14.5 2 9.8 9 9 12 2.5"></polygon>'
  )
};

export const WALLET_ICON_OPTIONS = [
  { key: 'card', label: 'Картка' },
  { key: 'cash', label: 'Готівка' },
  { key: 'wallet', label: 'Гаманець' },
  { key: 'bank', label: 'Банк' },
  { key: 'piggy', label: 'Скарбничка' },
  { key: 'safe', label: 'Сейф' },
  { key: 'nfc', label: 'Телефон / NFC' },
  { key: 'crypto', label: 'Крипто' },
  { key: 'briefcase', label: 'Бізнес / ФОП' },
  { key: 'globe', label: 'Валютний' },
  { key: 'gift', label: 'Бонуси' },
  { key: 'star', label: 'Основний' }
];

const WALLET_KEYWORD_MAP = [
  { key: 'cash', re: /готівк|налич|кеш|cash/i },
  { key: 'safe', re: /сейф|депозит|резерв|safe|vault/i },
  { key: 'piggy', re: /скарб|банка|накоп|копил|jar|piggy/i },
  { key: 'crypto', re: /крипт|btc|usdt|eth|crypto|coin/i },
  { key: 'briefcase', re: /фоп|бізнес|робот|business|work/i },
  { key: 'globe', re: /usd|eur|дол|євро|валют|revolut|wise/i },
  { key: 'nfc', re: /nfc|apple|google|gpay|pay|телефон/i },
  { key: 'gift', re: /бонус|кешбек|подарун|сертиф|gift/i },
  { key: 'bank', re: /моно|приват|банк|abank|пумб|sens|raif|ощад|bank|mono/i },
  { key: 'wallet', re: /гаман|wallet|портмон/i }
];

export function resolveWalletIconKey(walletName, walletIconsMap = null) {
  const name = String(walletName || '');
  const explicit = walletIconsMap && typeof walletIconsMap === 'object' ? walletIconsMap[name] : '';
  if (explicit && Object.prototype.hasOwnProperty.call(WALLET_ICONS, explicit)) {
    return explicit;
  }
  for (let i = 0; i < WALLET_KEYWORD_MAP.length; i++) {
    if (WALLET_KEYWORD_MAP[i].re.test(name)) {
      return WALLET_KEYWORD_MAP[i].key;
    }
  }
  return 'card';
}

export function getWalletIconSvgByKey(key) {
  return Object.prototype.hasOwnProperty.call(WALLET_ICONS, key)
    ? WALLET_ICONS[key]
    : WALLET_ICONS.card;
}

export function getWalletIconSvg(walletName, walletIconsMap = null) {
  return getWalletIconSvgByKey(resolveWalletIconKey(walletName, walletIconsMap));
}
