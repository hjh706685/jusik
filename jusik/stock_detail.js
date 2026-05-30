function el(id) {
  return document.getElementById(id);
}

function avg(arr) {
  if (!arr || arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr) {
  if (!arr || arr.length < 2) return 0;
  const m = avg(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / (arr.length - 1));
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** Lightweight Charts 일봉은 UTC 기준 YYYY-MM-DD 문자열이 가장 안정적입니다 (숫자 타임스탬프 공백 버그 방지). */
function toUtcDayString(time) {
  if (typeof time === "string" && /^\d{4}-\d{2}-\d{2}$/.test(time)) return time;
  const sec = Number(time);
  if (!Number.isFinite(sec)) return null;
  const d = new Date(sec * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeCandles(raw) {
  const byDay = new Map();
  for (const c of raw || []) {
    const time = toUtcDayString(c.time);
    if (!time) continue;
    const o = Number(c.open);
    const h = Number(c.high);
    const l = Number(c.low);
    const cl = Number(c.close);
    const v = Number(c.volume ?? 0);
    if (![o, h, l, cl].every(Number.isFinite)) continue;
    if (!(cl > 0) || h < l) continue;
    byDay.set(time, {
      time,
      open: o,
      high: Math.max(h, l),
      low: Math.min(h, l),
      close: cl,
      volume: Number.isFinite(v) ? Math.max(0, v) : 0,
    });
  }
  return Array.from(byDay.values()).sort((a, b) => a.time.localeCompare(b.time));
}

function maFromCandles(data, period, valueKey = "close") {
  const out = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) continue;
    const slice = data.slice(i - period + 1, i + 1).map((x) => x[valueKey]);
    out.push({ time: data[i].time, value: avg(slice) });
  }
  return out;
}

const KOREAN_UP = "#e53935";
const KOREAN_DOWN = "#1e88e5";

const chartState = {
  chartType: "candlestick",
  range: "1Y",
  zoom: 1,
  showVolume: true,
  showMA5: true,
  showMA20: true,
  showBB: false,
};

function pickRaw(v) {
  if (typeof v === "number") return v;
  if (v && typeof v.raw === "number") return v.raw;
  return null;
}

async function fetchQuoteSummary(symbol) {
  try {
    return await apiFetchQuoteSummary(symbol);
  } catch {
    return null;
  }
}

function toK(v) {
  return v == null ? "N/A" : `${Number(v).toFixed(1)}%`;
}

function setTypeToolbarActive(type) {
  el("typeCandleBtn")?.classList.toggle("btnToolbarActive", type === "candlestick");
  el("typeAreaBtn")?.classList.toggle("btnToolbarActive", type === "area");
  el("typeLineBtn")?.classList.toggle("btnToolbarActive", type === "line");
}

function createChart(candles, candleByTime) {
  const chartEl = el("priceChart");
  const tip = el("chartTooltip");
  const surf = el("chartSurface");
  chartEl.innerHTML = "";

  if (typeof LightweightCharts === "undefined") {
    throw new Error("Lightweight Charts 로드 실패");
  }

  const chart = LightweightCharts.createChart(chartEl, {
    autoSize: true,
    layout: { background: { color: "#ffffff" }, textColor: "#334155" },
    rightPriceScale: { visible: true, borderColor: "rgba(148,163,184,.4)" },
    timeScale: {
      borderColor: "rgba(148,163,184,.4)",
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 4,
    },
    grid: {
      vertLines: { color: "rgba(148,163,184,.28)", style: LightweightCharts.LineStyle.Dashed },
      horzLines: { color: "rgba(148,163,184,.28)", style: LightweightCharts.LineStyle.Dashed },
    },
    crosshair: {
      mode: LightweightCharts.CrosshairMode.Normal,
      vertLine: { width: 1, color: "rgba(37,99,235,.45)", style: LightweightCharts.LineStyle.Dashed },
      horzLine: { width: 1, color: "rgba(37,99,235,.45)", style: LightweightCharts.LineStyle.Dashed },
    },
    localization: { locale: "ko-KR" },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
  });

  let priceSeries = null;
  const lineOrAreaData = candles.map((c) => ({ time: c.time, value: c.close }));

  if (chartState.chartType === "line") {
    priceSeries = chart.addLineSeries({
      color: "#2563eb",
      lineWidth: 2,
      priceLineVisible: true,
      lastValueVisible: true,
    });
    priceSeries.setData(lineOrAreaData);
  } else if (chartState.chartType === "area") {
    priceSeries = chart.addAreaSeries({
      lineColor: "#2563eb",
      lineWidth: 2,
      topColor: "rgba(37,99,235,.32)",
      bottomColor: "rgba(37,99,235,.04)",
      priceLineVisible: true,
      priceLineColor: "#2563eb",
      lastValueVisible: true,
    });
    priceSeries.setData(lineOrAreaData);
  } else {
    priceSeries = chart.addCandlestickSeries({
      upColor: KOREAN_UP,
      downColor: KOREAN_DOWN,
      borderVisible: true,
      borderUpColor: KOREAN_UP,
      borderDownColor: KOREAN_DOWN,
      wickUpColor: KOREAN_UP,
      wickDownColor: KOREAN_DOWN,
      priceLineVisible: true,
      lastValueVisible: true,
    });
    priceSeries.setData(
      candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );
  }

  if (chartState.showVolume) {
    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time,
        value: c.volume || 0,
        color: c.close >= c.open ? "rgba(229,57,53,.45)" : "rgba(30,136,229,.45)",
      }))
    );
    const volMa = chart.addLineSeries({
      color: "#64748b",
      lineWidth: 1,
      priceScaleId: "",
      scaleMargins: { top: 0.82, bottom: 0 },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volMa.setData(maFromCandles(candles, 20, "volume"));
  }

  if (chartState.showMA5) {
    const ma5 = chart.addLineSeries({
      color: "#fb8c00",
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    ma5.setData(maFromCandles(candles, 5));
  }
  if (chartState.showMA20) {
    const ma20 = chart.addLineSeries({
      color: "#43a047",
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    ma20.setData(maFromCandles(candles, 20));
  }

  if (chartState.showBB) {
    const up = [];
    const dn = [];
    for (let i = 19; i < candles.length; i++) {
      const basis = candles.slice(i - 19, i + 1).map((x) => x.close);
      const m = avg(basis);
      const s = std(basis);
      up.push({ time: candles[i].time, value: m + 2 * s });
      dn.push({ time: candles[i].time, value: m - 2 * s });
    }
    const bbU = chart.addLineSeries({
      color: "rgba(100,116,139,.75)",
      lineWidth: 1,
      lineStyle: LightweightCharts.LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const bbD = chart.addLineSeries({
      color: "rgba(100,116,139,.75)",
      lineWidth: 1,
      lineStyle: LightweightCharts.LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    bbU.setData(up);
    bbD.setData(dn);
  }

  const timeKey = (t) => {
    if (t == null) return null;
    if (typeof t === "string") return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : toUtcDayString(t);
    if (typeof t === "object" && "year" in t && "month" in t && "day" in t) {
      const y = t.year;
      const m = String(t.month).padStart(2, "0");
      const d = String(t.day).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return toUtcDayString(t);
  };

  chart.subscribeCrosshairMove((param) => {
    const legend = el("ohlcLegend");
    if (!tip || !surf || !legend) return;

    if (!param || param.point === undefined || param.time === undefined) {
      tip.hidden = true;
      legend.textContent = "십자선을 움직이면 OHLCV가 표시됩니다.";
      return;
    }

    const key = timeKey(param.time);
    const row = key ? candleByTime.get(key) : null;
    if (!row) {
      tip.hidden = true;
      return;
    }

    legend.textContent = `${row.symbol || ""} ${row.time}  시 ${row.open.toFixed(2)}  고 ${row.high.toFixed(2)}  저 ${row.low.toFixed(2)}  종 ${row.close.toFixed(2)}  거래량 ${Math.round(row.volume || 0).toLocaleString()}`;

    tip.hidden = false;
    tip.textContent = `${row.time}\n시 ${row.open.toFixed(2)} · 고 ${row.high.toFixed(2)} · 저 ${row.low.toFixed(2)} · 종 ${row.close.toFixed(2)}\n거래량 ${Math.round(row.volume || 0).toLocaleString()}`;

    const pad = 12;
    let x = param.point.x + pad;
    let y = param.point.y + pad;
    const tw = tip.offsetWidth || 200;
    const th = tip.offsetHeight || 72;
    const cw = surf.clientWidth;
    const ch = surf.clientHeight;
    if (x + tw > cw - 4) x = Math.max(4, param.point.x - tw - 8);
    if (y + th > ch - 4) y = Math.max(4, param.point.y - th - 8);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  });

  chart.timeScale().fitContent();
  return chart;
}

function applyRange(chart, candles) {
  const n = candles.length;
  let bars = n;
  if (chartState.range === "1M") bars = 22;
  if (chartState.range === "1H") bars = 5;
  if (chartState.range === "1D") bars = 30;
  if (chartState.range === "1W") bars = 120;
  bars = Math.max(10, Math.round(bars / chartState.zoom));
  const from = Math.max(0, n - bars);
  if (candles[from] && candles[n - 1]) {
    chart.timeScale().setVisibleRange({ from: candles[from].time, to: candles[n - 1].time });
  }
}

function calcMetrics(candles) {
  const closes = candles.map((x) => x.close);
  const ret = ((closes[closes.length - 1] - closes[0]) / closes[0]) * 100;
  const daily = [];
  for (let i = 1; i < closes.length; i++) daily.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  const vol = std(daily) * Math.sqrt(252) * 100;
  const ma20 = avg(closes.slice(-20));
  const ma60 = closes.length >= 60 ? avg(closes.slice(-60)) : avg(closes);
  return { ret, vol, trend: ma20 >= ma60 ? "상승" : "하락" };
}

/** 더미 OHLCV (로컬 테스트용). */
function buildDummyCandles(days = 120) {
  const out = [];
  let px = 100;
  const now = Date.now();
  for (let i = days; i >= 0; i--) {
    const sec = Math.floor((now - i * 86400000) / 1000);
    const ch = (Math.random() - 0.48) * 3;
    const o = px;
    px = Math.max(10, px + ch);
    const c = px;
    const h = Math.max(o, c) + Math.random() * 2;
    const l = Math.min(o, c) - Math.random() * 2;
    const t = toUtcDayString(sec);
    if (t) out.push({ time: t, open: o, high: h, low: l, close: c, volume: Math.round(1e6 * (0.5 + Math.random())) });
  }
  return out;
}

function bindControls(payload, candles, candleByTime) {
  let chart = null;
  try {
    chart = createChart(candles, candleByTime);
    applyRange(chart, candles);
  } catch (e) {
    el("chartMeta").textContent = `차트 초기화 오류: ${e.message || e}`;
    return;
  }

  const rerender = () => {
    try {
      chart.remove();
    } catch {}
    try {
      chart = createChart(candles, candleByTime);
      applyRange(chart, candles);
    } catch (e) {
      el("chartMeta").textContent = `차트 오류: ${e.message || e}`;
    }
  };

  el("range1m")?.addEventListener("click", () => {
    chartState.range = "1M";
    applyRange(chart, candles);
  });
  el("range1h")?.addEventListener("click", () => {
    chartState.range = "1H";
    applyRange(chart, candles);
  });
  el("range1d")?.addEventListener("click", () => {
    chartState.range = "1D";
    applyRange(chart, candles);
  });
  el("range1w")?.addEventListener("click", () => {
    chartState.range = "1W";
    applyRange(chart, candles);
  });
  el("range1y")?.addEventListener("click", () => {
    chartState.range = "1Y";
    applyRange(chart, candles);
  });
  el("zoomInBtn")?.addEventListener("click", () => {
    chartState.zoom = clamp(chartState.zoom * 1.2, 1, 8);
    applyRange(chart, candles);
  });
  el("zoomOutBtn")?.addEventListener("click", () => {
    chartState.zoom = clamp(chartState.zoom / 1.2, 1, 8);
    applyRange(chart, candles);
  });

  el("typeCandleBtn")?.addEventListener("click", () => {
    chartState.chartType = "candlestick";
    setTypeToolbarActive("candlestick");
    rerender();
  });
  el("typeAreaBtn")?.addEventListener("click", () => {
    chartState.chartType = "area";
    setTypeToolbarActive("area");
    rerender();
  });
  el("typeLineBtn")?.addEventListener("click", () => {
    chartState.chartType = "line";
    setTypeToolbarActive("line");
    rerender();
  });

  el("toggleVolume")?.addEventListener("change", (e) => {
    chartState.showVolume = e.target.checked;
    rerender();
  });
  el("toggleMA5")?.addEventListener("change", (e) => {
    chartState.showMA5 = e.target.checked;
    rerender();
  });
  el("toggleMA20")?.addEventListener("change", (e) => {
    chartState.showMA20 = e.target.checked;
    rerender();
  });
  el("toggleBB")?.addEventListener("change", (e) => {
    chartState.showBB = e.target.checked;
    rerender();
  });
  el("indicatorBtn")?.addEventListener("click", () => {
    chartState.showBB = !chartState.showBB;
    const bb = el("toggleBB");
    if (bb) bb.checked = chartState.showBB;
    rerender();
  });

  el("chartSearch")?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const v = e.target.value.trim().toUpperCase();
    if (v) {
      localStorage.setItem("pending_symbol_search", v);
      window.location.href = "./recommend.html";
    }
  });

  setTypeToolbarActive(chartState.chartType);
  el("chartMeta").textContent =
    "캔들·MA5·MA20·거래량 · 마우스 드래그 이동 · 휠·핀치 줌 · 십자선 툴팁 (데이터 일자는 UTC 기준 YYYY-MM-DD 정규화)";
}

function easyBeta(beta) {
  return `시장 평균 대비 약 ${beta.toFixed(1)}배 크게 움직이는 변동성 구간임`;
}

function isProvidedMetric(v) {
  return v != null && Number.isFinite(v);
}

function valuationStatus(per, pbr, roe, rev, debt) {
  const missingCount = [per, pbr, roe, rev, debt].filter((x) => !isProvidedMetric(x)).length;
  if (missingCount >= 3) {
    return "- <b>재무 데이터 미제공 구간</b>으로 해석해야 하며, 실적보다 테마·기대감 중심 변동성 장세 가능성이 높음\n- 숫자 근거가 약한 구간이므로 분할 접근과 손절 기준 사전 설정이 필요함";
  }
  return "- <b>핵심 재무 지표 일부 확인 가능 구간</b>으로 해석 가능함\n- 실적·현금흐름과 차트 추세를 함께 점검하는 접근이 유효함";
}

function fitScore(profileKey, metrics, beta) {
  let s = 60;
  if (profileKey === "aggressive") s += beta >= 1.5 ? 18 : -10;
  else if (profileKey === "active") s += beta >= 1.1 ? 12 : -6;
  else if (profileKey === "neutral") s += beta >= 0.9 && beta <= 1.1 ? 10 : -6;
  else if (profileKey === "stability") s += beta <= 0.8 ? 10 : -8;
  else s += beta <= 0.6 ? 12 : -10;
  s += clamp(metrics.ret, -20, 20) * 0.3;
  s -= Math.max(0, metrics.vol - 45) * 0.25;
  return clamp(Math.round(s), 1, 100);
}

async function init() {
  const raw = localStorage.getItem("jusik_selected_stock");
  if (!raw) {
    el("detailTitle").textContent = "선택된 종목이 없습니다.";
    return;
  }
  const payload = JSON.parse(raw);
  const rec = payload.selected || {};
  let candles = normalizeCandles(Array.isArray(rec.candles) ? rec.candles : []);
  let usedDummyCandles = false;

  if (candles.length < 30) {
    candles = buildDummyCandles(160);
    usedDummyCandles = true;
    rec.symbol = rec.symbol || "DUMMY";
    rec.name = rec.name || "더미 종목";
    rec.classType = rec.classType || "데모";
    rec.beta = Number.isFinite(rec.beta) ? rec.beta : 1;
    rec.theme = rec.theme || "데모";
  }

  candles.forEach((c) => {
    c.symbol = rec.symbol;
  });
  const candleByTime = new Map(candles.map((c) => [c.time, c]));
  const metrics = calcMetrics(candles);

  el("detailTitle").textContent = `${rec.symbol} 상세 분석`;
  el("detailSubtitle").textContent = usedDummyCandles
    ? `${payload.typeLabel || ""} · ${rec.name} · 차트 데이터 부족 → 더미 OHLCV 표시 (실데이터는 추천 목록에서 종목 다시 열기)`
    : `${payload.typeLabel} 관점 · ${rec.name} · ${rec.classType}`;

  bindControls(payload, candles, candleByTime);

  const summary = await fetchQuoteSummary(rec.symbol);
  const per = pickRaw(summary?.summaryDetail?.trailingPE);
  const pbr = pickRaw(summary?.defaultKeyStatistics?.priceToBook);
  const roe = pickRaw(summary?.financialData?.returnOnEquity);
  const rev = pickRaw(summary?.financialData?.revenueGrowth);
  const debt = pickRaw(summary?.financialData?.debtToEquity);
  const business = summary?.assetProfile?.longBusinessSummary || `${rec.theme} 중심 사업`;

  el("overviewText").innerHTML =
    `■ [핵심 요약]\n` +
    `- 현재 종목은 <b>${rec.theme}</b> 테마 중심 기대감이 강한 구간으로 해석됨\n` +
    `- 최근 1년 수익률은 <b>${toK(metrics.ret)}</b> 수준으로 확인됨\n` +
    `- 가격 흔들림은 <b>연환산 ${toK(metrics.vol)}</b> 수준으로 비교적 큰 편임\n\n` +
    `■ [기업 개요 및 특성]\n` +
    `- 사업 핵심은 ${business.slice(0, 180)}${business.length > 180 ? "…" : ""} 중심으로 요약됨\n` +
    `- 업종 포지션은 <b>${rec.classType} / ${rec.theme}</b> 성격이 강한 종목임\n` +
    `- <b>베타 ${rec.beta.toFixed(1)}</b>는 ${easyBeta(rec.beta)}\n` +
    `- 시장 대비 탄력은 크지만 하락 구간 체감 손실도 커질 수 있음`;

  el("quantText").innerHTML =
    `■ [정량 체크 포인트]\n` +
    `- <b>PER:</b> ${per && per > 0 ? per.toFixed(1) : "N/A"}\n` +
    `- <b>PBR:</b> ${pbr && pbr > 0 ? pbr.toFixed(1) : "N/A"}\n` +
    `- <b>ROE:</b> ${roe != null ? `${(roe * 100).toFixed(1)}%` : "N/A"}\n` +
    `- <b>매출 증가율:</b> ${rev != null ? `${(rev * 100).toFixed(1)}%` : "N/A"}\n` +
    `- <b>부채비율(D/E):</b> ${debt != null ? debt.toFixed(1) : "N/A"}\n` +
    `${valuationStatus(per, pbr, roe, rev, debt)}`;

  el("riskText").innerHTML =
    `■ [투자 리스크 (주의사항)]\n` +
    `- 시장 기대치 하회(실적 쇼크) 발생 시 단기 급락 가능성이 커질 수 있음\n` +
    `- 기업 가치 대비 고평가 구간 진입 시 변동성 확대 가능성이 높아짐\n` +
    `- 금리 상승·유동성 축소 구간에서는 성장주 프리미엄 약화가 나타날 수 있음\n` +
    `- 손절 기준·분할 매수 구간·총 투자 비중을 사전에 정해두는 관리가 필요함`;

  el("outlookText").innerHTML =
    `■ [차트 분석 및 매매 전략]\n` +
    `- 최근 추세는 <b>${metrics.trend}</b> 흐름으로 분류됨\n` +
    `- MA5가 MA20 위로 안착하면 <b>단기 상승 전환점</b> 가능성으로 해석 가능함\n` +
    `- MA5가 MA20 아래로 이탈하면 <b>단기 매수세 약화 신호</b>로 판단 가능함\n` +
    `- ${metrics.trend === "상승" ? "상승 추세 구간에서는 눌림목 분할 진입이 유효한 전략이 될 수 있음" : "하락 추세 구간에서는 추세 전환 확인 후 진입하는 보수적 전략이 유리함"}\n` +
    `- 거래량 증가를 동반한 돌파 여부를 반드시 함께 확인해야 신뢰도 높은 매매가 가능함`;

  const score = fitScore(payload.profileKey || "neutral", metrics, rec.beta || 1);
  el("fitScoreText").innerHTML =
    `■ [투자자 성향 부합도]\n` +
    `- 현재 성향 기준 적합도는 <b>${score}점 / 100점</b>으로 산출됨\n` +
    `- ${score >= 75 ? "성향과의 방향성은 비교적 맞는 편으로 평가됨" : "성향 대비 변동성 부담이 있어 비중 조절이 필요함"}\n` +
    `- 본 점수는 학습용 참고 지표이며 실제 매수·매도 판단은 본인 책임 하에 진행해야 함`;

  el("backBtn")?.addEventListener("click", () => (window.location.href = "./recommend.html"));
}

init();
