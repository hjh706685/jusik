/**
 * 프론트엔드 ↔ FastAPI 백엔드 연결 설정
 * start.bat 으로 실행하면 같은 주소(8000)에서 사이트+API가 함께 동작합니다.
 */
const API_BASE =
  window.location.protocol.startsWith("http")
    ? window.location.origin
    : "http://127.0.0.1:8000";

/**
 * 백엔드에서 OHLCV 캔들 배열을 가져옵니다.
 */
async function apiFetchOHLCV(symbol, range = "1y", interval = "1d") {
  const url = `${API_BASE}/api/market/candles?symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`candles_http_${res.status}`);
  const data = await res.json();
  return Array.isArray(data?.candles) ? data.candles : [];
}

/**
 * 백엔드에서 종목 요약(재무 지표)을 가져옵니다.
 */
async function apiFetchQuoteSummary(symbol) {
  const url = `${API_BASE}/api/market/quote-summary?symbol=${encodeURIComponent(symbol)}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.json();
}

/**
 * 최근 1개월 종가만 필요할 때 (간단 조회용)
 */
async function apiFetchMonthlyClosePrices(symbol) {
  const url = `${API_BASE}/prices/${encodeURIComponent(symbol)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`prices_http_${res.status}`);
  return res.json();
}

/**
 * 백엔드 서버가 켜져 있는지 확인
 */
async function apiHealthCheck() {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) return false;
    const data = await res.json();
    return data?.ok === true;
  } catch {
    return false;
  }
}
