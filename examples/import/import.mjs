import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createTickets } from './tickets.mjs';

function csv(text) {
  const rows = [],
    row = [];
  let field = '',
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else field += ch;
    } else if (ch === ',' || ch === '\n') {
      row.push(field);
      field = '';
      closed = false;
      if (ch === '\n') {
        rows.push(row.splice(0));
      }
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (ch === '"' || closed) throw new Error('Invalid CSV quoting');
    else field += ch;
  }
  if (quoted) throw new Error('Unclosed CSV quote');
  if (field || row.length || closed) rows.push([...row, field]);
  const headers = rows.shift();
  if (
    !headers?.includes('title') ||
    (!headers.includes('url') && !headers.includes('source')) ||
    new Set(headers).size !== headers.length
  )
    throw new Error('CSV headers require title and url (or source), without duplicates');
  return rows
    .filter((r) => r.length !== 1 || r[0] !== '')
    .map((r) => {
      if (r.length !== headers.length) throw new Error('CSV row width differs from headers');
      return Object.fromEntries(headers.map((h, i) => [h, r[i]]));
    });
}

try {
  const { values: v } = parseArgs({
    options: { file: { type: 'string' }, help: { type: 'boolean' } },
  });
  if (v.help)
    process.stdout.write(
      'node examples/import/import.mjs --file issues.json|issues.csv\nRows: title, url (or source), optional body. gh issue list --json title,url,body is accepted.\n',
    );
  else {
    if (!v.file) throw new Error('Supply --file issues.json or issues.csv');
    const text = readFileSync(v.file, 'utf8')
      .replace(/^\uFEFF/, '')
      .replaceAll('\r\n', '\n');
    const raw = v.file.toLowerCase().endsWith('.csv') ? csv(text) : JSON.parse(text);
    if (!Array.isArray(raw)) throw new Error('Export must be an array of rows');
    const rows = raw.map((r, i) => {
      const source = r?.source ?? r?.url;
      if (
        typeof r?.title !== 'string' ||
        !r.title.trim() ||
        /[\r\n\0]/.test(r.title) ||
        typeof source !== 'string' ||
        !/^https?:\/\/\S+$/.test(source) ||
        (r.body !== undefined && r.body !== null && typeof r.body !== 'string')
      )
        throw new Error(`Invalid row ${i + 1}: title, HTTP URL and optional body required`);
      new URL(source);
      return { title: r.title, source, body: r.body ?? '' };
    });
    createTickets(rows);
  }
} catch (e) {
  if (!e.status)
    process.stderr.write(`${e.message}\nNEXT: node examples/import/import.mjs --help\n`);
  process.exitCode = e.status || 2;
}
