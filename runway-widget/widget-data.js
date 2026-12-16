#!/usr/bin/env node
// Turns the tracker's household/runway document into the iPhone widget's data.json.
// Usage: node widget-data.js <runway.json> [core.js] > data.json   (core.js defaults to ../core.js)
// The numbers match the app's Home screen: cash runway, runway with the card, cash, card owed, goal, next bills.
process.env.TZ = process.env.TZ || 'America/Los_Angeles';
const fs = require('fs');
const path = require('path');
const C = require(path.resolve(process.argv[3] || path.join(__dirname, '..', 'core.js')));

const file = process.argv[2];
if (!file) { console.error('usage: widget-data.js <runway.json>'); process.exit(2); }
const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
const raw = doc.state || (doc.data && doc.data.state);
if (!raw) { console.error('no state in document'); process.exit(1); }
let S = C.normalizeState(raw); S = S.state || S;

const t0 = C.startOfDay(new Date());
const H = Math.round(S.settings.horizon * C.MONTH);
const cash = C.simulate(S, { days: H }, t0);
const cs = C.creditSummary(S);
const card = cs.cards ? C.creditProjection(S, { days: H }, t0) : null;
const end = out => (out == null || out < 0 ? null : C.iso(C.addDays(t0, out)));

// Short names that fit one line of the widget: no parentheses, at most 18 characters, cut at a word.
const short = name => {
  let s = String(name).replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > 18) s = s.slice(0, 18).replace(/\s+\S*$/, '');
  return s || 'Bill';
};
const bills = C.upcoming(S, 45, t0)
  .filter(e => e.kind === 'bill' && !e.overdue)
  .slice(0, 12)
  .map(e => ({ name: short(e.item.name), date: C.iso(e.date), amount: Math.round(-e.amount) }));

const out = {
  at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  cashEnd: end(cash.out),
  cardEnd: card ? end(card.out) : null,
  cash: Math.round(C.cashTotal(S)),
  owed: Math.round(cs.owed || 0),
  goalMonths: S.settings.targetMonths,
  bills
};
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
