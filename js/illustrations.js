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

/* ==================== КОЛЬОРОВІ ІКОНКИ ДЛЯ ПІДКАТЕГОРІЙ ==================== */

function wrapSubIcon(inner) {
  return `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** 30 кольорових іконок для підкатегорій (без id-атрибутів) */
export const SUBCATEGORY_ICONS = {
  cart: wrapSubIcon(
    '<path d="M2 4h3l2.4 10.5h10.2L20 7H6.2" stroke="#455a64" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M6.4 7H20l-2.4 7.5H8.8z" fill="#ff9800"/><circle cx="9.5" cy="19" r="1.8" fill="#455a64"/><circle cx="17" cy="19" r="1.8" fill="#455a64"/>'
  ),
  apple: wrapSubIcon(
    '<path d="M12 7.5C9 5.5 4.5 7.5 4.5 12c0 4 2.7 8 5 8 1 0 1.6-.6 2.5-.6s1.5.6 2.5.6c2.3 0 5-4 5-8 0-4.5-4.5-6.5-7.5-4.5z" fill="#e53935"/>' +
    '<path d="M12 7.5c0-2 1-3.5 3-4 0 2-1 3.5-3 4z" fill="#43a047"/><ellipse cx="8.5" cy="11" rx="1.2" ry="2" fill="#ef9a9a" opacity=".7"/>'
  ),
  coffee: wrapSubIcon(
    '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#8d6e63"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16" stroke="#6d4c41" stroke-width="1.8"/>' +
    '<rect x="3" y="19.5" width="14" height="1.8" rx=".9" fill="#bcaaa4"/><path d="M8 3.5c-1 1 1 2 0 3.2M12 3.5c-1 1 1 2 0 3.2" stroke="#b0bec5" stroke-width="1.4" stroke-linecap="round"/>'
  ),
  fish: wrapSubIcon(
    '<path d="M2 12c3-5 9-6 13-3l5-3v12l-5-3c-4 3-10 2-13-3z" fill="#29b6f6"/><path d="M15 9l5-3v12l-5-3z" fill="#0288d1"/>' +
    '<circle cx="7.5" cy="11" r="1.2" fill="#fff"/><circle cx="7.5" cy="11" r=".6" fill="#263238"/><path d="M11 9.5c1 1.5 1 3.5 0 5" stroke="#81d4fa" stroke-width="1.2" stroke-linecap="round"/>'
  ),
  bread: wrapSubIcon(
    '<path d="M5 11c-2-4 2-7 7-7s9 3 7 7v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19z" fill="#f9a825"/>' +
    '<path d="M5 11c-2-4 2-7 7-7s9 3 7 7z" fill="#ffca28"/><path d="M9 7.5l1.5 2.5M13 7l1.5 2.5" stroke="#e65100" stroke-width="1.4" stroke-linecap="round"/>'
  ),
  pill: wrapSubIcon(
    '<g transform="rotate(-45 12 12)"><rect x="3" y="8" width="18" height="8" rx="4" fill="#fff" stroke="#e53935" stroke-width="1.4"/>' +
    '<path d="M12 8h5a4 4 0 0 1 0 8h-5z" fill="#e53935"/><rect x="5" y="9.6" width="5" height="1.6" rx=".8" fill="#ffcdd2"/></g>'
  ),
  medic: wrapSubIcon(
    '<rect x="3" y="3" width="18" height="18" rx="5" fill="#ef5350"/><path d="M10 6.5h4v3.5h3.5v4H14v3.5h-4V14H6.5v-4H10z" fill="#fff"/>'
  ),
  gym: wrapSubIcon(
    '<rect x="2" y="9" width="3" height="6" rx="1" fill="#7e57c2"/><rect x="5" y="6.5" width="3" height="11" rx="1" fill="#5e35b1"/>' +
    '<rect x="16" y="6.5" width="3" height="11" rx="1" fill="#5e35b1"/><rect x="19" y="9" width="3" height="6" rx="1" fill="#7e57c2"/><rect x="8" y="11" width="8" height="2" fill="#90a4ae"/>'
  ),
  bus: wrapSubIcon(
    '<rect x="3.5" y="3.5" width="17" height="15" rx="3" fill="#fbc02d"/><rect x="5.5" y="6" width="13" height="5" rx="1" fill="#e3f2fd"/>' +
    '<path d="M12 6v5" stroke="#fbc02d" stroke-width="1"/><circle cx="7.5" cy="15" r="1.2" fill="#fff"/><circle cx="16.5" cy="15" r="1.2" fill="#fff"/>' +
    '<rect x="5" y="18.5" width="3" height="2.5" rx="1" fill="#455a64"/><rect x="16" y="18.5" width="3" height="2.5" rx="1" fill="#455a64"/>'
  ),
  taxi: wrapSubIcon(
    '<rect x="9" y="2.5" width="6" height="3" rx="1" fill="#212121"/><path d="M4 17v-4l2-5h12l2 5v4z" fill="#ffd600"/>' +
    '<path d="M7 9.5h10l1 3H6z" fill="#e3f2fd"/><rect x="3" y="15" width="18" height="4" rx="1.5" fill="#fbc02d"/>' +
    '<circle cx="7.5" cy="19" r="2" fill="#37474f"/><circle cx="16.5" cy="19" r="2" fill="#37474f"/>'
  ),
  fuel: wrapSubIcon(
    '<rect x="4" y="3" width="10" height="17" rx="2" fill="#ef5350"/><rect x="6" y="5.5" width="6" height="4.5" rx=".8" fill="#ffebee"/>' +
    '<rect x="3" y="20" width="12" height="1.8" rx=".9" fill="#455a64"/><path d="M14 8h2.5a1.5 1.5 0 0 1 1.5 1.5v6a1.3 1.3 0 0 0 2.6 0V8.5L18.5 6" stroke="#455a64" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
  ),
  wrench: wrapSubIcon(
    '<path d="M20.5 6.5a5 5 0 0 1-6.6 6l-8 8a2 2 0 0 1-2.8-2.8l8-8a5 5 0 0 1 6-6.6l-3 3 .8 2.4 2.4.8z" fill="#78909c"/>' +
    '<circle cx="5.5" cy="18.5" r="1" fill="#cfd8dc"/>'
  ),
  bulb: wrapSubIcon(
    '<path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.6.5.8 1 .8 1.7h6c0-.7.2-1.2.8-1.7A6.5 6.5 0 0 0 12 2.5z" fill="#ffd600"/>' +
    '<rect x="9" y="16.5" width="6" height="2" rx="1" fill="#90a4ae"/><rect x="10" y="19" width="4" height="2" rx="1" fill="#607d8b"/><path d="M9.5 8a3 3 0 0 1 2-2" stroke="#fff59d" stroke-width="1.4" stroke-linecap="round"/>'
  ),
  home: wrapSubIcon(
    '<path d="M5 11v9h14v-9z" fill="#ffe0b2"/><path d="M2.5 12L12 3.5l9.5 8.5-1.2 1.2L12 6l-8.3 7.2z" fill="#e53935"/>' +
    '<rect x="10" y="14" width="4" height="6" rx=".8" fill="#8d6e63"/><rect x="6.5" y="12.5" width="2.5" height="2.5" fill="#4fc3f7"/><rect x="15" y="12.5" width="2.5" height="2.5" fill="#4fc3f7"/>'
  ),
  shirt: wrapSubIcon(
    '<path d="M8.5 3.5L2.5 7l2.5 4 2-1v10.5h10V10l2 1 2.5-4-6-3.5a3.5 3.5 0 0 1-7 0z" fill="#42a5f5"/>' +
    '<path d="M8.5 3.5a3.5 3.5 0 0 0 7 0" stroke="#1565c0" stroke-width="1.2"/><path d="M7 14h10" stroke="#bbdefb" stroke-width="1.2"/>'
  ),
  spray: wrapSubIcon(
    '<rect x="6" y="9" width="8" height="12" rx="2" fill="#26c6da"/><rect x="7.5" y="12" width="5" height="5" rx="1" fill="#e0f7fa"/>' +
    '<path d="M8 9V6.5h5L16 5v3.5h-2" fill="#00838f"/><circle cx="18.5" cy="5.5" r=".9" fill="#80deea"/><circle cx="20.5" cy="7.5" r=".9" fill="#80deea"/><circle cx="19" cy="9" r=".9" fill="#80deea"/>'
  ),
  movie: wrapSubIcon(
    '<rect x="3" y="9" width="18" height="11.5" rx="1.5" fill="#37474f"/><path d="M3 9l1.5-4.5L21 8l-.2 1z" fill="#263238"/>' +
    '<path d="M5.5 5.6l3.6 2.4M10.5 4.6l3.5 2.4M15.5 3.7L19 6" stroke="#ffca28" stroke-width="2"/><path d="M10 12.5v5.5l5-2.75z" fill="#ef5350"/>'
  ),
  music: wrapSubIcon(
    '<path d="M9 17V5.5l11-2.5v12" stroke="#7b1fa2" stroke-width="2" stroke-linejoin="round"/><path d="M9 8l11-2.5" stroke="#7b1fa2" stroke-width="2"/>' +
    '<ellipse cx="6.5" cy="17.5" rx="3.2" ry="2.6" fill="#ab47bc"/><ellipse cx="17.5" cy="15.5" rx="3.2" ry="2.6" fill="#ab47bc"/>'
  ),
  gamepad: wrapSubIcon(
    '<path d="M6.5 7h11c3 0 4.5 3 4.5 7s-1.5 5-3 5-2-1.5-3.5-3h-8C6 16 5.5 19 4 19s-3-1-3-5 1.5-7 5.5-7z" fill="#66bb6a"/>' +
    '<path d="M6 11v4M4 13h4" stroke="#1b5e20" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="11.5" r="1.2" fill="#e53935"/><circle cx="19" cy="13.5" r="1.2" fill="#fdd835"/>'
  ),
  dining: wrapSubIcon(
    '<circle cx="12" cy="12" r="8.5" fill="#fff" stroke="#cfd8dc" stroke-width="1.5"/><circle cx="12" cy="12" r="5" fill="#ffcc80"/><circle cx="12" cy="12" r="2.4" fill="#ef6c00"/>' +
    '<path d="M2 3v6M4 3v6M3 3v18" stroke="#78909c" stroke-width="1.5" stroke-linecap="round"/><path d="M21 3c-2 2-2 6 0 8v10" stroke="#78909c" stroke-width="1.5" stroke-linecap="round"/>'
  ),
  gift: wrapSubIcon(
    '<rect x="3" y="9" width="18" height="12" rx="1.5" fill="#ec407a"/><rect x="2" y="6.5" width="20" height="4" rx="1" fill="#f06292"/>' +
    '<rect x="10.5" y="6.5" width="3" height="14.5" fill="#ffd54f"/><path d="M12 6.5C9 6.5 7 5 7.5 3.5S10.5 3.5 12 6.5zm0 0c3 0 5-1.5 4.5-3S13.5 3.5 12 6.5z" fill="#ffca28"/>'
  ),
  play: wrapSubIcon(
    '<rect x="2" y="4.5" width="20" height="15" rx="4.5" fill="#e53935"/><path d="M10 8.5v7l6-3.5z" fill="#fff"/>'
  ),
  cloud: wrapSubIcon(
    '<path d="M7 19a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4.8 4.8 0 0 1-.5 9.5z" fill="#4fc3f7"/><path d="M7 19a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 3.4-3.2" stroke="#0288d1" stroke-width="1.2" fill="none"/>' +
    '<path d="M9 15l3-3 3 3M12 12v6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'
  ),
  phone: wrapSubIcon(
    '<rect x="6" y="2" width="12" height="20" rx="3" fill="#455a64"/><rect x="7.8" y="4.5" width="8.4" height="13.5" rx="1" fill="#66bb6a"/>' +
    '<circle cx="12" cy="20" r=".9" fill="#b0bec5"/><path d="M10 9h4M10 12h4" stroke="#e8f5e9" stroke-width="1.4" stroke-linecap="round"/>'
  ),
  wifi: wrapSubIcon(
    '<path d="M2 9.5a14 14 0 0 1 20 0" stroke="#1e88e5" stroke-width="2.2" stroke-linecap="round"/><path d="M5 13a9.5 9.5 0 0 1 14 0" stroke="#42a5f5" stroke-width="2.2" stroke-linecap="round"/>' +
    '<path d="M8.2 16.4a5 5 0 0 1 7.6 0" stroke="#64b5f6" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.8" fill="#1565c0"/>'
  ),
  paw: wrapSubIcon(
    '<ellipse cx="12" cy="16" rx="5" ry="4" fill="#8d6e63"/><ellipse cx="5.5" cy="11" rx="2" ry="2.6" fill="#a1887f"/><ellipse cx="9.5" cy="6.5" rx="2" ry="2.8" fill="#a1887f"/>' +
    '<ellipse cx="14.5" cy="6.5" rx="2" ry="2.8" fill="#a1887f"/><ellipse cx="18.5" cy="11" rx="2" ry="2.6" fill="#a1887f"/>'
  ),
  book: wrapSubIcon(
    '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H19v15H5.5A1.5 1.5 0 0 0 4 19.5z" fill="#3949ab"/><path d="M4 19.5A1.5 1.5 0 0 1 5.5 18H19v3H5.5A1.5 1.5 0 0 1 4 19.5z" fill="#e8eaf6"/>' +
    '<rect x="7" y="6" width="9" height="2" rx="1" fill="#ffca28"/><path d="M7 10.5h8" stroke="#9fa8da" stroke-width="1.4" stroke-linecap="round"/>'
  ),
  plane: wrapSubIcon(
    '<path d="M21.5 3.5c-1-1-3-.5-4 .5l-4 4-8-2-1.5 1.5 6 3.5-3 3-3-.5L2 15l3.5 1.5L7 20l1.5-1-.5-3 3-3 3.5 6 1.5-1.5-2-8 4-4c1-1 1.5-3 .5-4z" fill="#29b6f6"/>' +
    '<path d="M13.5 8.5l-8-2L4 8l6 3.5z" fill="#0288d1"/>'
  ),
  baby: wrapSubIcon(
    '<circle cx="12" cy="13" r="8" fill="#ffcc80"/><path d="M12 5c-1.5-1.5-.5-3 1.2-2.5 1.3.4 1 2-.4 2.2" stroke="#6d4c41" stroke-width="1.5" stroke-linecap="round" fill="none"/>' +
    '<circle cx="9" cy="12.5" r="1.1" fill="#4e342e"/><circle cx="15" cy="12.5" r="1.1" fill="#4e342e"/><path d="M9.5 16.2c1.5 1.3 3.5 1.3 5 0" stroke="#d84315" stroke-width="1.4" stroke-linecap="round"/>' +
    '<circle cx="7.5" cy="15" r="1.2" fill="#ff8a80" opacity=".6"/><circle cx="16.5" cy="15" r="1.2" fill="#ff8a80" opacity=".6"/>'
  ),
  heart: wrapSubIcon(
    '<path d="M12 21C5 15.5 2.5 12 2.5 8.5A5 5 0 0 1 12 6.5a5 5 0 0 1 9.5 2c0 3.5-2.5 7-9.5 12.5z" fill="#e91e63"/><path d="M6 8.5a2.5 2.5 0 0 1 2.5-2" stroke="#f8bbd0" stroke-width="1.5" stroke-linecap="round"/>'
  ),
  sparkle: wrapSubIcon(
    '<path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8z" fill="#ec407a"/><path d="M18 14l.9 2.6 2.6.9-2.6.9L18 21l-.9-2.6-2.6-.9 2.6-.9z" fill="#ffca28"/>' +
    '<circle cx="19" cy="5" r="1.5" fill="#ab47bc"/>'
  ),
  coin: wrapSubIcon(
    '<circle cx="12" cy="12" r="9.5" fill="#fbc02d"/><circle cx="12" cy="12" r="7" fill="#ffd54f" stroke="#f9a825" stroke-width="1"/>' +
    '<text x="12" y="16" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#e65100" text-anchor="middle">₴</text>'
  ),
  star: wrapSubIcon(
    '<path d="M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.5 6 20.9l1.3-6.7-5-4.7 6.8-.8z" fill="#ffc107" stroke="#ff8f00" stroke-width="1" stroke-linejoin="round"/>'
  )
};

export const SUBCATEGORY_ICON_OPTIONS = [
  { key: 'cart', label: 'Супермаркет' },
  { key: 'apple', label: 'Фрукти' },
  { key: 'coffee', label: 'Кава' },
  { key: 'fish', label: 'Риба' },
  { key: 'bread', label: 'Випічка' },
  { key: 'pill', label: 'Ліки' },
  { key: 'medic', label: 'Медицина' },
  { key: 'gym', label: 'Спорт' },
  { key: 'bus', label: 'Громадський транспорт' },
  { key: 'taxi', label: 'Таксі' },
  { key: 'fuel', label: 'Пальне' },
  { key: 'wrench', label: 'Ремонт' },
  { key: 'bulb', label: 'Комунальні' },
  { key: 'home', label: 'Дім' },
  { key: 'shirt', label: 'Одяг' },
  { key: 'spray', label: 'Хімія' },
  { key: 'movie', label: 'Кіно' },
  { key: 'music', label: 'Музика' },
  { key: 'gamepad', label: 'Ігри' },
  { key: 'dining', label: 'Ресторан' },
  { key: 'gift', label: 'Подарунок' },
  { key: 'play', label: 'Стрімінг' },
  { key: 'cloud', label: 'Хмара' },
  { key: 'phone', label: 'Телефон' },
  { key: 'wifi', label: 'Інтернет' },
  { key: 'paw', label: 'Тварини' },
  { key: 'book', label: 'Книги' },
  { key: 'plane', label: 'Подорожі' },
  { key: 'baby', label: 'Діти' },
  { key: 'heart', label: 'Благодійність' },
  { key: 'sparkle', label: 'Догляд' },
  { key: 'coin', label: 'Гроші' },
  { key: 'star', label: 'Улюблене' }
];

export function getSubcategoryIconSvgByKey(key) {
  return Object.prototype.hasOwnProperty.call(SUBCATEGORY_ICONS, key) ? SUBCATEGORY_ICONS[key] : '';
}

/** Повертає SVG іконки підкатегорії або '' якщо іконку не призначено */
export function getSubcategoryIconSvg(category, subName) {
  const map = category && category.subIcons;
  if (!map || typeof map !== 'object' || !subName) return '';
  return getSubcategoryIconSvgByKey(map[subName]);
}

/* ==================== ДОДАТКОВІ ІКОНКИ ПІДКАТЕГОРІЙ (їжа та напої) ==================== */

Object.assign(SUBCATEGORY_ICONS, {
  water: wrapSubIcon(
    '<path d="M12 2.5C9 7 5.5 10.5 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.5 15 7 12 2.5z" fill="#29b6f6"/>' +
    '<path d="M8.5 14.5a3.5 3.5 0 0 0 3 3.4" stroke="#e1f5fe" stroke-width="1.6" stroke-linecap="round"/><path d="M12 2.5C9 7 5.5 10.5 5.5 14.5" stroke="#0288d1" stroke-width="1" fill="none"/>'
  ),
  energy: wrapSubIcon(
    '<rect x="6" y="3.5" width="12" height="17.5" rx="2.5" fill="#1e88e5"/><rect x="6" y="3.5" width="12" height="3" rx="1.5" fill="#b0bec5"/>' +
    '<path d="M13 8l-4.5 6h3L10.5 19l5-7h-3.2z" fill="#ffeb3b"/><rect x="6" y="19" width="12" height="2" rx="1" fill="#0d47a1"/>'
  ),
  yogurt: wrapSubIcon(
    '<path d="M5 8h14l-1.6 12.5a1.5 1.5 0 0 1-1.5 1.3H8.1a1.5 1.5 0 0 1-1.5-1.3z" fill="#f8bbd0"/><path d="M5 8h14l-.4 3H5.4z" fill="#ec407a"/>' +
    '<rect x="4" y="5.5" width="16" height="3" rx="1.5" fill="#e0e0e0"/><circle cx="12" cy="15.5" r="2.2" fill="#fff"/><path d="M12 14.3v2.4M10.8 15.5h2.4" stroke="#ec407a" stroke-width="1" stroke-linecap="round"/>'
  ),
  beans: wrapSubIcon(
    '<g transform="rotate(-30 8 9)"><ellipse cx="8" cy="9" rx="4.5" ry="6" fill="#6d4c41"/><path d="M8 3.5c-2 2.5 2 5 0 11" stroke="#d7ccc8" stroke-width="1.3" stroke-linecap="round" fill="none"/></g>' +
    '<g transform="rotate(35 16 15)"><ellipse cx="16" cy="15" rx="4.5" ry="6" fill="#8d6e63"/><path d="M16 9c-2 2.5 2 5 0 11" stroke="#efebe9" stroke-width="1.3" stroke-linecap="round" fill="none"/></g>'
  ),
  dried: wrapSubIcon(
    '<ellipse cx="8.5" cy="9" rx="5" ry="3.8" transform="rotate(-20 8.5 9)" fill="#ff8f00"/><ellipse cx="15.5" cy="14.5" rx="5" ry="3.8" transform="rotate(25 15.5 14.5)" fill="#8e24aa"/>' +
    '<path d="M5 8.5c2-1.5 5-1.5 7 0" stroke="#ffca28" stroke-width="1.2" stroke-linecap="round" fill="none"/><path d="M12.5 14c2-1 5-.5 6.5 1" stroke="#ce93d8" stroke-width="1.2" stroke-linecap="round" fill="none"/>'
  ),
  milk: wrapSubIcon(
    '<path d="M8 3h8l1 4v12.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5V7z" fill="#fff" stroke="#90a4ae" stroke-width="1.2"/>' +
    '<path d="M7 7h10l-1-4H8z" fill="#42a5f5"/><rect x="9" y="11" width="6" height="5" rx="1" fill="#42a5f5"/><circle cx="12" cy="13.5" r="1.2" fill="#fff"/>'
  ),
  juice: wrapSubIcon(
    '<path d="M6 8h12l-1.5 12.5a1.5 1.5 0 0 1-1.5 1.3H9a1.5 1.5 0 0 1-1.5-1.3z" fill="#ff9800"/><path d="M6 8h12l-.3 2.5H6.3z" fill="#ffb74d"/>' +
    '<path d="M13 8V3.5l3-1" stroke="#e53935" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="15.5" r="2.4" fill="#fff59d"/>'
  ),
  egg: wrapSubIcon(
    '<path d="M12 2.5c-4 0-7 6.5-7 11a7 7 0 0 0 14 0c0-4.5-3-11-7-11z" fill="#fff8e1" stroke="#ffb74d" stroke-width="1.3"/><path d="M8.5 14a3.5 3.5 0 0 0 2.5 3.2" stroke="#ffe0b2" stroke-width="1.5" stroke-linecap="round"/>'
  ),
  cheese: wrapSubIcon(
    '<path d="M2.5 10L14 4l7.5 4v10.5H2.5z" fill="#ffca28"/><path d="M2.5 10L14 4l7.5 4-11 5.5z" fill="#ffe082"/>' +
    '<circle cx="9" cy="16" r="1.6" fill="#f9a825"/><circle cx="15.5" cy="15" r="1.1" fill="#f9a825"/><circle cx="18.5" cy="12.5" r=".9" fill="#f9a825"/>'
  ),
  candy: wrapSubIcon(
    '<path d="M3 8l4 3-.5 2L3 16zM21 8l-4 3 .5 2L21 16z" fill="#f48fb1"/><circle cx="12" cy="12" r="5.5" fill="#e91e63"/>' +
    '<path d="M8.5 9.5c2-1.5 5-1.5 7 1M8 13c2.5-1 5.5-.5 8 1.5" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none"/>'
  ),
  icecream: wrapSubIcon(
    '<path d="M7 11h10l-5 11z" fill="#ffb74d"/><path d="M9.5 13.5l2 4.5M12.5 12.5l-1.5 4M14.5 14.5l-1.5 3.8" stroke="#e65100" stroke-width="1" stroke-linecap="round"/>' +
    '<circle cx="12" cy="8" r="4.5" fill="#f48fb1"/><circle cx="9" cy="10" r="3" fill="#ffe0b2"/><circle cx="15" cy="10" r="3" fill="#a5d6a7"/><circle cx="12" cy="3.5" r="1.2" fill="#e53935"/>'
  ),
  pizza: wrapSubIcon(
    '<path d="M12 22L3 6.5a18 18 0 0 1 18 0z" fill="#ffca28"/><path d="M3 6.5a18 18 0 0 1 18 0l-.8 1.4a16.4 16.4 0 0 0-16.4 0z" fill="#e0a030"/>' +
    '<circle cx="10" cy="10.5" r="1.8" fill="#e53935"/><circle cx="14.5" cy="12" r="1.6" fill="#e53935"/><circle cx="12" cy="16" r="1.4" fill="#e53935"/>'
  ),
  burger: wrapSubIcon(
    '<path d="M3.5 11a8.5 7 0 0 1 17 0z" fill="#f9a825"/><rect x="3" y="12" width="18" height="2.5" rx="1.2" fill="#6d4c41"/><path d="M3 14.5c2 2 3 .5 4.5 1.5s2.5-.5 4.5.5 3-.5 4.5-.5 2.5.5 4.5-1.5z" fill="#66bb6a"/>' +
    '<path d="M3.5 17h17a1 1 0 0 1 0 1 3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3 1 1 0 0 1 0-1z" fill="#ffb74d"/><circle cx="9" cy="8" r=".7" fill="#fff8e1"/><circle cx="13" cy="6.5" r=".7" fill="#fff8e1"/><circle cx="16" cy="8.5" r=".7" fill="#fff8e1"/>'
  ),
  beer: wrapSubIcon(
    '<path d="M16 8h2.5a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H16" stroke="#90a4ae" stroke-width="1.8" fill="none"/><path d="M5 8h11v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" fill="#ffb300"/>' +
    '<path d="M4.5 8.5a2.5 2.5 0 0 1 2-3.5 2.5 2.5 0 0 1 4-1 2.5 2.5 0 0 1 4.5 1.5 2 2 0 0 1 1.5 3z" fill="#fff"/><path d="M8.5 11.5v6M12 11.5v6" stroke="#ffe082" stroke-width="1.2" stroke-linecap="round"/>'
  ),
  wine: wrapSubIcon(
    '<path d="M7 3h10c.5 5-1 9-5 9s-5.5-4-5-9z" fill="#fff" stroke="#b0bec5" stroke-width="1.2"/><path d="M7.2 7h9.6c-.2 3.5-1.8 5-4.8 5s-4.6-1.5-4.8-5z" fill="#b71c1c"/>' +
    '<path d="M12 12v8M8 21h8" stroke="#78909c" stroke-width="1.8" stroke-linecap="round"/>'
  ),
  tea: wrapSubIcon(
    '<path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#66bb6a"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" stroke="#388e3c" stroke-width="1.8"/>' +
    '<rect x="3" y="19.5" width="14" height="1.8" rx=".9" fill="#c8e6c9"/><path d="M10 10V5M10 5h4v2.5l-1 .5h-3" stroke="#8d6e63" stroke-width="1.2" fill="#fff59d" stroke-linejoin="round"/>'
  ),
  cake: wrapSubIcon(
    '<rect x="4" y="11" width="16" height="9.5" rx="2" fill="#f8bbd0"/><path d="M4 13.5c2 2 3 .5 4 1.5s2.5-1 4 .5 3-1.5 4-.5 2.5 1 4-1v-2.5H4z" fill="#ec407a"/>' +
    '<rect x="11" y="6.5" width="2" height="4.5" fill="#42a5f5"/><path d="M12 3c-1.5 1.5-1 3 0 3.5 1-.5 1.5-2 0-3.5z" fill="#ff9800"/>'
  ),
  salad: wrapSubIcon(
    '<path d="M3 11h18a9 9 0 0 1-9 9 9 9 0 0 1-9-9z" fill="#fff" stroke="#b0bec5" stroke-width="1.2"/><path d="M5 11c0-3 2.5-5 4.5-4 1-2.5 4.5-2.5 5.5 0 2.5-1 4.5 1 4.5 4z" fill="#66bb6a"/>' +
    '<circle cx="9" cy="9.5" r="1.8" fill="#e53935"/><circle cx="14.5" cy="8.5" r="1.5" fill="#fdd835"/>'
  ),
  nuts: wrapSubIcon(
    '<ellipse cx="9" cy="13" rx="5.5" ry="7" transform="rotate(-25 9 13)" fill="#a1887f"/><path d="M5.5 8c3 2 4 6 3.5 10" stroke="#6d4c41" stroke-width="1.3" stroke-linecap="round" fill="none"/>' +
    '<ellipse cx="16.5" cy="9" rx="4" ry="5.5" transform="rotate(25 16.5 9)" fill="#d7a86e"/><path d="M16.5 4.5v9" stroke="#8d6e63" stroke-width="1.2" stroke-linecap="round"/>'
  ),
  soda: wrapSubIcon(
    '<path d="M7 7h10l-1.2 13a1.5 1.5 0 0 1-1.5 1.4H9.7a1.5 1.5 0 0 1-1.5-1.4z" fill="#e53935"/><rect x="6" y="5" width="12" height="2.5" rx="1.2" fill="#fff"/>' +
    '<path d="M13 5V2.5l3.5-1" stroke="#78909c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 12.5h8v3.5H8z" fill="#fff" opacity=".9"/><circle cx="10" cy="14" r=".8" fill="#e53935"/><circle cx="14" cy="14" r=".8" fill="#e53935"/>'
  ),
  carrot: wrapSubIcon(
    '<path d="M18 7L5 20.5a1 1 0 0 1-1.5-1.2L6 9.5A6 6 0 0 1 18 7z" fill="#fb8c00"/><path d="M8 12l2 .5M7 15.5l2.5.5M12 9l1.5 2" stroke="#e65100" stroke-width="1.2" stroke-linecap="round"/>' +
    '<path d="M17 7c0-2.5 1-4 3-4.5M17 7c1-2 3-2.5 4.5-2M17 7c2 0 3.5 1 4 3" stroke="#43a047" stroke-width="1.8" stroke-linecap="round"/>'
  ),
  banana: wrapSubIcon(
    '<path d="M4 6c0 9 5 15 16 14-1 1.5-4.5 3-8 2C6 20.5 2 14 4 6z" fill="#fdd835"/><path d="M4 6c1-1.5 2.5-2 3.5-1.5C7 12 11 17 20 18c0 1-.2 1.5-.5 2C9 21 3 14 4 6z" fill="#fbc02d"/><rect x="3" y="3.5" width="3.5" height="3" rx="1" fill="#6d4c41" transform="rotate(-20 4.7 5)"/>'
  ),
  cigarette: wrapSubIcon(
    '<rect x="2" y="14" width="14" height="4" rx="1" fill="#fff" stroke="#b0bec5" stroke-width="1"/><rect x="16" y="14" width="5" height="4" rx="1" fill="#ff8f00"/>' +
    '<path d="M14 11c0-2 2-2 2-4s-1-2-1-3.5M18 11c0-2 2-2 2-4" stroke="#b0bec5" stroke-width="1.4" stroke-linecap="round" fill="none"/>'
  ),
  car: wrapSubIcon(
    '<path d="M3 16v-3l2.5-5h13L21 13v3z" fill="#ef5350"/><path d="M7 9h10l1.5 3.5h-13z" fill="#e3f2fd"/><rect x="2.5" y="14" width="19" height="4" rx="1.5" fill="#d32f2f"/>' +
    '<circle cx="7.5" cy="18.5" r="2.2" fill="#37474f"/><circle cx="16.5" cy="18.5" r="2.2" fill="#37474f"/><circle cx="7.5" cy="18.5" r=".8" fill="#cfd8dc"/><circle cx="16.5" cy="18.5" r=".8" fill="#cfd8dc"/>'
  ),
  scissors: wrapSubIcon(
    '<path d="M8 8l12 10M8 16L20 6" stroke="#90a4ae" stroke-width="2" stroke-linecap="round"/><circle cx="6" cy="7" r="3" fill="none" stroke="#e53935" stroke-width="2"/><circle cx="6" cy="17" r="3" fill="none" stroke="#e53935" stroke-width="2"/>'
  ),
  tag: wrapSubIcon(
    '<path d="M3 12.5V4.5A1.5 1.5 0 0 1 4.5 3h8l8.5 8.5a1.5 1.5 0 0 1 0 2.1l-7.4 7.4a1.5 1.5 0 0 1-2.1 0z" fill="#26a69a"/><circle cx="8" cy="8" r="1.8" fill="#fff"/>'
  )
});

SUBCATEGORY_ICON_OPTIONS.push(
  { key: 'water', label: 'Вода' },
  { key: 'energy', label: 'Енергетики' },
  { key: 'yogurt', label: 'Йогурт' },
  { key: 'beans', label: 'Кава (зерна)' },
  { key: 'dried', label: 'Сухофрукти' },
  { key: 'milk', label: 'Молоко' },
  { key: 'juice', label: 'Сік' },
  { key: 'egg', label: 'Яйця' },
  { key: 'cheese', label: 'Сир' },
  { key: 'candy', label: 'Цукерки' },
  { key: 'icecream', label: 'Морозиво' },
  { key: 'pizza', label: 'Піца' },
  { key: 'burger', label: 'Фастфуд' },
  { key: 'beer', label: 'Пиво' },
  { key: 'wine', label: 'Вино' },
  { key: 'tea', label: 'Чай' },
  { key: 'cake', label: 'Десерти' },
  { key: 'salad', label: 'Салат' },
  { key: 'nuts', label: 'Горіхи' },
  { key: 'soda', label: 'Газована вода' },
  { key: 'carrot', label: 'Овочі' },
  { key: 'banana', label: 'Банан' },
  { key: 'cigarette', label: 'Сигарети' },
  { key: 'car', label: 'Авто' },
  { key: 'scissors', label: 'Перукарня' },
  { key: 'tag', label: 'Інше' }
);
