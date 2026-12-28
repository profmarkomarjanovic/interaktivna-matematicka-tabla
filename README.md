# Интерактивна математичка табла (Interaktivna matematička tabla)

Веб апликација за наставу математике и геометрије уживо, са реалистичним геометријским прибором, подршком за графичке табле и оловке (**Xenx-Tech** / Wacom / Pointer Events) и модуларном архитектуром за додавање аплета.

## Локално покретање

```bash
npm install
npm run dev
```

Продукцијски build и провера типова:

```bash
npm run lint
npm run build
```

## Структура пројекта

- `src/board/` — бескрајно платно, геометријски енџин, магнетизам (snap), рендер и извоз (PNG, SVG, JSON)
- `src/tools/` — физички прибор (лењир, троуглови 45° и 30°/60°, шестар, угломер), KaTeX формуле
- `src/applets/` — модуларни регистар аплета (`AppletDefinition`) и демо аплети (`3D Геометрија`, `Функције и калкулатор`)
- `src/i18n/` — локализација за српски језик (ћирилица и латиница — екавица) и српска математичка нотација

## Додавање новог аплета

1. Креирајте React компоненту у `src/applets/` која прихвата `AppletProps` (`bridge`, `script`, `t`).
2. За слање слике, формуле или текста на таблу користите `bridge.sendImageToBoard(...)`, `bridge.sendFormulaToBoard(...)` или `bridge.sendTextToBoard(...)`.
3. Региструјте аплет у `src/applets/registry.ts` додавањем новог објекта у `APPLET_REGISTRY`.

## Deploy на Vercel (GitHub + Vercel)

1. Пошаљите пројекат на GitHub репозиторијум.
2. На [Vercel](https://vercel.com) изаберите **Add New Project** и увезите GitHub репозиторијум.
3. Vercel аутоматски препознаје **Vite** (`npm run build`, излазни директоријум `dist`).
4. Фајл `vercel.json` већ садржи SPA rewrite правило за све руте.

---

Креатор: Марко Марјановић  
— Architected by Marko Marjanović, M.Sc. Inf.
