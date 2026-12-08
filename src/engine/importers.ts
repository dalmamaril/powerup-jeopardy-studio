import { uid } from '../constants/powers';
import type { MediaType, QuestionItem } from '../types/trivia';

export function normalizeFolderQuestion(
  raw: Record<string, any>,
  fallbackCategory = 'Imported Category'
): QuestionItem {
  const category = String(raw.category || fallbackCategory || 'Imported Category').trim();
  const clueMedia = raw.clueMedia || {
    type: (raw.mediaType as MediaType) || 'none',
    url: raw.mediaUrl || ''
  };
  const answerMedia = raw.answerMedia || {
    type: (raw.answerMediaType as MediaType) || 'none',
    url: raw.answerMediaUrl || ''
  };
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof raw.tags === 'string'
    ? raw.tags
        .split(/[;,]/)
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return {
    id: raw.id || uid('fq'),
    category,
    clue: String(raw.clue || '').trim(),
    answer: String(raw.answer || '').trim(),
    tags,
    clueMedia: { type: clueMedia.type || 'none', url: clueMedia.url || '' },
    answerMedia: { type: answerMedia.type || 'none', url: answerMedia.url || '' }
  };
}

export function parseCSVQuestions(
  csvText: string,
  fallbackCategory = 'CSV Import'
): QuestionItem[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (ch === '"' && inQuotes && next === '"') {
      cell += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      row.push(cell);
      cell = '';
    } else if ((ch === '\n' || (ch === '\r' && next === '\n')) && !inQuotes) {
      if (ch === '\r') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  if (!rows.length) return [];

  const firstLower = rows[0].map((c) => c.trim().toLowerCase());
  const hasHeader =
    firstLower.includes('clue') || firstLower.includes('question') || firstLower.includes('answer');
  const headers = hasHeader ? firstLower : ['category', 'clue', 'answer', 'tags'];
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const idxOf = (...names: string[]) => headers.findIndex((h) => names.includes(h));
  const cIdx = idxOf('category', 'folder');
  const qIdx = idxOf('clue', 'question', 'prompt');
  const aIdx = idxOf('answer', 'response');
  const tIdx = idxOf('tags', 'tag');
  const cmTypeIdx = idxOf('cluemediatype', 'mediatype');
  const cmUrlIdx = idxOf('cluemediaurl', 'mediaurl');
  const amTypeIdx = idxOf('answermediatype');
  const amUrlIdx = idxOf('answermediaurl');

  return dataRows
    .map((r) => {
      const clue = (qIdx >= 0 ? r[qIdx] : r[1] || '').trim();
      const answer = (aIdx >= 0 ? r[aIdx] : r[2] || '').trim();
      if (!clue || !answer) return null;
      const category =
        (cIdx >= 0 ? r[cIdx] : r[0] || fallbackCategory).trim() || fallbackCategory;
      return normalizeFolderQuestion(
        {
          category,
          clue,
          answer,
          tags: tIdx >= 0 ? r[tIdx] : '',
          clueMedia: {
            type: cmTypeIdx >= 0 ? r[cmTypeIdx]?.trim() || 'none' : 'none',
            url: cmUrlIdx >= 0 ? r[cmUrlIdx]?.trim() || '' : ''
          },
          answerMedia: {
            type: amTypeIdx >= 0 ? r[amTypeIdx]?.trim() || 'none' : 'none',
            url: amUrlIdx >= 0 ? r[amUrlIdx]?.trim() || '' : ''
          }
        },
        fallbackCategory
      );
    })
    .filter((item): item is QuestionItem => item !== null);
}

export function parseJArchiveText(
  rawText: string,
  fallbackCategory = 'J! Archive Import'
): QuestionItem[] {
  const results: QuestionItem[] = [];
  const text = rawText.trim();
  if (!text) return results;

  if (text.includes('category_name') || text.includes('clue_text')) {
    try {
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const tables = doc.querySelectorAll('table.round, table.final_round');
      tables.forEach((tbl) => {
        const catNames = Array.from(tbl.querySelectorAll('.category_name')).map((el) =>
          (el.textContent || '').trim()
        );
        const clueCells = tbl.querySelectorAll('td.clue');
        clueCells.forEach((cell, idx) => {
          const clueEl = cell.querySelector('.clue_text:not([id$="_r"])');
          const respEl = cell.querySelector('.correct_response');
          if (clueEl && respEl) {
            const cat = catNames[idx % (catNames.length || 1)] || fallbackCategory;
            results.push(
              normalizeFolderQuestion(
                {
                  category: cat,
                  clue: (clueEl.textContent || '').trim(),
                  answer: (respEl.textContent || '').trim(),
                  tags: ['j-archive']
                },
                cat
              )
            );
          }
        });
      });
      if (results.length) return results;
    } catch {}
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const dollarRegex = /^\$?\d{3,4}(?:\s*\(DD(?::\s*\$?[\d,]+)?\))?$/i;
  let currentCategories: string[] = [];
  let colCursor = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (
      /^(J! Archive|show #|taped |Air date:|Jeopardy! Round|Double Jeopardy! Round|Final Jeopardy! Round|Scores at|end of|coryat|wagering|left:|right:)/i.test(
        line
      )
    ) {
      if (/^Double Jeopardy! Round/i.test(line) || /^Final Jeopardy! Round/i.test(line)) {
        currentCategories = [];
        colCursor = 0;
      }
      continue;
    }

    if (!dollarRegex.test(line) && currentCategories.length === 0) {
      let lookahead = i;
      const headerCandidates: string[] = [];
      while (
        lookahead < lines.length &&
        headerCandidates.length < 6 &&
        !dollarRegex.test(lines[lookahead]) &&
        !/^(J! Archive|Jeopardy!|Double Jeopardy!|Final Jeopardy!)/i.test(lines[lookahead])
      ) {
        headerCandidates.push(lines[lookahead]);
        lookahead++;
      }
      if (
        headerCandidates.length >= 2 &&
        lookahead < lines.length &&
        dollarRegex.test(lines[lookahead])
      ) {
        currentCategories = headerCandidates;
        colCursor = 0;
        i = lookahead - 1;
        continue;
      }
    }

    if (dollarRegex.test(line) && i + 2 < lines.length) {
      const clueLine = lines[i + 1];
      let answerLine = lines[i + 2];
      answerLine = answerLine
        .replace(/^\(?\s*(?:correct response|answer)\s*:\s*/i, '')
        .replace(/\)$/, '')
        .trim();

      const catName =
        currentCategories.length > 0
          ? currentCategories[colCursor % currentCategories.length]
          : fallbackCategory;

      if (clueLine && answerLine && !dollarRegex.test(clueLine)) {
        results.push(
          normalizeFolderQuestion(
            {
              category: catName,
              clue: clueLine,
              answer: answerLine,
              tags: ['j-archive']
            },
            catName
          )
        );
        colCursor++;
        i += 2;
        continue;
      }
    }

    if (line.includes('|') || line.includes('\t')) {
      const parts = line
        .split(/\||\t/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 3) {
        results.push(
          normalizeFolderQuestion(
            { category: parts[0], clue: parts[1], answer: parts[2], tags: ['imported'] },
            parts[0]
          )
        );
      } else if (parts.length === 2) {
        results.push(
          normalizeFolderQuestion(
            { category: fallbackCategory, clue: parts[0], answer: parts[1], tags: ['imported'] },
            fallbackCategory
          )
        );
      }
    }
  }

  return results;
}
