// Answers a question correctly by tapping the screen (works for every question type). Shared by the browser tests.
// tapRight.root is the element that holds the question: "#quiz" (practice, cases) or "#mockRun" (mock exam).
async function tapRight(p, q) {
  if (q.type === "mcq") await p.click(`${tapRight.root} .opt >> nth=${q.key}`);
  else if (q.type === "sata") for (const k of q.key) await p.click(`${tapRight.root} .opt >> nth=${k}`);
  else if (q.type === "matrix" || q.type === "trend" || (q.type === "dragdrop" && q.mode === "sort")) { const rows = q.rows || q.items; for (let ri = 0; ri < rows.length; ri++) await p.click(`${tapRight.root} input[name=m${ri}] >> nth=${rows[ri].key}`); }
  else if (q.type === "dropdown") for (let bi = 0; bi < q.blanks.length; bi++) await p.click(`${tapRight.root} .bowpart >> nth=${bi} >> .opt >> nth=${q.blanks[bi].key}`);
  else if (q.type === "highlight") { const idx = q.segments.map((s, i) => s.key !== undefined ? i : -1).filter(i => i >= 0); for (const i of q.segments.map((s, i) => s.key === true ? i : -1).filter(i => i >= 0)) await p.click(`${tapRight.root} .hlw >> nth=${idx.indexOf(i)}`); }
  else if (q.type === "numeric") await p.fill(`${tapRight.root} #numIn`, String(q.key));
  else if (q.type === "dragdrop") for (const ii of q.key) await p.getByText(q.items[ii].text, { exact: true }).click();
  else if (q.type === "bowtie") { for (const k of q.actions.keys) await p.click(`${tapRight.root} .bowpart >> nth=0 >> .opt >> nth=${k}`); await p.click(`${tapRight.root} .bowpart >> nth=1 >> .opt >> nth=${q.condition.key}`); for (const k of q.parameters.keys) await p.click(`${tapRight.root} .bowpart >> nth=2 >> .opt >> nth=${k}`); }
}

tapRight.root = "#quiz"; // the element that holds the question on screen (the mock exam uses #mockRun)

module.exports = { tapRight };
