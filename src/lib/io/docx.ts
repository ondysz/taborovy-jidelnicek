import { escapeXml, readZip, unescapeXml, writeZip } from './zip';

export interface Paragraph {
  text: string;
  /** Úroveň odrážky, null = běžný text. */
  level: number | null;
}

export async function readDocx(buffer: ArrayBuffer): Promise<Paragraph[]> {
  const xml = (await readZip(buffer)).get('word/document.xml');
  if (!xml) throw new Error('V souboru není žádný text.');
  return [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)]
    .map(([p]) => ({
      text: [...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(?:br|tab)[ /]/g)]
        .map((m) => (m[1] === undefined ? ' ' : unescapeXml(m[1]))).join('').normalize('NFC').replace(/\s+/g, ' ').trim(),
      level: /<w:numPr>/.test(p) ? Number(p.match(/<w:ilvl w:val="(\d+)"/)?.[1] ?? 0) : null,
    }))
    .filter((p) => p.text);
}

export interface OutParagraph {
  text: string;
  bold?: boolean;
  strike?: boolean;
  indent?: boolean;
}

export function writeDocx(paragraphs: OutParagraph[]): Blob {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const body = paragraphs.map((p) =>
    `<w:p><w:pPr>${p.indent ? '<w:ind w:left="360"/>' : '<w:spacing w:before="200"/>'}</w:pPr><w:r><w:rPr>${p.bold ? '<w:b/>' : ''}${p.strike ? '<w:strike/>' : ''}<w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(p.text)}</w:t></w:r></w:p>`,
  ).join('');
  return writeZip({
    '[Content_Types].xml': `${xml}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    '_rels/.rels': `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml': `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  }, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
