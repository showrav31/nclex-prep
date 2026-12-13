// A small CSV reader (no libraries): handles a byte order mark, CRLF or LF line ends, quoted cells with commas, doubled quotes and line breaks.
// parseCsv(text) -> {rows: [[cell, ...], ...], errors: ["..."]}. A quote that is never closed is reported and the rest of the file is read as that cell.
function parseCsv(text) {
  const rows = [], errors = [];
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  let row = [], cell = "", i = 0, quoted = false, started = false;
  const endCell = () => { row.push(cell); cell = ""; started = false; };
  const endRow = () => { endCell(); rows.push(row); row = []; };
  for (; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && !started) { quoted = true; started = true; }
    else if (c === ",") endCell();
    else if (c === "\r") { if (text[i + 1] === "\n") i++; endRow(); }
    else if (c === "\n") endRow();
    else { cell += c; started = true; }
  }
  if (quoted) errors.push("a quoted cell is never closed (the rest of the file was read as part of it)");
  if (cell !== "" || row.length) endRow();
  return { rows, errors };
}
module.exports = { parseCsv };
