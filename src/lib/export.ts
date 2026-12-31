import { ALL, ALLERGENS, COURSES } from '../constants';
import type { AppState } from '../types';
import { partyName, type ShoppingLine, type ShoppingList } from './calc';
import { formatAmount } from './format';
import { writeDocx, type OutParagraph } from './io/docx';
import { toSerial, writeXlsx, type OutCell } from './io/xlsx';
import { escapeXml } from './io/zip';

export function downloadFile(name: string, content: string | Blob, type = '') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Zkopíruje obsah a otevře prázdný dokument Google, kam ho člověk vloží. */
export async function copyAndOpen(html: string, text: string, url: string) {
  await navigator.clipboard.write([
    new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([text], { type: 'text/plain' }),
    }),
  ]);
  window.open(url, '_blank', 'noopener');
}

export const amountsText = (l: ShoppingLine, amounts = l.amounts) =>
  amounts.map((a) => formatAmount(a.amount, a.unit)).join(' + ') || 'podle potřeby';

export const lineText = (l: ShoppingLine) =>
  `${l.ingredient.name} - ${amountsText(l)}${l.status === 'dokoupit' ? ` (chybí ${amountsText(l, l.missing)})` : ''}`;

type Row = { text: string; done: boolean };
const sectionRows = (list: ShoppingList): { name: string; rows: Row[] }[] =>
  list.sections.map((s) => ({
    name: s.name,
    rows: [
      ...s.lines.map((l) => ({ text: lineText(l), done: l.status === 'koupeno' })),
      ...s.extras.map((e) => ({ text: e.text, done: e.done })),
    ],
  }));

export const shoppingText = (title: string, list: ShoppingList) =>
  [title, ...sectionRows(list).map((s) =>
    [`${s.name}:`, ...s.rows.map((r) => `[${r.done ? 'x' : ' '}] ${r.text}`)].join('\n'))].join('\n\n');

export const shoppingHtml = (title: string, list: ShoppingList) =>
  `<h2>${escapeXml(title)}</h2>${sectionRows(list).map((s) =>
    `<p><b>${escapeXml(s.name)}:</b></p><ul>${s.rows.map((r) =>
      `<li role="checkbox" aria-checked="${r.done}">${r.done ? `<s>${escapeXml(r.text)}</s>` : escapeXml(r.text)}</li>`).join('')}</ul>`).join('')}`;

export const shoppingDocx = (title: string, list: ShoppingList) =>
  writeDocx([
    { text: title, bold: true },
    ...sectionRows(list).flatMap((s): OutParagraph[] => [
      { text: `${s.name}:`, bold: true },
      ...s.rows.map((r) => ({ text: `${r.done ? '☑' : '☐'} ${r.text}`, strike: r.done, indent: true })),
    ]),
  ]);

const HEAD = 'CCCCFF';
const WEEKDAYS = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];

/** Tabulka ve stejném rozložení, jaké umí aplikace zase načíst. */
export function menuRows(state: AppState): (OutCell | null)[][] {
  const { plan, recipes, groups, diners } = state;
  const head = ['', '', 'Snídaně', 'Svačina', 'Oběd', 'Svačina No. 2', 'Večeře', 'Nákup', 'Poznámky'];
  const start = plan.startDate ? toSerial(plan.startDate) : null;
  const rows: (OutCell | null)[][] = [
    head.map((value) => ({ value, fill: HEAD, bold: true })),
    ...plan.days.map((day, i): OutCell[] => [
      start === null ? { value: `${i + 1}. den`, fill: HEAD } : { value: start + i, fill: HEAD, date: true },
      { value: start === null ? '' : WEEKDAYS[(start + i + 6) % 7], fill: HEAD },
      ...COURSES.map(({ id }) => ({
        value: day.meals[id].map((m) => {
          const r = recipes.find((x) => x.id === m.recipeId);
          const party = m.partyId === ALL ? '' : ` (${partyName(day, m.partyId)})`;
          return `${r?.name ?? ''}${party}${r?.marks ? ` ${r.marks}` : ''}`;
        }).join('\n'),
      })),
      { value: day.shoppingDay ? 'nákup' : '', ...(day.shoppingDay && { fill: '6AA84F' }) },
      { value: day.note },
    ]),
  ];
  const side: OutCell[][] = [
    ...groups.map((g) => [{ value: g.name }, { value: g.count + diners.filter((d) => d.groupId === g.id).length }]),
    [{ value: 'celkem', bold: true }, { value: groups.reduce((n, g) => n + g.count, 0) + diners.length, bold: true }],
    [],
    [{ value: 'Intolerance', bold: true }],
    ...diners.map((d) => [
      { value: d.name },
      ...d.restrictions.map((r) => ({ value: r.allergen === 'vlastni' ? r.note || 'vlastní omezení' : ALLERGENS[r.allergen].toLowerCase() })),
    ]),
  ];
  side.forEach((cells, i) => {
    const row = (rows[i + 1] ??= []);
    while (row.length < head.length + 1) row.push(null);
    row.push(...cells);
  });
  return rows;
}

export const menuXlsx = (state: AppState) =>
  writeXlsx('Jídelníček', menuRows(state), [8, 5, 24, 20, 28, 24, 28, 8, 36, 3, 16, 14, 14, 14]);

export function menuHtml(state: AppState): string {
  const cell = (c: OutCell | null, i: number) => {
    if (!c) return '<td></td>';
    const text = c.date ? new Date((Number(c.value) - 25569) * 86_400_000).toLocaleDateString('cs-CZ', { timeZone: 'UTC' }) : String(c.value);
    return `<td style="vertical-align:middle;${c.fill ? `background-color:#${c.fill};` : ''}${c.bold ? 'font-weight:bold;' : ''}${i > 9 ? '' : 'border:1px solid #b7c4b5;'}">${escapeXml(text).replaceAll('\n', '<br>')}</td>`;
  };
  return `<table>${menuRows(state).map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</table>`;
}

export const menuText = (state: AppState) =>
  menuRows(state).map((r) => r.map((c) => String(c?.value ?? '').replaceAll('\n', ', ')).join('\t')).join('\n');
