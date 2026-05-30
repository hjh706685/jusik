function el(id) {
  return document.getElementById(id);
}

const TYPE_MAP = [
  { keyword: "공격투자형", profile: "aggressive" },
  { keyword: "적극투자형", profile: "active" },
  { keyword: "위험중립형", profile: "neutral" },
  { keyword: "안정추구형", profile: "stability" },
  { keyword: "안정형", profile: "conservative" },
];

const PROFILE_CONFIG = {
  aggressive: {
    typeLabel: "공격투자형 (Aggressive)",
    allocationHint: { low_v: 10, dividend: 10, high_v: 80 },
    universe: ["TQQQ", "SOXL", "MSTR", "COIN", "PLTR", "SMCI", "CRSP", "ARKK"],
  },
  active: {
    typeLabel: "적극투자형 (Active)",
    allocationHint: { low_v: 20, dividend: 20, high_v: 60 },
    universe: ["NVDA", "MSFT", "AMZN", "META", "TSLA", "AVGO", "JPM", "CAT"],
  },
  neutral: {
    typeLabel: "위험중립형 (Risk-Neutral)",
    allocationHint: { low_v: 40, dividend: 35, high_v: 25 },
    universe: ["SPY", "QQQM", "VYM", "AAPL", "KO", "PEP", "JNJ", "XLF"],
  },
  stability: {
    typeLabel: "안정추구형 (Stability-Seeking)",
    allocationHint: { low_v: 50, dividend: 40, high_v: 10 },
    universe: ["SCHD", "VIG", "PG", "JNJ", "T", "BND", "LQD", "XLV"],
  },
  conservative: {
    typeLabel: "안정형 (Conservative)",
    allocationHint: { low_v: 60, dividend: 30, high_v: 10 },
    universe: ["SGOV", "SHY", "BIL", "MINT", "XLU", "DUK", "SO", "JPM"],
  },
};

const META = {
  TQQQ: { name: "ProShares UltraPro QQQ", classType: "레버리지 ETF", beta: 2.7, theme: "레버리지/반도체" },
  SOXL: { name: "Direxion Daily Semiconductor Bull 3X", classType: "레버리지 ETF", beta: 2.9, theme: "레버리지/반도체" },
  MSTR: { name: "MicroStrategy", classType: "암호화폐 관련주", beta: 2.8, theme: "암호화폐/AI" },
  COIN: { name: "Coinbase Global", classType: "암호화폐 관련주", beta: 2.5, theme: "암호화폐" },
  PLTR: { name: "Palantir Technologies", classType: "AI 성장주", beta: 1.9, theme: "AI 소프트웨어" },
  SMCI: { name: "Super Micro Computer", classType: "AI 인프라 성장주", beta: 2.1, theme: "AI 인프라" },
  CRSP: { name: "CRISPR Therapeutics", classType: "바이오 테마주", beta: 1.8, theme: "바이오" },
  ARKK: { name: "ARK Innovation ETF", classType: "테마 성장 ETF", beta: 1.7, theme: "혁신/AI" },
  NVDA: { name: "NVIDIA", classType: "대형 성장주", beta: 1.7, theme: "AI 반도체" },
  MSFT: { name: "Microsoft", classType: "대형 성장주", beta: 1.2, theme: "클라우드/AI" },
  AMZN: { name: "Amazon", classType: "플랫폼 성장주", beta: 1.3, theme: "클라우드/소비" },
  META: { name: "Meta Platforms", classType: "대형 성장주", beta: 1.4, theme: "광고/AI" },
  TSLA: { name: "Tesla", classType: "경기 민감 성장주", beta: 1.9, theme: "전기차" },
  AVGO: { name: "Broadcom", classType: "성장+가치", beta: 1.2, theme: "반도체" },
  JPM: { name: "JPMorgan", classType: "가치주", beta: 1.1, theme: "금융" },
  CAT: { name: "Caterpillar", classType: "경기 민감 가치주", beta: 1.2, theme: "산업재" },
  SPY: { name: "SPDR S&P 500 ETF", classType: "시장대표 ETF", beta: 1.0, theme: "지수" },
  QQQM: { name: "Invesco NASDAQ 100 ETF", classType: "성장 ETF", beta: 1.1, theme: "나스닥" },
  VYM: { name: "Vanguard High Dividend Yield ETF", classType: "배당 ETF", beta: 0.9, theme: "배당" },
  AAPL: { name: "Apple", classType: "대형 성장주", beta: 1.0, theme: "빅테크" },
  KO: { name: "Coca-Cola", classType: "배당주", beta: 0.6, theme: "필수소비재" },
  PEP: { name: "PepsiCo", classType: "배당주", beta: 0.6, theme: "필수소비재" },
  JNJ: { name: "Johnson & Johnson", classType: "방어주", beta: 0.6, theme: "헬스케어" },
  XLF: { name: "Financial Select Sector SPDR", classType: "섹터 ETF", beta: 1.0, theme: "금융섹터" },
  SCHD: { name: "Schwab U.S. Dividend Equity ETF", classType: "배당 ETF", beta: 0.8, theme: "배당귀족" },
  VIG: { name: "Vanguard Dividend Appreciation ETF", classType: "배당 성장 ETF", beta: 0.8, theme: "배당성장" },
  PG: { name: "Procter & Gamble", classType: "방어주", beta: 0.4, theme: "필수소비재" },
  T: { name: "AT&T", classType: "통신 배당주", beta: 0.6, theme: "통신" },
  BND: { name: "Vanguard Total Bond Market ETF", classType: "채권 ETF", beta: 0.2, theme: "채권" },
  LQD: { name: "Investment Grade Corp Bond ETF", classType: "회사채 ETF", beta: 0.3, theme: "회사채" },
  XLV: { name: "Health Care Select Sector SPDR", classType: "방어 섹터 ETF", beta: 0.7, theme: "헬스케어" },
  SGOV: { name: "iShares 0-3M Treasury ETF", classType: "초단기 국채 ETF", beta: 0.0, theme: "국채" },
  SHY: { name: "iShares 1-3Y Treasury ETF", classType: "단기 국채 ETF", beta: 0.1, theme: "국채" },
  BIL: { name: "SPDR 1-3M T-Bill ETF", classType: "현금성 ETF", beta: 0.0, theme: "현금성" },
  MINT: { name: "PIMCO Enhanced Short Maturity ETF", classType: "초단기 채권 ETF", beta: 0.1, theme: "채권" },
  XLU: { name: "Utilities Select Sector SPDR", classType: "유틸리티 ETF", beta: 0.6, theme: "유틸리티" },
  DUK: { name: "Duke Energy", classType: "유틸리티 주식", beta: 0.5, theme: "유틸리티" },
  SO: { name: "Southern Company", classType: "유틸리티 주식", beta: 0.5, theme: "유틸리티" },
};

const state = {
  profileKey: "neutral",
  runId: 0,
  recommendations: [],
};

function detectProfile(typeName) {
  for (const m of TYPE_MAP) if ((typeName || "").includes(m.keyword)) return m.profile;
  return "neutral";
}

function avg(arr) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr) {
  if (arr.length < 2) return 0;
  const m = avg(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / (arr.length - 1));
}

async function fetchOHLCV(symbol) {
  try {
    const candles = await apiFetchOHLCV(symbol, "1y", "1d");
    if (candles.length >= 30) return candles;
  } catch (e) {}
  return [];
}

function calcMetrics(candles) {
  const closes = candles.map((x) => x.close);
  if (closes.length < 30) return null;
  const ret = ((closes[closes.length - 1] - closes[0]) / closes[0]) * 100;
  const d = [];
  for (let i = 1; i < closes.length; i++) d.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  const vol = std(d) * Math.sqrt(252) * 100;
  const ma20 = avg(closes.slice(-20));
  const ma60 = closes.length >= 60 ? avg(closes.slice(-60)) : avg(closes);
  if (![ret, vol, ma20, ma60].every(Number.isFinite)) return null;
  return { oneYearReturnPct: ret, annualVolPct: vol, trend: ma20 >= ma60 ? "상승" : "하락" };
}

function score(profileKey, beta, metrics) {
  let s = 55 + Math.max(-20, Math.min(50, metrics.oneYearReturnPct)) * 0.4;
  s += metrics.trend === "상승" ? 8 : -4;
  if (profileKey === "aggressive") s += beta >= 1.5 ? 10 : -20;
  if (profileKey === "active") s += beta >= 1.1 ? 8 : -8;
  if (profileKey === "neutral") s += beta >= 0.9 && beta <= 1.1 ? 8 : -8;
  if (profileKey === "stability") s += beta <= 0.8 ? 8 : -10;
  if (profileKey === "conservative") s += beta <= 0.6 ? 12 : -16;
  s -= Math.max(0, metrics.annualVolPct - 40) * 0.3;
  return Math.max(1, Math.min(100, s));
}

function summaryLine(rec) {
  return `수익률 ${rec.metrics.oneYearReturnPct.toFixed(1)}% · 변동성 ${rec.metrics.annualVolPct.toFixed(1)}% · 테마 ${rec.theme} · 추세 ${rec.metrics.trend}`;
}

function openDetail(rec) {
  localStorage.setItem(
    "jusik_selected_stock",
    JSON.stringify({ profileKey: state.profileKey, typeLabel: PROFILE_CONFIG[state.profileKey].typeLabel, selected: rec, ts: Date.now() })
  );
  window.location.href = "./stock_detail.html";
}

function renderList(list, limit) {
  const wrap = el("stockList");
  if (!wrap) return;
  wrap.innerHTML = "";
  for (const rec of list.slice(0, limit)) {
    const row = document.createElement("button");
    row.className = "stockRow";
    row.type = "button";
    row.addEventListener("click", () => openDetail(rec));

    const left = document.createElement("div");
    left.className = "stockLeft";
    const sym = document.createElement("div");
    sym.className = "stockSymbol";
    sym.textContent = rec.symbol;
    const name = document.createElement("div");
    name.className = "stockName";
    name.textContent = `${rec.name} · ${rec.classType}`;
    left.appendChild(sym);
    left.appendChild(name);

    const right = document.createElement("div");
    right.className = "stockRight";
    const sc = document.createElement("div");
    sc.className = "stockScore";
    sc.textContent = rec.score.toFixed(1);
    const hint = document.createElement("div");
    hint.className = "stockHint";
    hint.textContent = `Beta ${rec.beta.toFixed(1)}`;
    right.appendChild(sc);
    right.appendChild(hint);

    const top = document.createElement("div");
    top.className = "stockRowTop";
    top.appendChild(left);
    top.appendChild(right);

    const bottom = document.createElement("div");
    bottom.className = "stockRowBottom";
    const line = document.createElement("div");
    line.className = "stockAnalysis";
    line.textContent = summaryLine(rec);
    bottom.appendChild(line);

    row.appendChild(top);
    row.appendChild(bottom);
    wrap.appendChild(row);
  }
}

function topN() {
  const n = Number(el("topNSelect")?.value || 10);
  return Number.isFinite(n) ? n : 10;
}

function setStatus(t) {
  const n = el("analysisStatus");
  if (n) n.textContent = t;
}

function applyProfileUI(parsed, profileKey) {
  const cfg = PROFILE_CONFIG[profileKey];
  el("typeName").textContent = parsed?.typeName || cfg.typeLabel;
  el("totalScore").textContent = `${parsed?.totalScore ?? "-"}점`;
  el("typeDesc").textContent = `${parsed?.desc || "설문 기반 투자 성향"}\n\n엄격 기준: ${cfg.typeLabel} 전용 유니버스만 추천합니다.`;
  const w = parsed?.weights || {};
  el("wLow").textContent = `${w.low_v ?? cfg.allocationHint.low_v}%`;
  el("wDividend").textContent = `${w.dividend ?? cfg.allocationHint.dividend}%`;
  el("wHigh").textContent = `${w.high_v ?? cfg.allocationHint.high_v}%`;
  el("logoLow").textContent = "L";
  el("logoDividend").textContent = "D";
  el("logoHigh").textContent = "H";
}

async function buildValidatedList(profileKey, limit) {
  const symbols = PROFILE_CONFIG[profileKey].universe;
  const validated = [];
  for (const symbol of symbols) {
    const meta = META[symbol];
    if (!meta) continue;
    const candles = await fetchOHLCV(symbol);
    const metrics = calcMetrics(candles);
    const valid = candles.length >= 30 && !!metrics;
    if (!valid) continue;
    validated.push({
      symbol,
      name: meta.name,
      classType: meta.classType,
      beta: meta.beta,
      theme: meta.theme,
      candles,
      prices: candles.map((x) => x.close),
      volumes: candles.map((x) => x.volume),
      metrics,
      score: score(profileKey, meta.beta, metrics),
    });
    if (validated.length >= limit) break;
  }
  return validated;
}

async function runRecommendation() {
  const limit = topN();
  const runId = Date.now();
  state.runId = runId;
  setStatus("검증 시작: 30일 데이터 + 지표 Null 여부 확인 중...");
  const list = await buildValidatedList(state.profileKey, limit);
  if (state.runId !== runId) return;
  list.sort((a, b) => b.score - a.score);
  state.recommendations = list;
  renderList(list, limit);
  localStorage.setItem("jusik_recommendation_cache", JSON.stringify({ profileKey: state.profileKey, list, ts: Date.now() }));
  setStatus(
    list.length >= limit
      ? `완료: 최근 30일 데이터/필수 지표 유효 종목 ${list.length}개`
      : `부분 완료: 조건 유효 종목 ${list.length}개만 확보됨`
  );
}

async function bootstrap() {
  let parsed = null;
  try {
    parsed = JSON.parse(localStorage.getItem("jusik_survey_result") || "null");
  } catch {}
  state.profileKey = detectProfile(parsed?.typeName || "");
  applyProfileUI(parsed, state.profileKey);

  const healthy = await apiHealthCheck();
  if (!healthy) {
    setStatus("백엔드가 꺼져 있습니다. backend 폴더에서 uvicorn main:app --reload --port 8000 실행 후 새로고침하세요.");
    return;
  }

  runRecommendation();
  el("topNSelect")?.addEventListener("change", runRecommendation);
  el("fakeNextBtn")?.addEventListener("click", runRecommendation);
  el("backBtn")?.addEventListener("click", () => (window.location.href = "./index.html"));
}

bootstrap();
