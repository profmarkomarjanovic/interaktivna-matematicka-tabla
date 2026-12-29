export type ScriptType = 'cyrl' | 'latn';

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  creatorCredit: string;
  architectCredit: string;
  scriptLabel: string;
  cyrl: string;
  latn: string;
  // Tools
  tools: string;
  select: string;
  pan: string;
  pen: string;
  eraser: string;
  point: string;
  pointModeLetter: string;
  pointModeIndexedSeq: string;
  pointModeIndexedFixed: string;
  pointBaseLetter: string;
  pointIndex: string;
  pointNext: string;
  segment: string;
  ray: string;
  line: string;
  arrow: string;
  arrowStart: string;
  arrowEnd: string;
  arrowSwap: string;
  arrowStyleNone: string;
  arrowStyleTriangle: string;
  arrowStyleOpen: string;
  arrowStyleDot: string;
  arrowStyleBar: string;
  arrowStyleDiamond: string;
  vectorLabelToggle: string;
  vectorNext: string;
  vectorName: string;
  vectorIndex: string;
  angleTool: string;
  circle: string;
  ellipse: string;
  rectangle: string;
  polygon: string;
  polygonFreehand: string;
  polygonRegular: string;
  polygonSides: string;
  fillShape: string;
  dimension: string;
  text: string;
  katex: string;
  convertToFormula: string;
  recognizingFormula: string;
  duplicate: string;
  bringToFront: string;
  sendToBack: string;
  shortcutsTitle: string;
  // Instruments
  instruments: string;
  ruler: string;
  triangle45: string;
  triangle90: string;
  compass: string;
  protractor: string;
  // Backgrounds
  background: string;
  bgWhite: string;
  bgMillimeter: string;
  bgGrid5mm: string;
  bgGrid1cm: string;
  bgDots: string;
  bgCoordinate: string;
  // Actions
  undo: string;
  redo: string;
  clearBoard: string;
  clearConfirm: string;
  deleteSelected: string;
  exportPng: string;
  exportSvg: string;
  exportJson: string;
  importJson: string;
  fitToScreen: string;
  zoomIn: string;
  zoomOut: string;
  // Presentation & Settings
  presentationMode: string;
  exitPresentation: string;
  showCoords: string;
  snapEnabled: string;
  snapGrid: string;
  snapNodes: string;
  palmRejection: string;
  xenxPenMode: string;
  xenxPenHint: string;
  penTabletSettings: string;
  penTabletHint: string;
  dashedLine: string;
  showMeasure: string;
  showEndpoints: string;
  showPointNames: string;
  pointNames: string;
  extendStartRay: string;
  extendEndRay: string;
  makeFullLine: string;
  mergeSegments: string;
  splitSegments: string;
  tickMarks: string;
  // Pen options
  color: string;
  thickness: string;
  eraserSize: string;
  smoothing: string;
  // Pages
  pages: string;
  page: string;
  addPage: string;
  deletePage: string;
  // Construction steps
  stepsTitle: string;
  recordSteps: string;
  playSteps: string;
  pauseSteps: string;
  prevStep: string;
  nextStep: string;
  resetSteps: string;
  noSteps: string;
  stepOf: string;
  // Instrument controls
  angle: string;
  length: string;
  radius: string;
  lockLength: string;
  unlockLength: string;
  transferRadius: string;
  drawArc: string;
  drawFullCircle: string;
  drawAngle: string;
  resetInstrument: string;
  snapToRuler: string;
  // Applets
  applets: string;
  appletHub: string;
  openFloating: string;
  openSplit: string;
  openEmbed: string;
  sendToBoard: string;
  closeApplet: string;
  applet3dTitle: string;
  applet3dDesc: string;
  appletFuncTitle: string;
  appletFuncDesc: string;
  // Modals / Prompts
  enterText: string;
  enterLatex: string;
  latexHint: string;
  cancel: string;
  confirm: string;
  aboutApp: string;
  savedLocally: string;
  // Clipboard & Background removal
  pasteFromClipboard: string;
  pasteEmpty: string;
  pasteImageAdded: string;
  pasteFormulaAdded: string;
  pasteTextAdded: string;
  removeBackground: string;
  bgRemovalTitle: string;
  bgColorToRemove: string;
  bgPickFromImage: string;
  bgTolerance: string;
  bgModeGlobal: string;
  bgModeEdges: string;
  bgApply: string;
  bgRestoreOriginal: string;
  bgAutoDetect: string;
  // Units
  cm: string;
  deg: string;
}

export const translations: Record<ScriptType, Translations> = {
  cyrl: {
    appTitle: 'Интерактивна математичка табла',
    appSubtitle: 'Дигитална учионица за геометрију и математику',
    creatorCredit: 'Креатор: Марко Марјановић',
    architectCredit: '— Architected by Marko Marjanović, M.Sc. Inf.',
    scriptLabel: 'Писмо',
    cyrl: 'Ћирилица',
    latn: 'Латиница',
    tools: 'Алати',
    select: 'Избор (Alt+V / Esc)',
    pan: 'Рука / Померање (Alt+H / Space)',
    pen: 'Оловка (Alt+P)',
    eraser: 'Гумица (Alt+E)',
    point: 'Тачка (Alt+D)',
    pointModeLetter: 'Слова (A, B, C)',
    pointModeIndexedSeq: 'Са индексом (A₁, A₂)',
    pointModeIndexedFixed: 'Исти индекс (A₁, B₁)',
    pointBaseLetter: 'Слово',
    pointIndex: 'Индекс',
    pointNext: 'Следећа',
    segment: 'Дуж (Alt+L)',
    ray: 'Полуправа',
    line: 'Права',
    arrow: 'Стрелица (Alt+A)',
    arrowStart: 'Почетна',
    arrowEnd: 'Крајња',
    arrowSwap: 'Замени смер',
    arrowStyleNone: 'Без врха',
    arrowStyleTriangle: 'Пуна стрелица',
    arrowStyleOpen: 'Отворена стрелица',
    arrowStyleDot: 'Тачка',
    arrowStyleBar: 'Цртица',
    arrowStyleDiamond: 'Ромб',
    vectorLabelToggle: 'Ознака вектора',
    vectorNext: 'Следећи',
    vectorName: 'Ознака вектора',
    vectorIndex: 'Индекс вектора',
    angleTool: 'Угао / Лук',
    circle: 'Кружница (Alt+C)',
    ellipse: 'Елипса',
    rectangle: 'Правоугаоник (Alt+R)',
    polygon: 'Многоугао (Alt+G)',
    polygonFreehand: 'Темена',
    polygonRegular: 'Правилан',
    polygonSides: 'Страница',
    fillShape: 'Испуна',
    dimension: 'Кота (мера)',
    text: 'Текст (Alt+T)',
    katex: 'Формула Σ (Alt+M)',
    convertToFormula: 'Претвори у формулу (Σ)',
    recognizingFormula: 'Препознајем формулу...',
    duplicate: 'Дуплирај',
    bringToFront: 'На врх',
    sendToBack: 'На дно',
    shortcutsTitle: 'Пречице на тастатури',
    instruments: 'Прибор',
    ruler: 'Лењир',
    triangle45: 'Троугао 45°',
    triangle90: 'Троугао 30°/60°',
    compass: 'Шестар',
    protractor: 'Угломер',
    background: 'Подлога',
    bgWhite: 'Чиста бела',
    bgMillimeter: 'Милиметарски папир',
    bgGrid5mm: 'Квадратна мрежа 5 mm',
    bgGrid1cm: 'Квадратна мрежа 1 cm',
    bgDots: 'Тачкаста мрежа',
    bgCoordinate: 'Координатни систем',
    undo: 'Опозови',
    redo: 'Понови',
    clearBoard: 'Очисти таблу',
    clearConfirm: 'Да ли сте сигурни да желите да очистите целу страницу табле?',
    deleteSelected: 'Обриши изабрано',
    exportPng: 'Извези PNG',
    exportSvg: 'Извези SVG',
    exportJson: 'Сачувај JSON',
    importJson: 'Учитај JSON',
    fitToScreen: 'Прилагоди екрану',
    zoomIn: 'Увећај',
    zoomOut: 'Умањи',
    presentationMode: 'Режим учионице',
    exitPresentation: 'Изађи из презентације',
    showCoords: 'Прикажи координате',
    snapEnabled: 'Магнетизам (Snap)',
    snapGrid: 'На мрежу',
    snapNodes: 'На чворове и пресеке',
    palmRejection: 'Само оловка (игнориши длан)',
    xenxPenMode: 'Xenx-Tech оловка активна',
    xenxPenHint: 'Подршка за притисак, нагиб и дугме на оловци',
    penTabletSettings: 'Табла и оловка',
    penTabletHint: 'Подешавање притиска, криве, стабилизатора, дугмади оловке и WebHID дијагностике',
    dashedLine: 'Испрекидана линија',
    showMeasure: 'Прикажи меру',
    showEndpoints: 'Прикажи тачке',
    showPointNames: 'Имена тачака',
    pointNames: 'Имена тачака (нпр. A, B, C ili A_1)',
    extendStartRay: 'Полуправа (почетак)',
    extendEndRay: 'Полуправа (крај)',
    makeFullLine: 'Права (обе стране)',
    mergeSegments: 'Споји дужи',
    splitSegments: 'Раздвоји дужи',
    tickMarks: 'Ознаке једнакости',
    color: 'Боја',
    thickness: 'Дебљина',
    eraserSize: 'Величина гумице',
    smoothing: 'Заглађивање',
    pages: 'Странице',
    page: 'Страна',
    addPage: 'Нова страна',
    deletePage: 'Обриши страну',
    stepsTitle: 'Кораци конструкције',
    recordSteps: 'Снимај кораке',
    playSteps: 'Пусти',
    pauseSteps: 'Пауза',
    prevStep: 'Претходни',
    nextStep: 'Следећи',
    resetSteps: 'Од почетка',
    noSteps: 'Нема забележених корака. Укључите снимање и цртајте на табли.',
    stepOf: 'Корак',
    angle: 'Угао',
    length: 'Дужина',
    radius: 'Полупречник',
    lockLength: 'Закључај дужину',
    unlockLength: 'Откључај дужину',
    transferRadius: 'Пренеси са дужи',
    drawArc: 'Опиши лук',
    drawFullCircle: 'Пун круг',
    drawAngle: 'Означи угао',
    resetInstrument: 'Врати на почетак',
    snapToRuler: 'Прислони уз лењир',
    applets: 'Аплети',
    appletHub: 'Центар аплета',
    openFloating: 'Плутајући прозор',
    openSplit: 'Подељени екран',
    openEmbed: 'Уграђена страна',
    sendToBoard: 'Пошаљи на таблу',
    closeApplet: 'Затвори аплет',
    applet3dTitle: '3D Геометрија (Three.js)',
    applet3dDesc: 'Интерактивни приказ просторних тела, мрежа и пресека у 3D простору.',
    appletFuncTitle: 'Функције и калкулатор',
    appletFuncDesc: 'Цртање графика функција, табеле вредности и школски калкулатор.',
    enterText: 'Унесите текст напомене:',
    enterLatex: 'Унесите математички израз (LaTeX):',
    latexHint: 'Користите српску нотацију: \\cdot за множење, : за дељење, зарез за децимале.',
    cancel: 'Откажи',
    confirm: 'Потврди',
    aboutApp: 'О апликацији',
    savedLocally: 'Аутоматски сачувано',
    pasteFromClipboard: 'Налепи са клипборда (Ctrl+V)',
    pasteEmpty: 'Клипборд је празан или формат није подржан',
    pasteImageAdded: 'Слика налепљена на таблу',
    pasteFormulaAdded: 'Формула препозната и налепљена',
    pasteTextAdded: 'Текст налепљен на таблу',
    removeBackground: 'Уклони позадину',
    bgRemovalTitle: 'Уклањање позадине слике',
    bgColorToRemove: 'Боја позадине за брисање',
    bgPickFromImage: 'Кликните на слику да изаберете боју (пипета)',
    bgTolerance: 'Толеранција сличности',
    bgModeGlobal: 'Свуда исте боје',
    bgModeEdges: 'Само спољашња позадина',
    bgApply: 'Примени',
    bgRestoreOriginal: 'Врати оригинал',
    bgAutoDetect: 'Аутоматски препознај',
    cm: 'cm',
    deg: '°',
  },
  latn: {
    appTitle: 'Interaktivna matematička tabla',
    appSubtitle: 'Digitalna učionica za geometriju i matematiku',
    creatorCredit: 'Kreator: Marko Marjanović',
    architectCredit: '— Architected by Marko Marjanović, M.Sc. Inf.',
    scriptLabel: 'Pismo',
    cyrl: 'Ćirilica',
    latn: 'Latinica',
    tools: 'Alati',
    select: 'Izbor (Alt+V / Esc)',
    pan: 'Ruka / Pomeranje (Alt+H / Space)',
    pen: 'Olovka (Alt+P)',
    eraser: 'Gumica (Alt+E)',
    point: 'Tačka (Alt+D)',
    pointModeLetter: 'Slova (A, B, C)',
    pointModeIndexedSeq: 'Sa indeksom (A₁, A₂)',
    pointModeIndexedFixed: 'Isti indeks (A₁, B₁)',
    pointBaseLetter: 'Slovo',
    pointIndex: 'Indeks',
    pointNext: 'Sledeća',
    segment: 'Duž (Alt+L)',
    ray: 'Poluprava',
    line: 'Prava',
    arrow: 'Strelica (Alt+A)',
    arrowStart: 'Početna',
    arrowEnd: 'Krajnja',
    arrowSwap: 'Zameni smer',
    arrowStyleNone: 'Bez vrha',
    arrowStyleTriangle: 'Puna strelica',
    arrowStyleOpen: 'Otvorena strelica',
    arrowStyleDot: 'Tačka',
    arrowStyleBar: 'Crtica',
    arrowStyleDiamond: 'Romb',
    vectorLabelToggle: 'Oznaka vektora',
    vectorNext: 'Sledeći',
    vectorName: 'Oznaka vektora',
    vectorIndex: 'Indeks vektora',
    angleTool: 'Ugao / Luk',
    circle: 'Kružnica (Alt+C)',
    ellipse: 'Elipsa',
    rectangle: 'Pravougaonik (Alt+R)',
    polygon: 'Mnogougao (Alt+G)',
    polygonFreehand: 'Temena',
    polygonRegular: 'Pravilan',
    polygonSides: 'Stranica',
    fillShape: 'Ispuna',
    dimension: 'Kota (mera)',
    text: 'Tekst (Alt+T)',
    katex: 'Formula Σ (Alt+M)',
    convertToFormula: 'Pretvori u formulu (Σ)',
    recognizingFormula: 'Prepoznajem formulu...',
    duplicate: 'Dupliraj',
    bringToFront: 'Na vrh',
    sendToBack: 'Na dno',
    shortcutsTitle: 'Prečice na tastaturi',
    instruments: 'Pribor',
    ruler: 'Lenjir',
    triangle45: 'Trougao 45°',
    triangle90: 'Trougao 30°/60°',
    compass: 'Šestar',
    protractor: 'Uglomer',
    background: 'Podloga',
    bgWhite: 'Čista bela',
    bgMillimeter: 'Milimetarski papir',
    bgGrid5mm: 'Kvadratna mreža 5 mm',
    bgGrid1cm: 'Kvadratna mreža 1 cm',
    bgDots: 'Tačkasta mreža',
    bgCoordinate: 'Koordinatni sistem',
    undo: 'Opozovi',
    redo: 'Ponovi',
    clearBoard: 'Očisti tablu',
    clearConfirm: 'Da li ste sigurni da želite da očistite celu stranicu table?',
    deleteSelected: 'Obriši izabrano',
    exportPng: 'Izvezi PNG',
    exportSvg: 'Izvezi SVG',
    exportJson: 'Sačuvaj JSON',
    importJson: 'Učitaj JSON',
    fitToScreen: 'Prilagodi ekranu',
    zoomIn: 'Uvećaj',
    zoomOut: 'Umanji',
    presentationMode: 'Režim učionice',
    exitPresentation: 'Izađi iz prezentacije',
    showCoords: 'Prikaži koordinate',
    snapEnabled: 'Magnetizam (Snap)',
    snapGrid: 'Na mrežu',
    snapNodes: 'Na čvorove i preseke',
    palmRejection: 'Samo olovka (ignoriši dlan)',
    xenxPenMode: 'Xenx-Tech olovka aktivna',
    xenxPenHint: 'Podrška za pritisak, nagib i dugme na olovci',
    penTabletSettings: 'Tabla i olovka',
    penTabletHint: 'Podešavanje pritiska, krive, stabilizatora, dugmadi olovke i WebHID dijagnostike',
    dashedLine: 'Isprekidana linija',
    showMeasure: 'Prikaži meru',
    showEndpoints: 'Prikaži tačke',
    showPointNames: 'Imena tačaka',
    pointNames: 'Imena tačaka (npr. A, B, C ili A_1)',
    extendStartRay: 'Poluprava (početak)',
    extendEndRay: 'Poluprava (kraj)',
    makeFullLine: 'Prava (obe strane)',
    mergeSegments: 'Spoji duži',
    splitSegments: 'Razdvoji duži',
    tickMarks: 'Oznake jednakosti',
    color: 'Boja',
    thickness: 'Debljina',
    eraserSize: 'Veličina gumice',
    smoothing: 'Zaglađivanje',
    pages: 'Stranice',
    page: 'Strana',
    addPage: 'Nova strana',
    deletePage: 'Obriši stranu',
    stepsTitle: 'Koraci konstrukcije',
    recordSteps: 'Snimaj korake',
    playSteps: 'Pusti',
    pauseSteps: 'Pauza',
    prevStep: 'Prethodni',
    nextStep: 'Sledeći',
    resetSteps: 'Od početka',
    noSteps: 'Nema zabeleženih koraka. Uključite snimanje i crtajte na tabli.',
    stepOf: 'Korak',
    angle: 'Ugao',
    length: 'Dužina',
    radius: 'Poluprečnik',
    lockLength: 'Zaključaj dužinu',
    unlockLength: 'Otključaj dužinu',
    transferRadius: 'Prenesi sa duži',
    drawArc: 'Opiši luk',
    drawFullCircle: 'Pun krug',
    drawAngle: 'Označi ugao',
    resetInstrument: 'Vrati na početak',
    snapToRuler: 'Prisloni uz lenjir',
    applets: 'Apleti',
    appletHub: 'Centar apleta',
    openFloating: 'Plutajući prozor',
    openSplit: 'Podeljeni ekran',
    openEmbed: 'Ugrađena strana',
    sendToBoard: 'Pošalji na tablu',
    closeApplet: 'Zatvori aplet',
    applet3dTitle: '3D Geometrija (Three.js)',
    applet3dDesc: 'Interaktivni prikaz prostornih tela, mreža i preseka u 3D prostoru.',
    appletFuncTitle: 'Funkcije i kalkulator',
    appletFuncDesc: 'Crtanje grafika funkcija, tabele vrednosti i školski kalkulator.',
    enterText: 'Unesite tekst napomene:',
    enterLatex: 'Unesite matematički izraz (LaTeX):',
    latexHint: 'Koristite srpsku notaciju: \\cdot za množenje, : za deljenje, zarez za decimale.',
    cancel: 'Otkaži',
    confirm: 'Potvrdi',
    aboutApp: 'O aplikaciji',
    savedLocally: 'Automatski sačuvano',
    pasteFromClipboard: 'Nalepi sa klipborda (Ctrl+V)',
    pasteEmpty: 'Klipbord je prazan ili format nije podržan',
    pasteImageAdded: 'Slika nalepljena na tablu',
    pasteFormulaAdded: 'Formula prepoznata i nalepljena',
    pasteTextAdded: 'Tekst nalepljen na tablu',
    removeBackground: 'Ukloni pozadinu',
    bgRemovalTitle: 'Uklanjanje pozadine slike',
    bgColorToRemove: 'Boja pozadine za brisanje',
    bgPickFromImage: 'Kliknite na sliku da izaberete boju (pipeta)',
    bgTolerance: 'Tolerancija sličnosti',
    bgModeGlobal: 'Svuda iste boje',
    bgModeEdges: 'Samo spoljašnja pozadina',
    bgApply: 'Primeni',
    bgRestoreOriginal: 'Vrati original',
    bgAutoDetect: 'Automatski prepoznaj',
    cm: 'cm',
    deg: '°',
  },
};

/** Formats a number using Serbian decimal comma convention. */
export function formatSrNumber(value: number, decimals = 1): string {
  const fixed = value.toFixed(decimals);
  return fixed.replace('.', ',');
}
