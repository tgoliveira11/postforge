// Pass just the two local server log segments from idle-probe.mjs, in order.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

function p95(values) {
  return values.sort((a,b) => a-b)[Math.ceil(values.length * 0.95)-1];
}
for (const file of process.argv.slice(2)) {
  const rows = readFileSync(file,"utf8").split("\n")
    .filter(line => line.startsWith('{"event":"showcase.sql"')).map(line => JSON.parse(line));
  const width = 21;
  assert.equal(rows.length, width * 101);
  const total = rows.reduce((n,r) => n+r.reads+r.writesOrOther,0);
  const totals = [];
  for (let i=width; i<rows.length; i+=width) {
    totals.push(rows.slice(i,i+width).reduce((n,r) => n+r.durationMs,0));
  }
  console.log({ total, warmRoundP95: p95(totals) });
  rows.slice(0,width).forEach((first,index) => {
    const warm = rows.slice(width).filter((_,i) => i%width === index);
    assert.ok(warm.every(row => row.route === first.route && row.status === first.status));
    console.log(index, first.route, first.reads, warm.reduce((n,r) => n+r.reads,0)/warm.length,
      p95(warm.map(r => r.durationMs)));
  });
}
