import { normalize } from '../lib/format';
import type { AllergenId, CategoryId, Ingredient, Unit } from '../types';

type Entry = [pattern: RegExp, name: string, category: CategoryId, unit: Unit, allergens?: AllergenId[], substitutes?: string[], unchecked?: boolean];
const MILK: AllergenId[] = ['laktoza', 'mleko'];

/**
 * Známé suroviny. Sjednocují různé zápisy z receptů („okurek“, „okurky“) a doplňují
 * alergeny, které v receptech nejsou. Rozhoduje první shoda, konkrétní názvy jsou proto dřív.
 * Vzory se porovnávají s názvem bez diakritiky. `unchecked` = složení se liší podle výrobce.
 */
const ENTRIES: Entry[] = [
  // Náhrady
  [/^(bzl|bezlep\S*) .*krup|krup\S* bezlep/, 'Krupička bezlepková', 'bezlepek', 'g'],
  [/^(bzl|bezlep\S*) .*(chleb|chleba)|chleb bezlep/, 'Chléb bezlepkový', 'bezlepek', 'ks'],
  [/(bzl|bezlep\S*).*mouk|mouk\S* (na zahusteni )?bezlep/, 'Mouka bezlepková', 'bezlepek', 'g'],
  [/(bzl|bezlep\S*).*(pecivo|rohlik|housk)|(pecivo|rohlik\S*|housk\S*) bezlep/, 'Pečivo bezlepkové', 'bezlepek', 'ks'],
  [/(bzl|bezlep\S*).*testovin|testovin\S* bezlep/, 'Těstoviny bezlepkové', 'bezlepek', 'g'],
  [/(bzl|bezlep\S*).*(nok|gnocc)|(nok|gnocc)\S* bezlep/, 'Noky bezlepkové', 'bezlepek', 'g'],
  [/(bzl|bezlep\S*).*vlock|vlock\S* bezlep/, 'Ovesné vločky bezlepkové', 'bezlepek', 'g'],
  [/(bzl|bezlep\S*).*tortil|tortil\S* bezlep/, 'Tortilly bezlepkové', 'bezlepek', 'ks'],
  [/(bzl|bezlep\S*).*(susenk|piskot)|(susenk|piskot)\S* bezlep/, 'Sušenky bezlepkové', 'bezlepek', 'g'],
  [/ryzov\S* chleb/, 'Rýžové chlebíčky', 'bezlepek', 'bal'],
  [/kukuricn\S* chleb/, 'Kukuřičné chlebíčky', 'bezlepek', 'bal'],
  [/lipanek/, 'Lipánek bez laktózy', 'mlecne', 'ks', ['mleko']],
  [/vegan\S* jogurt/, 'Jogurt veganský', 'mlecne', 'kelímek', ['soja']],
  [/bezlak\S* mlek|mlek\S* bezlak/, 'Mléko bezlaktózové', 'mlecne', 'ml', ['mleko']],
  [/bezlak\S* smetan|smetan\S* bezlak/, 'Smetana bezlaktózová', 'mlecne', 'ml', ['mleko']],
  [/bezlak\S* jogurt|jogurt\S* bezlak/, 'Jogurt bezlaktózový', 'mlecne', 'kelímek', ['mleko']],
  [/bezlak\S* (syr|balkan|niv|gervais|lucin|cot)|syr\S* bezlak/, 'Sýr bezlaktózový', 'mlecne', 'g', ['mleko']],
  [/bezlak\S* tvaroh|tvaroh\S* bezlak/, 'Tvaroh bezlaktózový', 'mlecne', 'g', ['mleko']],
  [/margarin|\brama\b/, 'Margarín rostlinný', 'mlecne', 'g', [], [], true],

  // Koření, u kterého by jinak rozhodla surovina v názvu
  [/koreni na amer/, 'Koření na americké brambory', 'koreni', 'sáček', [], [], true],
  [/(koreni na )?gyros/, 'Koření na gyros', 'koreni', 'sáček', [], [], true],
  [/muskatov\S* kvet/, 'Muškátový květ', 'koreni', 'sáček'],
  [/muskatov\S* o/, 'Muškátový oříšek', 'koreni', 'ČL'],
  [/mlet\S* zazvor|zazvor mlet/, 'Zázvor mletý', 'koreni', 'ČL'],
  [/paliv\S* paprik|paprik\S* paliv/, 'Paprika pálivá mletá', 'koreni', 'ČL'],
  [/sladk\S* paprik|paprik\S* sladk/, 'Paprika sladká mletá', 'koreni', 'g'],
  [/uzen\S* paprik/, 'Paprika uzená mletá', 'koreni', 'ČL'],
  [/susen\S* petrz|petrz\S* susen/, 'Petržel sušená', 'koreni', 'PL'],
  [/rimsk\S* kmin/, 'Římský kmín mletý', 'koreni', 'ČL'],
  [/mlet\S* kmin/, 'Kmín mletý', 'koreni', 'ČL'],
  [/kmin/, 'Kmín', 'koreni', 'sáček'],
  [/cel\S* skoric/, 'Skořice celá', 'koreni', 'ks'],
  [/skoric/, 'Skořice mletá', 'koreni', 'sáček'],
  [/kari|curry/, 'Kari', 'koreni', 'sáček', ['horcice', 'celer'], [], true],
  [/kurkum/, 'Kurkuma', 'koreni', 'ČL'],
  [/garam/, 'Garam masala', 'koreni', 'PL', [], [], true],
  [/oregan/, 'Oregano', 'koreni', 'sáček'],
  [/tymian/, 'Tymián', 'koreni', 'sáček'],
  [/majorank/, 'Majoránka', 'koreni', 'PL'],
  [/badyan/, 'Badyán', 'koreni', 'ks'],
  [/nove koreni/, 'Nové koření', 'koreni', 'sáček'],
  [/bobk/, 'Bobkový list', 'koreni', 'sáček'],
  [/cerstv\S* bazalk/, 'Bazalka čerstvá', 'zelenina', 'svazek'],
  [/bazalk/, 'Bazalka sušená', 'koreni', 'sáček'],
  [/cel\S* pepr|pepr\S* cel/, 'Pepř celý', 'koreni', 'sáček'],
  [/^pepr/, 'Pepř', 'koreni', 'sáček'],
  [/^(sul|soli)\b/, 'Sůl', 'koreni', 'g'],
  [/kurec\S* (vyvar|bujon)/, 'Kuřecí vývar', 'koreni', 'ml', ['celer'], [], true],
  [/hovez\S* (vyvar|bujon)/, 'Hovězí vývar', 'koreni', 'ml', ['celer'], [], true],
  [/zelenin\S* (vyvar|bujon)/, 'Zeleninový vývar', 'koreni', 'ml', ['celer'], [], true],
  [/vyvar|bujon/, 'Vývar', 'koreni', 'ml', ['celer'], [], true],
  [/vanilkov\S* cukr/, 'Cukr vanilkový', 'koreni', 'sáček'],
  [/cukr\S* mouck/, 'Cukr moučka', 'koreni', 'g'],
  [/^cukr|\/cukr/, 'Cukr krupice', 'koreni', 'g'],

  // Konzervy a sklinky
  [/susen\S* rajc.*olej|olej\S* ze susen/, 'Sušená rajčata v oleji', 'konzervy', 'g'],
  [/(kraj|sekan)\S* rajc/, 'Krájená rajčata v konzervě', 'konzervy', 'g'],
  [/protlak/, 'Rajčatový protlak', 'konzervy', 'g'],
  [/passat/, 'Passata', 'konzervy', 'ml'],
  [/rajcat\S* omack|omack\S* na testovin/, 'Rajčatová omáčka', 'konzervy', 'ml', [], [], true],
  [/fazole.*rajcat|rajcat\S* nalev/, 'Fazole v rajčatech', 'konzervy', 'g'],
  [/^fazole/, 'Fazole ve slaném nálevu', 'konzervy', 'konzerva'],
  [/kukuric/, 'Kukuřice v konzervě', 'konzervy', 'konzerva'],
  [/cizrn/, 'Cizrna v nálevu', 'konzervy', 'g'],
  [/kokosov\S* mlek/, 'Kokosové mléko', 'konzervy', 'konzerva'],
  [/tunak/, 'Tuňák ve vlastní šťávě', 'konzervy', 'konzerva', ['ryby']],
  [/tahin/, 'Tahini', 'konzervy', 'bal', ['sezam']],
  [/horcic/, 'Hořčice dijonská', 'konzervy', 'bal', ['horcice']],
  [/majonez/, 'Majonéza', 'konzervy', 'bal', ['vejce', 'horcice']],
  [/kecup/, 'Kečup', 'konzervy', 'ks', [], [], true],
  [/pastik/, 'Paštiky', 'konzervy', 'ks', [], [], true],
  [/kysel\S* okur/, 'Kyselé okurky', 'konzervy', 'bal', ['horcice']],
  [/kysan\S* zel|zel\S* kysan/, 'Kysané zelí', 'konzervy', 'g'],
  [/sojov|sojovk/, 'Sójová omáčka', 'konzervy', 'ml', ['soja', 'lepek']],
  [/ustric/, 'Ústřicová omáčka', 'konzervy', 'ml', ['soja', 'lepek'], [], true],
  [/rybi omack/, 'Rybí omáčka', 'konzervy', 'PL', ['ryby']],
  [/oliv\S* olej/, 'Olivový olej', 'konzervy', 'ml'],
  [/olej|sadlo/, 'Olej', 'konzervy', 'ml'],
  [/balzam/, 'Balzamikový ocet', 'konzervy', 'ml'],
  [/vinn\S* ocet/, 'Vinný ocet', 'konzervy', 'ml'],
  [/ocet/, 'Ocet', 'konzervy', 'ml'],
  [/^med\b/, 'Med', 'konzervy', 'PL'],
  [/marmelad|dzem/, 'Marmeláda', 'konzervy', 'g'],
  [/presnidavk/, 'Přesnídávka', 'konzervy', 'ks'],
  [/cerven\S* vino/, 'Červené víno', 'ostatni', 'ml'],

  // Ovoce a zelenina
  [/jarni cibul/, 'Jarní cibulka', 'zelenina', 'svazek'],
  [/cerven\S* cibul/, 'Červená cibule', 'zelenina', 'ks'],
  [/salotk/, 'Šalotka', 'zelenina', 'ks'],
  [/cibul/, 'Cibule', 'zelenina', 'ks'],
  [/cherry/, 'Cherry rajčata', 'zelenina', 'bal'],
  [/rajc/, 'Rajčata', 'zelenina', 'ks'],
  [/okur/, 'Okurka', 'zelenina', 'ks'],
  [/mrkev|mrkv/, 'Mrkev', 'zelenina', 'ks'],
  [/rapikat/, 'Řapíkatý celer', 'zelenina', 'svazek', ['celer']],
  [/^celer/, 'Celer', 'zelenina', 'ks', ['celer']],
  [/cesnek/, 'Česnek', 'zelenina', 'palice'],
  [/cuket/, 'Cuketa', 'zelenina', 'ks'],
  [/^por\b/, 'Pór', 'zelenina', 'ks'],
  [/paprik/, 'Paprika', 'zelenina', 'ks'],
  [/petrz/, 'Petrželka', 'zelenina', 'svazek'],
  [/zampion/, 'Žampiony', 'zelenina', 'bal'],
  [/spenat/, 'Špenát', 'zelenina', 'bal'],
  [/polnic/, 'Polníček', 'zelenina', 'bal'],
  [/pazitk/, 'Pažitka', 'zelenina', 'svazek'],
  [/^kopr/, 'Kopr', 'zelenina', 'svazek'],
  [/zazvor/, 'Zázvor', 'zelenina', 'ks'],
  [/koriandr/, 'Koriandr čerstvý', 'zelenina', 'svazek'],
  [/^(cerstva )?mata/, 'Máta čerstvá', 'zelenina', 'svazek'],
  [/limet/, 'Limetka', 'zelenina', 'ks'],
  [/pomeranc/, 'Pomeranč', 'zelenina', 'ks'],
  [/citron\S* kur/, 'Citronová kůra', 'koreni', 'sáček'],
  [/citron/, 'Citron', 'zelenina', 'ks'],
  [/avokad/, 'Avokádo', 'zelenina', 'ks'],
  [/lil(ek|k)/, 'Lilek', 'zelenina', 'ks'],
  [/kapust/, 'Kapusta', 'zelenina', 'ks'],
  [/hokkaid|dyne\b/, 'Dýně hokkaido', 'zelenina', 'ks'],
  [/mungo/, 'Mungo klíčky', 'zelenina', 'g'],
  [/fazolk/, 'Zelené fazolky mražené', 'zelenina', 'g'],
  [/hrasek/, 'Mražený hrášek', 'zelenina', 'g'],
  [/mrazen\S* ovoc/, 'Mražené ovoce', 'zelenina', 'g'],
  [/hrusk/, 'Hruška', 'zelenina', 'ks'],
  [/jabl/, 'Jablko', 'zelenina', 'ks'],
  [/nektar|brosk/, 'Nektarinka nebo broskev', 'zelenina', 'ks'],
  [/hrozn/, 'Hroznové víno', 'zelenina', 'ks'],
  [/meloun/, 'Meloun', 'zelenina', 'g'],
  [/banan/, 'Banán', 'zelenina', 'ks'],
  [/^ovoce/, 'Ovoce', 'zelenina', 'ks'],
  [/^zelenin/, 'Zelenina', 'zelenina', 'g'],
  [/brambor\S* test/, 'Bramborové těsto', 'mlecne', 'g', ['lepek', 'vejce'], [], true],
  [/brambor/, 'Brambory', 'zelenina', 'g'],

  // Chlaďák
  [/lucin/, 'Lučina', 'mlecne', 'g', MILK, ['Sýr bezlaktózový']],
  [/gervais/, 'Gervais', 'mlecne', 'bal', MILK, ['Sýr bezlaktózový']],
  [/cottag|cotag/, 'Cottage', 'mlecne', 'bal', MILK, ['Sýr bezlaktózový']],
  [/pomazankov\S* masl|pomaslo/, 'Pomazánkové máslo', 'mlecne', 'g', MILK, ['Margarín rostlinný']],
  [/zakys/, 'Zakysaná smetana', 'mlecne', 'g', MILK, ['Jogurt bezlaktózový']],
  [/smetan\S* ke sleh/, 'Smetana ke šlehání', 'mlecne', 'ml', MILK, ['Smetana bezlaktózová']],
  [/smetanov\S* jogurt/, 'Smetanový jogurt', 'mlecne', 'g', MILK, ['Jogurt bezlaktózový', 'Jogurt veganský']],
  [/smetan/, 'Smetana na vaření', 'mlecne', 'ml', MILK, ['Smetana bezlaktózová']],
  [/(tucn|reck)\S* (reck\S* )?jogurt/, 'Řecký jogurt', 'mlecne', 'g', MILK, ['Jogurt bezlaktózový', 'Jogurt veganský']],
  [/ochucen\S* jogurt/, 'Jogurt ochucený', 'mlecne', 'ks', MILK, ['Jogurt bezlaktózový', 'Jogurt veganský']],
  [/jogurt/, 'Jogurt bílý', 'mlecne', 'g', MILK, ['Jogurt bezlaktózový', 'Jogurt veganský']],
  [/^mlek/, 'Mléko', 'mlecne', 'ml', MILK, ['Mléko bezlaktózové']],
  [/tvrd\S* tvaroh/, 'Tvaroh tvrdý', 'mlecne', 'g', MILK, ['Tvaroh bezlaktózový']],
  [/tvaroh/, 'Tvaroh měkký', 'mlecne', 'g', MILK, ['Tvaroh bezlaktózový']],
  [/^niv/, 'Niva', 'mlecne', 'g', MILK, ['Sýr bezlaktózový']],
  [/eidam/, 'Eidam', 'mlecne', 'g', MILK, ['Sýr bezlaktózový']],
  [/goud/, 'Gouda', 'mlecne', 'g', MILK, ['Sýr bezlaktózový']],
  [/balkan/, 'Balkánský sýr', 'mlecne', 'g', MILK, ['Sýr bezlaktózový']],
  [/mozzarel/, 'Mozzarella', 'mlecne', 'ks', MILK, ['Sýr bezlaktózový']],
  [/parmez/, 'Parmezán', 'mlecne', 'ks', MILK, ['Sýr bezlaktózový']],
  [/^syr/, 'Sýr', 'mlecne', 'g', MILK, ['Sýr bezlaktózový']],
  [/^masl/, 'Máslo', 'mlecne', 'g', MILK, ['Margarín rostlinný']],
  [/vejc|vajec|vajic/, 'Vejce', 'mlecne', 'ks', ['vejce']],
  [/uzen\S* tofu/, 'Uzené tofu', 'mlecne', 'ks', ['soja']],
  [/tofu/, 'Tofu bílé', 'mlecne', 'g', ['soja']],

  // Maso
  [/slanin/, 'Slanina', 'maso', 'g'],
  [/sunk/, 'Šunka', 'maso', 'g', [], [], true],
  [/klobas/, 'Klobása', 'maso', 'ks', [], [], true],
  [/spekac/, 'Špekáčky', 'maso', 'ks', [], [], true],
  [/^burt/, 'Buřty', 'maso', 'ks', [], [], true],
  [/^park(y|u)\b/, 'Párky', 'maso', 'ks', [], [], true],
  [/mlet\S* kurec/, 'Mleté kuřecí maso', 'maso', 'g'],
  [/kurec\S* (maso|prs)/, 'Kuřecí maso', 'maso', 'g'],
  [/^kur(e|at|ata)\b/, 'Celé kuře', 'maso', 'ks'],
  [/mlet\S* maso/, 'Mleté maso', 'maso', 'g'],
  [/klizk/, 'Hovězí kližka', 'maso', 'g'],
  [/uzen\S* maso/, 'Uzené maso', 'maso', 'g', [], [], true],

  // Pečivo a suché věci
  [/^housk/, 'Houska', 'pecivo', 'ks', ['lepek'], ['Pečivo bezlepkové']],
  [/^rohlik/, 'Rohlík', 'pecivo', 'ks', ['lepek'], ['Pečivo bezlepkové']],
  [/^toast/, 'Toastový chléb', 'pecivo', 'bal', ['lepek'], ['Chléb bezlepkový']],
  [/chleb/, 'Chléb', 'pecivo', 'ks', ['lepek'], ['Chléb bezlepkový']],
  [/^baget/, 'Bageta', 'pecivo', 'ks', ['lepek'], ['Pečivo bezlepkové']],
  [/tortil/, 'Tortilla', 'pecivo', 'ks', ['lepek'], ['Tortilly bezlepkové']],
  [/krekr/, 'Krekry', 'suche', 'sáček', ['lepek'], ['Rýžové chlebíčky'], true],
  [/^tycink/, 'Tyčinky', 'suche', 'ks', [], [], true],
  [/nachos/, 'Nachos', 'suche', 'sáček', [], [], true],
  [/^m(u|y)s(l|sl)i/, 'Müsli', 'suche', 'bal', ['lepek', 'orechy'], ['Ovesné vločky bezlepkové'], true],
  [/piskot/, 'Piškoty', 'suche', 'bal', ['lepek', 'vejce'], ['Sušenky bezlepkové']],
  [/susenk/, 'BeBe sušenky', 'suche', 'g', ['lepek', ...MILK], ['Sušenky bezlepkové'], true],
  [/vlock/, 'Ovesné vločky', 'suche', 'g', ['lepek'], ['Ovesné vločky bezlepkové']],
  [/ryzov\S* nudl/, 'Rýžové nudle', 'suche', 'g'],
  [/testovin/, 'Těstoviny', 'suche', 'g', ['lepek'], ['Těstoviny bezlepkové']],
  [/gnocc|^nok/, 'Noky', 'suche', 'g', ['lepek', 'vejce'], ['Noky bezlepkové']],
  [/arborio/, 'Rýže arborio', 'suche', 'g'],
  [/^(\S+ )?ryze/, 'Rýže', 'suche', 'g'],
  [/mouk/, 'Mouka hladká', 'suche', 'g', ['lepek'], ['Mouka bezlepková']],
  [/krup/, 'Dětská krupička', 'suche', 'g', ['lepek'], ['Krupička bezlepková']],
  [/cerven\S* cock/, 'Červená čočka', 'suche', 'g'],
  [/belug/, 'Čočka beluga', 'suche', 'g'],
  [/^(\S+ )*hrach/, 'Žlutý půlený hrách', 'suche', 'g'],
  [/^(mlet\S* )?mak\b/, 'Mletý mák', 'suche', 'sáček'],
  [/orisk|orech/, 'Oříšky', 'suche', 'g', ['orechy']],
  [/seminka|semin/, 'Dýňová nebo slunečnicová semínka', 'suche', 'sáček'],
  [/kakao/, 'Kakao', 'suche', 'g'],
  [/cokolad/, 'Hořká čokoláda', 'suche', 'g', ['soja'], [], true],
  [/puding.*coko|coko.*puding/, 'Čokoládový puding', 'suche', 'ks', [], [], true],
  [/puding/, 'Vanilkový puding', 'suche', 'ks', [], [], true],
  [/^caj/, 'Čaj', 'ostatni', 'bal'],
  [/^buchty?\b/, 'Buchty', 'pecivo', 'ks', ['lepek', 'vejce', ...MILK], [], true],
];

const slug = (name: string) => normalize(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const toIngredient = ([, name, category, unit, allergens = [], substitutes = [], unchecked = false]: Entry): Ingredient => ({
  id: slug(name), name, unit, category, allergens: [...allergens], substitutes: substitutes.map(slug), unchecked,
});

const CATALOG = new Map(ENTRIES.map((e) => { const i = toIngredient(e); return [i.id, i]; }));

/**
 * Přidá surovinu podle textu z receptu do `list` (i s doporučenými náhradami) a vrátí její id.
 * Neznámá surovina dostane příznak `unchecked`, protože její alergeny nikdo nepotvrdil.
 */
export function ensureIngredient(list: Ingredient[], text: string, unit: Unit): string {
  const key = normalize(text).trim();
  const exact = list.find((i) => normalize(i.name) === key);
  if (exact) return exact.id;
  const entry = ENTRIES.find(([pattern]) => pattern.test(key));
  if (!entry) {
    const name = text.trim().charAt(0).toUpperCase() + text.trim().slice(1);
    const id = `${slug(name) || 'surovina'}-${list.length}`;
    list.push({ id, name, unit, category: 'ostatni', allergens: [], substitutes: [], unchecked: true });
    return id;
  }
  const found = toIngredient(entry);
  const same = list.find((i) => i.id === found.id || normalize(i.name) === normalize(found.name));
  if (same) return same.id;
  for (const id of [found.id, ...found.substitutes])
    if (!list.some((i) => i.id === id)) list.push(structuredClone(CATALOG.get(id)!));
  return found.id;
}
