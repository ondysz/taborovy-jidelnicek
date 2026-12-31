# Táborový jídelníček

Offline webová aplikace (PWA) pro plánování jídel, hlídání alergií a nákup na tábor.

## Spuštění

```powershell
npm install
npm run dev      # vývoj, http://localhost:5173
npm test         # testy výpočtů
npm run build    # produkční verze do dist/
npm run preview  # vyzkoušení produkční verze včetně offline režimu
```

Každý push do větve `main` projde testy a nasadí se na GitHub Pages ([deploy.yml](.github/workflows/deploy.yml)). Na telefon se aplikace instaluje z nabídky prohlížeče na nasazené adrese.

Přejmenování repozitáře vyžaduje změnit `base` ve [vite.config.ts](vite.config.ts).

## Datový model

Celý stav je jeden JSON objekt `AppState`, viz [src/types.ts](src/types.ts). Ukládá se do IndexedDB a stejný formát má i záloha.

| Typ | Co drží |
| --- | --- |
| `Day` | jeden den, pro každý z pěti chodů seznam `PlannedMeal` |
| `Party` | skupina, která v daný den jí zvlášť (výlet): počty lidí a jmenovitě strávníci s omezením |
| `PlannedMeal` | odkaz na recept, pro koho je (všichni, v táboře, skupina) a náhrady platné jen pro toto jídlo |
| `Substitution` | strávník + původní surovina → náhrada (nebo vynechat) a poměr množství |
| `Recipe` | suroviny s množstvím na 1 standardní porci |
| `Ingredient` | jednotka, kategorie nákupu, alergeny, doporučené náhrady |
| `Diner` | jméno, velikost porce, omezení se závažností a poznámkou |
| `Group` | počet lidí bez omezení a koeficient porce |

## Pravidla výpočtu

- Porce = součet (počet × koeficient) skupin + každý strávník ze seznamu omezení navíc.
- Jídlo pro skupinu se počítá jen pro její lidi a hlídá jen jejich alergie. Kdo není v žádné skupině, je „v táboře“.
- Strávník s náhradou se odečte od původní suroviny a přičte k náhradní.
- Dokud náhrada chybí, počítá se strávník do původní suroviny a varování svítí i v nákupu.
- Náhrada, která sama obsahuje strávníkův alergen, varování nezruší.
- Nákup se zaokrouhluje nahoru až po sečtení všech dnů.
- Odškrtnutí si pamatuje koupené množství. Když potřeba vzroste, položka ukáže, kolik dokoupit.
- Každý rozsah dnů má vlastní odškrtávání.

## Obrazovky

| Obrazovka | Soubor |
| --- | --- |
| Jídelníček, přetahování | [src/screens/PlanScreen.tsx](src/screens/PlanScreen.tsx) |
| Detail jídla, náhrady, suroviny | [src/components/MealDialog.tsx](src/components/MealDialog.tsx) |
| Rozdělení dne na skupiny | [src/components/DayPartiesDialog.tsx](src/components/DayPartiesDialog.tsx) |
| Strávníci a porce | [src/screens/DinersScreen.tsx](src/screens/DinersScreen.tsx) |
| Recepty a suroviny | [src/screens/RecipesScreen.tsx](src/screens/RecipesScreen.tsx) |
| Nákup, tisk, CSV | [src/screens/ShoppingScreen.tsx](src/screens/ShoppingScreen.tsx) |

Výpočty jsou v [src/lib/calc.ts](src/lib/calc.ts), úpravy plánu v [src/lib/plan.ts](src/lib/plan.ts).

## Omezení prototypu

- Data jsou jen v jednom zařízení, bez synchronizace. Přenos jde přes zálohu (ikony v záhlaví).
- Aplikace hlídá jen alergeny zadané u surovin. Složení na obalech je potřeba kontrolovat.
