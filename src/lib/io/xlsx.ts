import { escapeXml, readZip, unescapeXml, writeZip } from './zip';

export interface Cell {
  /** Od nuly. */
  row: number;
  col: number;
  value: string | number;
  /** Barva pozadí jako RRGGBB. */
  fill?: string;
}

const column = (ref: string) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const columnName = (n: number): string => (n < 26 ? '' : columnName(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
const texts = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1])).join('').normalize('NFC');

/** První list sešitu, včetně prázdných obarvených buněk. */
export async function readXlsx(buffer: ArrayBuffer): Promise<Cell[]> {
  const files = await readZip(buffer);
  const sheet = [...files.keys()].filter((f) => /^xl\/worksheets\/[^/]+\.xml$/.test(f)).sort()[0];
  if (!sheet) throw new Error('V souboru není žádná tabulka.');
  const strings = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const styles = files.get('xl/styles.xml') ?? '';
  const fills = [...(styles.match(/<fills[\s\S]*?<\/fills>/)?.[0] ?? '').matchAll(/<fill>([\s\S]*?)<\/fill>/g)].map(
    (m) => m[1].match(/<fgColor[^>]*rgb="[0-9A-F]{2}([0-9A-F]{6})"/i)?.[1].toUpperCase(),
  );
  const xfs = [...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? '').matchAll(/<xf[^>]*>/g)].map(
    (m) => fills[Number(m[0].match(/fillId="(\d+)"/)?.[1] ?? 0)],
  );

  const cells: Cell[] = [];
  for (const m of files.get(sheet)!.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const attr = (name: string) => m[1].match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
    const ref = attr('r');
    if (!ref) continue;
    const type = attr('t');
    const raw = m[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
    const value =
      type === 'inlineStr' ? texts(m[2] ?? '')
        : raw === undefined ? ''
        : type === 's' ? strings[Number(raw)] ?? ''
        : type === 'str' || type === 'e' ? unescapeXml(raw)
        : Number(raw);
    const fill = xfs[Number(attr('s') ?? 0)];
    if (value !== '' || fill) cells.push({ row: Number(ref.match(/\d+/)![0]) - 1, col: column(ref), value, fill });
  }
  return cells;
}

/** Počet dní od 30. 12. 1899, tak datum ukládá Excel i Google Tabulky. */
export const toSerial = (iso: string) => Math.round(Date.parse(iso) / 86_400_000) + 25569;
export const fromSerial = (serial: number) =>
  new Date((Math.floor(serial) - 25569) * 86_400_000).toISOString().slice(0, 10);

export interface OutCell {
  value: string | number;
  fill?: string;
  bold?: boolean;
  /** Číslo zobrazit jako datum „18. 7.“. */
  date?: boolean;
}

export function writeXlsx(name: string, rows: (OutCell | null)[][], widths: number[]): Blob {
  const fills: string[] = [];
  const styles: string[] = [];
  const styleOf = (c: OutCell) => {
    if (c.fill && !fills.includes(c.fill)) fills.push(c.fill);
    const xf = `<xf numFmtId="${c.date ? 164 : 0}" fontId="${c.bold ? 1 : 0}" fillId="${c.fill ? fills.indexOf(c.fill) + 2 : 0}" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`;
    if (!styles.includes(xf)) styles.push(xf);
    return styles.indexOf(xf) + 1;
  };
  const sheet = rows.map((cells, r) => `<row r="${r + 1}">${cells.map((c, i) => {
    if (!c) return '';
    const open = `<c r="${columnName(i)}${r + 1}" s="${styleOf(c)}"`;
    return typeof c.value === 'number'
      ? `${open}><v>${c.value}</v></c>`
      : `${open} t="inlineStr"><is><t xml:space="preserve">${escapeXml(c.value)}</t></is></c>`;
  }).join('')}</row>`).join('');

  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const side = ['left', 'right', 'top', 'bottom'].map((s) => `<${s} style="thin"><color rgb="FFB7C4B5"/></${s}>`).join('');
  return writeZip({
    '[Content_Types].xml': `${xml}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/></Types>`,
    '_rels/.rels': `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${xml}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${escapeXml(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${xml}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\.\\ m\\."/></numFmts><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.map((f) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/></patternFill></fill>`).join('')}</fills><borders count="2"><border/><border>${side}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${styles.length + 1}"><xf/>${styles.join('')}</cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${xml}<worksheet xmlns="${main}"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sheet}</sheetData></worksheet>`,
  }, `${ct}.sheet`);
}
