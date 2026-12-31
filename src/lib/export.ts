import type { ShoppingLine, ShoppingList } from './calc';
import { formatAmount } from './format';

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Kolik zbývá koupit; u koupené položky nula. */
export const remaining = (l: ShoppingLine) => Math.max(0, l.amount - l.bought);

export function shoppingText(title: string, list: ShoppingList): string {
  const sections = list.sections.map((s) =>
    [s.name.toUpperCase(), ...s.lines.map((l) => {
      const extra = l.status === 'dokoupit' ? ` (chybí ${formatAmount(remaining(l), l.ingredient.unit)})` : '';
      return `[${l.status === 'koupeno' ? 'x' : ' '}] ${l.ingredient.name}: ${formatAmount(l.amount, l.ingredient.unit)}${extra}`;
    })].join('\n'),
  );
  return [title, ...sections].join('\n\n');
}

/** Středník a BOM, aby soubor správně otevřel český Excel. */
export function shoppingCsv(list: ShoppingList): string {
  const cell = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = list.sections.flatMap((s) =>
    s.lines.map((l) => [s.name, l.ingredient.name, l.amount, l.ingredient.unit, Math.ceil(l.substituteAmount - 1e-6), remaining(l)]),
  );
  return '\uFEFF' + [['Kategorie', 'Surovina', 'Množství', 'Jednotka', 'Z toho náhrady', 'Zbývá koupit'], ...rows]
    .map((r) => r.map(cell).join(';')).join('\r\n');
}
