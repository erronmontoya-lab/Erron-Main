// Runway: how many months the cash lasts, the date it runs out, and the bills coming up.
// The numbers come from the Runway Tracker through data.json (the feed). The months count down by the clock.
const MONTH = 30.44;
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const P = (light, dark) => ({ light, dark });
const BLUE = P("#0A6CDB", "#0A84FF");
const { t, second, root, ink, well } = system({ ground: P("#FFFFFF", "#1C1C1E"), well: P("#F2F2F7", "#2C2C2E"), ink: P("#1C1C1E", "#F2F2F7"), gray: P("#1C1C1EB3", "#F2F2F7B3"), accent: BLUE });
const TRACK = { color: ink, opacity: 0.15 };
const MINE = { privacy: true, monospacedDigit: true };

// What the widget shows, from the feed and today's date.
function facts(ctx) {
  const d = ctx.state.data, today = dayOf(ctx.now, ctx.timeZone);
  if (!d) return null;
  const left = iso => { const day = dayOf(iso, "UTC"); return isNaN(day) ? null : Math.max(0, day - today); };
  const cashDays = left(d.cashEnd), cardDays = left(d.cardEnd), goal = d.goalMonths > 0 ? d.goalMonths : 4;
  const bills = (Array.isArray(d.bills) ? d.bills : []).filter(b => b && typeof b.name === "string" && dayOf(b.date, "UTC") >= today).slice(0, 40);
  return { cashDays, cardDays, goal, cash: d.cash, owed: d.owed, bills, today, stale: ctx.now - Date.parse(d.at) > 36 * 3600000, at: Date.parse(d.at),
    cashMo: cashDays == null ? null : cashDays / MONTH, cardMo: cardDays == null ? null : cardDays / MONTH };
}
// The verdict follows the goal, as in the tracker.
function verdict(f) {
  const g = f.goal * MONTH, out = f.cashDays;
  if (out == null || out >= Math.max(g * 1.5, g + 2 * MONTH)) return { label: "Comfortable", icon: "check-circle", color: P("#1E7B34", "#30D158") };
  if (out >= g) return { label: "On track", icon: "check-circle", color: P("#1E7B34", "#30D158") };
  if (out >= g * 0.75) return { label: "Almost there", icon: "target", color: P("#8A5A00", "#FFD60A") };
  if (out >= Math.min(g * 0.5, 3 * MONTH)) return { label: "Tight", icon: "warning", color: P("#B5470B", "#FF9F0A") };
  return { label: "Urgent", icon: "warning-circle", color: P("#C4161C", "#FF453A") };
}

widget = {
  layout: 2,
  initialState: { data: null },
  refreshMinutes: 720,
  async load(ctx) {
    const d = storage.get("data", null);
    ctx.state.data = d && typeof d === "object" && !Array.isArray(d) ? d : null;
  },
  timeline(ctx) { return midnights(ctx.now); },
  render(ctx) {
    const fam = ctx.family, W = ctx.width, H = ctx.height, f = facts(ctx);
    const money = v => typeof v === "number" ? new Intl.NumberFormat(ctx.locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v) : "–";
    const mo = m => m == null ? "24+ mo" : m < 1 ? Math.round(m * MONTH) + " days" : m.toFixed(1) + " mo";
    const date = days => days == null ? "past 2 years" : sayDay(f.today + days, ctx.locale, { month: "short", day: "numeric" });
    const col = { ...root, align: "leading", spacing: 0 }, gap = Spacer({ minLength: 0 });

    if (!f) return VStack(col, second("Cash runway", 15), gap,
      Icon("hourglass", { font: 40, style: "duotone", color: BLUE, fill: TRACK, label: "Runway" }),
      t("No data yet", 15, "semibold", { padding: { top: 8 } }), second("From your tracker", 13), gap);

    const v = verdict(f);
    const heroMo = f.cashMo == null ? "24+" : f.cashMo < 1 ? String(f.cashDays) : f.cashMo.toFixed(1);
    const heroUnit = f.cashMo != null && f.cashMo < 1 ? (f.cashDays === 1 ? "day" : "days") : fam === "small" ? "mo" : "months";
    const hero = (size, unit = 15) => HStack({ spacing: 6, align: "baseline" },
      t(heroMo, size, "bold", { contentTransition: "numericText", accentable: true, privacy: true }), t(heroUnit, unit, "semibold", { color: second().color }));
    const until = (font = 15) => second(f.cashDays == null ? "Cash lasts 2+ years" : "Cash to " + date(f.cashDays), font, { privacy: true, padding: { top: 4 } });
    const state = (font = 15) => HStack({ spacing: 4 }, Icon(v.icon, { font: 17, weight: "semibold", color: v.color }), t(v.label, font, "semibold", { color: v.color, privacy: true }));
    // The bar: cash months in blue, the extra months the card buys in pale blue, a tick at the goal.
    const bar = (w, h) => {
      const top = Math.max(f.goal + 1, f.cardMo ?? 0, f.cashMo ?? f.goal * 2), x = m => Math.min(w, Math.max(0, (m ?? top) / top * w));
      return ZStack({ align: "leading", width: w, height: h + 6, label: "Months of runway against the goal" },
        Capsule({ fill: TRACK, width: w, height: h }),
        f.cardMo != null ? Capsule({ fill: { color: BLUE, opacity: 0.35 }, width: Math.max(h, x(f.cardMo)), height: h, privacy: true }) : null,
        Capsule({ fill: BLUE, width: Math.max(h, x(f.cashMo)), height: h, privacy: true, accentable: true }),
        RoundedRectangle({ radius: 1, fill: ink, width: 2, height: h + 6, offset: { x: Math.min(w - 2, x(f.goal) - 1) } }));
    };
    const age = f.stale ? HStack({ spacing: 4 }, Icon("clock", { font: 17, color: second().color, label: "Old numbers" }), second("As of " + sayDay(dayOf(f.at, ctx.timeZone), ctx.locale, { month: "short", day: "numeric" }), 15)) : null;

    if (fam === "small") return VStack(col, second("Cash runway", 15), hero(34), until(15), gap, bar(122, 8), gap,
      f.stale ? age : state(15));

    // Medium head: hero at the left, the other numbers at the right.
    const fact = (label, value) => HStack({ spacing: 8, maxWidth: "infinity" }, second(label, 15, LEFT), t(value, 15, "semibold", { ...MINE }));
    const headH = 122, lw = 130;
    const left = VStack({ align: "leading", spacing: 0, width: lw, height: headH, frameAlign: "topLeading" },
      second("Cash runway", 15), hero(34), until(15), gap, bar(lw - 12, 8), gap, f.stale ? age : state(15));
    const right = VStack({ align: "leading", spacing: 0, height: headH, ...LEFT, frameAlign: "topLeading" },
      second("With card", 15), t(f.cardDays == null ? "24+ mo" : mo(f.cardMo) + " · to " + date(f.cardDays), 15, "semibold", { ...MINE, padding: { top: 8 } }), gap,
      VStack({ spacing: 8 }, fact("Cash", money(f.cash)), fact("Card owed", money(f.owed))));
    const head = HStack({ spacing: 12, align: "top", height: headH }, left, right);
    if (fam === "medium") return VStack(col, head);

    // The bills: 1 line each, name, date, amount.
    const room = fam === "extraWide" ? H - 40 : H - 40 - headH - 16 - (fam === "extraLarge" ? 92 : 0);
    const n = Math.max(1, Math.min(12, Math.floor((room - 36) / (fam === "extraWide" ? 40 : 34)))), rowH = (room - 36) / n;
    const row = b => HStack({ spacing: 8, height: rowH, maxWidth: "infinity" },
      t(b.name, 15, "semibold", { ...LEFT, lineLimit: 1 }),
      second(sayDay(dayOf(b.date, "UTC"), ctx.locale, { month: "short", day: "numeric" }), 15, { width: 56, frameAlign: "trailing", monospacedDigit: true }),
      t(money(b.amount), 15, "regular", { width: 70, frameAlign: "trailing", ...MINE }));
    const list = f.bills.length
      ? List({ id: "bills", spacing: 0 }, Header({ height: 36 }, t("Coming up", 17, "semibold", { ...LEFT, minScale: 0.8 })), f.bills.map(row))
      : VStack({ spacing: 6, ...FULL }, Icon("calendar", { font: 28, style: "duotone", color: BLUE, fill: TRACK, label: "Calendar" }), second("No bills listed", 15));

    // Extra large: the road ahead, from today to the day the card runs out.
    const road = () => {
      const w = W - 40 - 8, end = Math.max(f.cardDays ?? 0, f.cashDays ?? 0, Math.round(f.goal * MONTH) + 30), x = d => Math.min(w, d / end * w);
      const mark = (d, label, color) => VStack({ align: "leading", spacing: 2, offset: { x: Math.min(w - 90, Math.max(0, x(d) - 1)) } },
        Rectangle({ fill: color, width: 2, height: 14 }), second(label, 13, { privacy: true }));
      return VStack({ align: "leading", spacing: 6, height: 92, maxWidth: "infinity", padding: { top: 8 } }, second("The road ahead", 13),
        ZStack({ align: "topLeading", width: w, height: 56 },
          Capsule({ fill: TRACK, width: w, height: 6 }),
          Capsule({ fill: BLUE, width: Math.max(6, x(f.cashDays ?? end)), height: 6, privacy: true }),
          Group({ offset: { y: 6 } }, mark(f.cashDays ?? end, "Cash " + date(f.cashDays), BLUE)),
          f.cardDays != null ? Group({ offset: { y: 30 } }, mark(f.cardDays, "Card " + date(f.cardDays), ink)) : null));
    };

    if (fam === "extraWide") {
      const big = VStack({ align: "leading", spacing: 0, ...FULL },
        second("Cash runway", 17), hero(48, 17), until(17), Spacer({ minLength: 12 }), bar((W - 40 - 8 - 32) / 2, 10), Spacer({ minLength: 12 }),
        VStack({ spacing: 6 }, fact("With card", mo(f.cardMo) + " · " + date(f.cardDays)), fact("Cash", money(f.cash)), fact("Card owed", money(f.owed))), gap, f.stale ? age : state(15));
      return HStack({ ...root, spacing: 32, align: "top" }, VStack({ ...FULL }, big), VStack({ ...FULL }, list));
    }
    return VStack(col, head, Rectangle({ fill: "clear", height: 16 }), fam === "extraLarge" ? road() : null, list);
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => {
      const f = facts(ctx);
      if (!f) return Gauge({ value: 0, max: 4, valueLabel: "–", label: "Runway", style: "circularCapacity" });
      return Gauge({ value: Math.min(f.cashMo ?? f.goal, f.goal), max: f.goal, valueLabel: f.cashMo == null ? "24+" : f.cashMo.toFixed(1), label: "mo", style: "circularCapacity", privacy: true });
    },
    rectangular: ctx => {
      const f = facts(ctx);
      if (!f) return VStack({ align: "leading", spacing: 0, ...LEFT }, Text("Runway", { font: 15, weight: "semibold" }), Text("No numbers yet", { font: 15, lineLimit: 1, minScale: 0.6 }));
      const end = f.cashDays == null ? "2+ years" : sayDay(f.today + f.cashDays, ctx.locale, { month: "short", day: "numeric" });
      return VStack({ align: "leading", spacing: 3, ...LEFT }, Text("Runway", { font: 15, weight: "semibold" }),
        Text((f.cashMo == null ? "24+" : f.cashMo.toFixed(1)) + " mo · cash to " + end, { font: 15, lineLimit: 1, minScale: 0.6, privacy: true }),
        Progress({ value: Math.min(f.cashMo ?? f.goal, f.goal), total: f.goal, privacy: true }));
    },
    inline: ctx => {
      const f = facts(ctx);
      if (!f) return Text("Runway: waiting");
      return Text("Runway " + (f.cashMo == null ? "24+" : f.cashMo.toFixed(1)) + " mo", { lineLimit: 1, privacy: true });
    },
  },
};
