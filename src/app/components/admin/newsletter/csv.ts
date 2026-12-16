// Small CSV reader (quotes, commas, semicolons or tabs) and writer for subscriber lists.
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some(c => c.trim() !== '')) rows.push(row);
  return rows;
}

export interface ColumnMap { email: number; name: number; wallet: number; date: number; status: number; hasHeader: boolean }

const find = (header: string[], ...needles: string[]) =>
  header.findIndex(h => needles.some(n => h.toLowerCase().replace(/[^a-z]/g, '').includes(n)));

export function detectColumns(rows: string[][]): ColumnMap {
  const header = rows[0] ?? [];
  const email = find(header, 'email', 'mail');
  const walletCol = find(header, 'wallet', 'address');
  if (email >= 0 || walletCol >= 0) {
    return {
      email,
      name: find(header, 'name'),
      wallet: walletCol === email ? -1 : walletCol,
      date: find(header, 'subscribed', 'created', 'date', 'since', 'joined'),
      status: find(header, 'status', 'state'),
      hasHeader: true,
    };
  }
  // No header row: use the first column that looks like an email address.
  const sample = rows.slice(0, 20);
  const width = Math.max(...sample.map(r => r.length), 0);
  let best = 0;
  let bestHits = -1;
  for (let c = 0; c < width; c++) {
    const hits = sample.filter(r => /@/.test(r[c] ?? '')).length;
    if (hits > bestHits) { best = c; bestHits = hits; }
  }
  return { email: best, name: -1, wallet: -1, date: -1, status: -1, hasHeader: false };
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map(r => r.map(v => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
}

export function download(filename: string, content: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
