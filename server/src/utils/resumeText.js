import zlib from 'zlib';

const MAX_EXTRACTED_CHARS = 40000;
const MAX_STREAMS = 40;
const MAX_INFLATED_BYTES = 128 * 1024;

function decodePdfLiteralString(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') { out += '\n'; i += 1; }
      else if (next === 'r') { out += '\r'; i += 1; }
      else if (next === 't') { out += ' '; i += 1; }
      else if (next === '(' || next === ')' || next === '\\') { out += next; i += 1; }
      else { out += next; i += 1; }
    } else {
      out += ch;
    }
  }
  return out;
}

function extractTextTokensFromStream(streamText) {
  const chunks = [];
  let total = 0;

  // Match PDF text-showing literal strings: (text) Tj and [(text)...] TJ
  const literalRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")/g;
  let match;
  while ((match = literalRe.exec(streamText)) !== null && total < MAX_EXTRACTED_CHARS) {
    const piece = decodePdfLiteralString(match[1]);
    chunks.push(piece);
    total += piece.length;
  }

  const tjArrayRe = /\[([^\]]{1,4000})\]\s*TJ/g;
  while ((match = tjArrayRe.exec(streamText)) !== null && total < MAX_EXTRACTED_CHARS) {
    const inner = match[1];
    const partRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let p;
    const parts = [];
    while ((p = partRe.exec(inner)) !== null) {
      parts.push(decodePdfLiteralString(p[1]));
    }
    if (parts.length > 0) {
      const joined = parts.join('');
      chunks.push(joined);
      total += joined.length;
    }
  }

  return chunks.join(' ');
}

function extractTextFromPdfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return '';
  const latin = buffer.toString('latin1');
  const pieces = [];
  let total = 0;
  let streamCount = 0;

  // Extract from FlateDecode streams safely with maxOutputLength zip-bomb guard
  let searchPos = 0;
  while (streamCount < MAX_STREAMS && total < MAX_EXTRACTED_CHARS) {
    const streamMarker = latin.indexOf('stream', searchPos);
    if (streamMarker === -1) break;
    const endMarker = latin.indexOf('endstream', streamMarker + 6);
    if (endMarker === -1) break;

    streamCount += 1;
    let dataStart = streamMarker + 6;
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
    else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1;

    let dataEnd = endMarker;
    if (latin[dataEnd - 1] === '\n') dataEnd -= 1;
    if (latin[dataEnd - 1] === '\r') dataEnd -= 1;

    if (dataEnd > dataStart && dataEnd - dataStart <= MAX_INFLATED_BYTES) {
      const slice = buffer.subarray(dataStart, dataEnd);
      const dictWindow = latin.slice(Math.max(0, streamMarker - 220), streamMarker);
      let decodedText = '';
      if (/FlateDecode/i.test(dictWindow)) {
        try {
          const inflated = zlib.inflateSync(slice, { maxOutputLength: MAX_INFLATED_BYTES });
          decodedText = inflated.toString('latin1');
        } catch {
          // Ignore non-zlib or oversized streams safely
        }
      } else {
        decodedText = slice.toString('latin1');
      }

      if (decodedText) {
        const extracted = extractTextTokensFromStream(decodedText);
        if (extracted) {
          pieces.push(extracted);
          total += extracted.length;
        }
      }
    }

    searchPos = endMarker + 9;
  }

  // Fallback: direct literal scan on uncompressed PDFs
  if (pieces.length === 0) {
    const fallback = extractTextTokensFromStream(latin);
    if (fallback) pieces.push(fallback);
  }

  return pieces
    .join(' ')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_EXTRACTED_CHARS);
}

function extractReadableTextFallback(buffer) {
  if (!Buffer.isBuffer(buffer)) return '';
  const text = buffer
    .toString('latin1')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip raw XML tags if DOC/DOCX container carries readable strings
  return text.replace(/<[^<>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 12000);
}

/**
 * Pure-JS bounded text extractor for verified resume buffers (no external parser dependency).
 */
export function extractResumeText(buffer, mime = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return '';
  try {
    if (mime === 'application/pdf' || buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
      const pdfText = extractTextFromPdfBuffer(buffer);
      if (pdfText.length >= 20) return pdfText;
    }
    return extractReadableTextFallback(buffer);
  } catch {
    return '';
  }
}
