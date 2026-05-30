"""FastAPI 백엔드 서버 진입점 파일입니다.

이 서버는 프론트엔드 대신 Yahoo Finance 데이터를 조회해 주는
"중간 다리(BFF: Backend For Frontend)" 역할을 수행합니다.
"""

# FastAPI 앱 본체와 HTTP 예외 객체를 가져옵니다.
from fastapi import FastAPI, HTTPException, Query

# 브라우저 CORS 허용을 위한 미들웨어를 가져옵니다.
from fastapi.middleware.cors import CORSMiddleware

# API 응답 스키마를 명확히 하기 위해 Pydantic 모델을 사용합니다.
from pydantic import BaseModel, Field

# 타입 힌트를 위해 표준 라이브러리 typing을 사용합니다.
from typing import Any

# 날짜/시간 타입 변환에 사용합니다.
from datetime import datetime

# 환경변수(.env) 로딩을 위한 유틸입니다.
import os

# 리스트 형태 문자열 파싱에 사용합니다.
import json

# .env 파일을 자동 로드하기 위해 사용합니다.
from dotenv import load_dotenv

# Yahoo 호출의 캐싱/우회 세션을 만들기 위해 requests-cache를 사용합니다.
import requests_cache

# 요청 User-Agent를 동적으로 생성하기 위해 사용합니다.
from fake_useragent import UserAgent

# 실제 시세/종목 데이터 조회 라이브러리입니다.
import yfinance as yf
import requests

# 프로젝트 루트(HTML/CSS/JS)를 FastAPI에서 함께 서빙하기 위해 사용합니다.
from pathlib import Path
from fastapi.staticfiles import StaticFiles


# 프로젝트 루트의 .env 파일을 읽어 환경변수를 프로세스에 로드합니다.
load_dotenv()


# -----------------------------
# 앱/환경 기본 설정
# -----------------------------

# FastAPI 앱을 생성합니다.
app = FastAPI(
    title="Jusik Bridge API",
    description="Vanilla JS 프론트엔드에서 안전하게 Yahoo Finance 데이터를 쓰기 위한 중간 API",
    version="1.0.0",
)


def _load_allowed_origins() -> list[str]:
    """환경변수에서 CORS 허용 Origin 목록을 안전하게 읽습니다."""
    # JSON 배열 형태(예: ["http://127.0.0.1:8080","http://localhost:8080"])를 우선 지원합니다.
    raw_json = os.getenv("FRONTEND_ORIGINS_JSON", "").strip()
    if raw_json:
        try:
            parsed = json.loads(raw_json)
            if isinstance(parsed, list):
                # 각 값을 문자열로 강제 변환 후 공백 제거합니다.
                return [str(x).strip() for x in parsed if str(x).strip()]
        except Exception:
            # JSON 파싱 실패 시 아래 기본/CSV 방식으로 자연스럽게 폴백합니다.
            pass

    # CSV 형태(예: http://127.0.0.1:8080,http://localhost:8080)도 지원합니다.
    raw_csv = os.getenv("FRONTEND_ORIGINS", "").strip()
    if raw_csv:
        return [x.strip() for x in raw_csv.split(",") if x.strip()]

    # 값이 없으면 로컬 개발에서 자주 쓰는 주소들을 기본 허용합니다.
    return [
        "http://127.0.0.1:8080",
        "http://localhost:8080",
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "http://127.0.0.1:3000",
        "http://localhost:3000",
        "http://127.0.0.1:8000",
        "http://localhost:8000",
        "null",  # index.html 을 file:// 로 열었을 때 Origin
    ]


# CORS 허용 대상 프론트엔드 주소 목록을 계산해 둡니다.
allowed_origins = _load_allowed_origins()

# 브라우저의 교차 출처 요청을 허용하기 위해 CORS 미들웨어를 등록합니다.
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,  # 허용할 프론트엔드 출처(Origin) 목록입니다.
    allow_credentials=True,  # 쿠키/인증 헤더를 쓸 수 있게 허용합니다.
    allow_methods=["*"],  # GET/POST/OPTIONS 등 모든 메서드를 허용합니다.
    allow_headers=["*"],  # Authorization, Content-Type 등 모든 헤더를 허용합니다.
)


# -----------------------------
# yfinance 세션 설정
# -----------------------------

def _build_yf_session() -> requests.Session:
    """fake-useragent 헤더가 적용된 yfinance용 일반 세션을 생성합니다."""
    # yfinance 최신 버전은 CachedSession 전달을 거부하므로 일반 requests.Session을 사용합니다.
    session = requests.Session()

    # fake-useragent로 현실적인 브라우저 User-Agent 문자열을 생성합니다.
    ua = UserAgent()

    # Yahoo 측 차단 가능성을 줄이기 위해 요청 헤더를 브라우저처럼 맞춥니다.
    session.headers.update(
        {
            "User-Agent": ua.random,  # 호출 시점 랜덤 UA를 사용합니다.
            "Accept": "application/json,text/plain,*/*",
            "Accept-Language": "en-US,en;q=0.9",
            "Connection": "keep-alive",
        }
    )
    return session


# 앱 시작 시 재사용할 세션 하나를 만듭니다(연결 재사용).
yf_session = _build_yf_session()

# yfinance가 아닌 직접 HTTP 호출(폴백 경로)에는 requests-cache를 적용합니다.
cached_http_session = requests_cache.CachedSession(
    cache_name="yf_http_cache",
    backend="sqlite",
    expire_after=int(os.getenv("YF_CACHE_EXPIRE_SECONDS", "600")),
    allowable_methods=("GET", "POST"),
    stale_if_error=True,
)

# 캐시 세션에도 동일한 헤더를 넣어 Yahoo 차단 확률을 낮춥니다.
cached_http_session.headers.update(yf_session.headers)


def _refresh_user_agent_periodically() -> None:
    """요청마다 User-Agent를 갱신해 탐지 패턴을 완화합니다."""
    try:
        # fake-useragent에서 새 UA를 가져옵니다.
        ua = UserAgent()
        # 동일 IP라도 요청 헤더 패턴이 고정되지 않게 랜덤 UA를 다시 주입합니다.
        yf_session.headers["User-Agent"] = ua.random
        cached_http_session.headers["User-Agent"] = yf_session.headers["User-Agent"]
    except Exception:
        # UA 갱신 실패는 치명적이지 않으므로 기존 헤더를 유지하고 계속 진행합니다.
        return


# -----------------------------
# 응답 모델 정의
# -----------------------------

class Candle(BaseModel):
    """캔들 1개(OHLCV)를 표현하는 모델입니다."""

    time: int = Field(..., description="UTC epoch seconds")
    open: float
    high: float
    low: float
    close: float
    volume: float


class CandlesResponse(BaseModel):
    """캔들 API 응답 모델입니다."""

    symbol: str
    range: str
    interval: str
    count: int
    candles: list[Candle]


class QuoteSummaryResponse(BaseModel):
    """프론트(stock_detail.js)와 호환되는 요약 응답 모델입니다."""

    assetProfile: dict[str, Any]
    summaryDetail: dict[str, Any]
    defaultKeyStatistics: dict[str, Any]
    financialData: dict[str, Any]


class ClosePricePoint(BaseModel):
    """날짜 + 종가 1건 (최근 1개월 종가 API용)."""

    date: str
    close: float


class PricesResponse(BaseModel):
    """GET /prices/{symbol} 응답 모델."""

    symbol: str
    count: int
    prices: list[ClosePricePoint]


# -----------------------------
# 공통 유틸 함수
# -----------------------------

def _safe_float(value: Any) -> float | None:
    """값을 float로 바꾸되 실패하면 None을 반환합니다."""
    try:
        # None, 문자열, Decimal 등 다양한 입력을 float로 통일합니다.
        num = float(value)
        # NaN 같은 비정상 숫자는 제외합니다.
        if num != num:  # NaN 판별
            return None
        return num
    except Exception:
        return None


def _as_raw_number(value: Any) -> dict[str, float] | None:
    """프론트의 pickRaw()와 맞추기 위해 {'raw': 숫자} 형태로 래핑합니다."""
    num = _safe_float(value)
    if num is None:
        return None
    return {"raw": num}


def _normalize_symbol(symbol: str) -> str:
    """티커 심볼을 대문자/공백제거 형태로 정규화합니다."""
    return symbol.strip().upper()


def _history_to_candles(history_df: Any) -> list[Candle]:
    """yfinance DataFrame 히스토리를 프론트가 쓰는 캔들 리스트로 변환합니다."""
    candles: list[Candle] = []

    # DataFrame이 비어 있으면 빈 배열 반환.
    if history_df is None or history_df.empty:
        return candles

    # 인덱스(datetime)와 OHLCV 행을 순회합니다.
    for dt_index, row in history_df.iterrows():
        # 인덱스가 pandas Timestamp가 아닐 수 있으므로 datetime으로 안전 변환합니다.
        dt = dt_index.to_pydatetime() if hasattr(dt_index, "to_pydatetime") else dt_index
        if not isinstance(dt, datetime):
            continue

        # datetime을 UTC epoch seconds 정수로 변환합니다.
        ts = int(dt.timestamp())

        # 각 수치를 float로 안전 변환합니다.
        o = _safe_float(row.get("Open"))
        h = _safe_float(row.get("High"))
        l = _safe_float(row.get("Low"))
        c = _safe_float(row.get("Close"))
        v = _safe_float(row.get("Volume")) or 0.0

        # 가격 4개가 모두 유효한 경우만 채택합니다.
        if None in (o, h, l, c):
            continue

        # 종가가 0 이하인 이상치 캔들은 제외합니다.
        if c <= 0:
            continue

        # OHLCV 한 줄을 Candle 모델로 누적합니다.
        candles.append(Candle(time=ts, open=o, high=h, low=l, close=c, volume=v))

    return candles


def _candles_from_yahoo_chart_json(payload: dict[str, Any]) -> list[Candle]:
    """Yahoo chart 원본 JSON을 Candle 리스트로 변환합니다."""
    result = payload.get("chart", {}).get("result", [])
    if not result:
        return []
    first = result[0]
    timestamps = first.get("timestamp", []) or []
    quote = ((first.get("indicators", {}) or {}).get("quote", []) or [{}])[0]
    opens = quote.get("open", []) or []
    highs = quote.get("high", []) or []
    lows = quote.get("low", []) or []
    closes = quote.get("close", []) or []
    volumes = quote.get("volume", []) or []

    candles: list[Candle] = []
    for i, ts in enumerate(timestamps):
        o = _safe_float(opens[i] if i < len(opens) else None)
        h = _safe_float(highs[i] if i < len(highs) else None)
        l = _safe_float(lows[i] if i < len(lows) else None)
        c = _safe_float(closes[i] if i < len(closes) else None)
        v = _safe_float(volumes[i] if i < len(volumes) else 0) or 0.0
        if None in (o, h, l, c):
            continue
        if c <= 0:
            continue
        candles.append(Candle(time=int(ts), open=o, high=h, low=l, close=c, volume=v))
    return candles


# 허용할 조회 range 후보입니다(프론트 요구사항 중심).
ALLOWED_RANGES = {"1mo", "3mo", "6mo", "1y", "2y", "5y", "max"}

# 허용할 조회 interval 후보입니다.
ALLOWED_INTERVALS = {"1d", "1wk", "1mo"}


# -----------------------------
# API 엔드포인트
# -----------------------------

@app.get("/prices/{symbol}", response_model=PricesResponse)
async def get_last_month_close_prices(symbol: str) -> PricesResponse:
    """티커의 최근 1개월(1mo) 일별 종가(Close)만 JSON으로 반환합니다."""
    norm_symbol = _normalize_symbol(symbol)

    try:
        _refresh_user_agent_periodically()

        # yfinance 1.4+ 는 CachedSession 전달을 거부하므로 session 없이 호출합니다.
        ticker = yf.Ticker(norm_symbol)
        history_df = ticker.history(period="1mo", interval="1d", auto_adjust=False, actions=False)

        if history_df is None or history_df.empty:
            raise HTTPException(status_code=404, detail=f"No data found for symbol '{norm_symbol}'")

        prices: list[ClosePricePoint] = []
        for dt_index, row in history_df.iterrows():
            dt = dt_index.to_pydatetime() if hasattr(dt_index, "to_pydatetime") else dt_index
            if not isinstance(dt, datetime):
                continue
            close_val = _safe_float(row.get("Close"))
            if close_val is None or close_val <= 0:
                continue
            prices.append(ClosePricePoint(date=dt.strftime("%Y-%m-%d"), close=close_val))

        if not prices:
            raise HTTPException(status_code=404, detail=f"No close prices for symbol '{norm_symbol}'")

        return PricesResponse(symbol=norm_symbol, count=len(prices), prices=prices)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch data from Yahoo Finance: {str(e)}")


@app.get("/api/health")
async def health() -> dict[str, Any]:
    """서버 생존 확인용 엔드포인트입니다."""
    return {
        "ok": True,
        "message": "FastAPI bridge server is running",
        "allowed_origins": allowed_origins,
    }


@app.get("/api/market/candles", response_model=CandlesResponse)
async def get_candles(
    symbol: str = Query(..., description="예: NVDA, AAPL, SPY"),
    range: str = Query("1y", description="예: 1mo,3mo,6mo,1y,2y,5y,max"),
    interval: str = Query("1d", description="예: 1d,1wk,1mo"),
) -> CandlesResponse:
    """티커의 OHLCV 캔들 데이터를 반환합니다."""
    # 입력 심볼을 정규화합니다.
    norm_symbol = _normalize_symbol(symbol)

    # range 파라미터 허용 값 검증.
    if range not in ALLOWED_RANGES:
        raise HTTPException(status_code=400, detail=f"Unsupported range: {range}")

    # interval 파라미터 허용 값 검증.
    if interval not in ALLOWED_INTERVALS:
        raise HTTPException(status_code=400, detail=f"Unsupported interval: {interval}")

    try:
        # 호출 패턴 고정을 줄이기 위해 UA를 갱신합니다.
        _refresh_user_agent_periodically()

        # yfinance 티커 객체를 생성합니다(session 미전달 — 최신 yfinance 호환).
        ticker = yf.Ticker(norm_symbol)

        # Yahoo 히스토리 조회(일봉 기준, 권리락 자동보정 해제).
        history_df = ticker.history(
            period=range,
            interval=interval,
            auto_adjust=False,
            actions=False,
            prepost=False,
        )

        # DataFrame을 프론트 친화적 캔들 구조로 변환합니다.
        candles = _history_to_candles(history_df)

        # yfinance 데이터가 비어 있으면 requests-cache 세션으로 Yahoo chart를 직접 조회해 폴백합니다.
        if not candles:
            yahoo_url = (
                f"https://query2.finance.yahoo.com/v8/finance/chart/{norm_symbol}"
                f"?range={range}&interval={interval}"
            )
            raw = cached_http_session.get(yahoo_url, timeout=15)
            raw.raise_for_status()
            candles = _candles_from_yahoo_chart_json(raw.json())

        # 폴백 이후에도 없으면 404를 반환합니다.
        if not candles:
            raise HTTPException(status_code=404, detail=f"No candle data found for symbol: {norm_symbol}")

        # 정식 응답 모델을 반환합니다.
        return CandlesResponse(
            symbol=norm_symbol,
            range=range,
            interval=interval,
            count=len(candles),
            candles=candles,
        )
    except HTTPException:
        # 이미 의도된 HTTPException이면 그대로 전달합니다.
        raise
    except Exception as e:
        # 그 외 예외는 502(Bad Gateway)로 래핑해 외부 데이터 소스 장애임을 표현합니다.
        raise HTTPException(status_code=502, detail=f"Failed to fetch market candles: {str(e)}")


@app.get("/api/market/quote-summary", response_model=QuoteSummaryResponse)
async def get_quote_summary(
    symbol: str = Query(..., description="예: NVDA, AAPL, SPY"),
) -> QuoteSummaryResponse:
    """종목 요약/재무 지표를 프론트(stock_detail.js) 호환 형태로 반환합니다."""
    # 입력 심볼 정규화.
    norm_symbol = _normalize_symbol(symbol)

    try:
        # 호출 패턴 다양화를 위해 UA를 갱신합니다.
        _refresh_user_agent_periodically()

        # yfinance 티커 객체를 생성합니다.
        ticker = yf.Ticker(norm_symbol)

        # 요약 정보 딕셔너리를 가져옵니다(내부적으로 Yahoo API를 조회).
        info = ticker.info or {}

        # yfinance info가 비어 있으면 requests-cache 세션으로 Yahoo quoteSummary를 직접 조회합니다.
        if not info:
            quote_url = (
                f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{norm_symbol}"
                "?modules=assetProfile,summaryDetail,defaultKeyStatistics,financialData"
            )
            raw = cached_http_session.get(quote_url, timeout=15)
            raw.raise_for_status()
            parsed = raw.json()
            result = ((parsed.get("quoteSummary", {}) or {}).get("result", []) or [{}])[0]
            return QuoteSummaryResponse(
                assetProfile=result.get("assetProfile", {}) or {},
                summaryDetail=result.get("summaryDetail", {}) or {},
                defaultKeyStatistics=result.get("defaultKeyStatistics", {}) or {},
                financialData=result.get("financialData", {}) or {},
            )

        # 프론트가 기대하는 nested 구조로 변환하여 반환합니다.
        return QuoteSummaryResponse(
            assetProfile={
                # 기업 설명(없으면 None).
                "longBusinessSummary": info.get("longBusinessSummary"),
            },
            summaryDetail={
                # PER (trailingPE)를 {'raw': n} 형태로 제공합니다.
                "trailingPE": _as_raw_number(info.get("trailingPE")),
            },
            defaultKeyStatistics={
                # PBR (priceToBook)을 {'raw': n} 형태로 제공합니다.
                "priceToBook": _as_raw_number(info.get("priceToBook")),
            },
            financialData={
                # ROE, 매출성장률, 부채비율을 {'raw': n} 형태로 제공합니다.
                "returnOnEquity": _as_raw_number(info.get("returnOnEquity")),
                "revenueGrowth": _as_raw_number(info.get("revenueGrowth")),
                "debtToEquity": _as_raw_number(info.get("debtToEquity")),
            },
        )
    except Exception as e:
        # 종목 요약 조회 실패 시 502로 반환합니다.
        raise HTTPException(status_code=502, detail=f"Failed to fetch quote summary: {str(e)}")


# -----------------------------
# 프론트엔드 정적 파일 서빙 (API 라우트 등록 이후에 마운트)
# start.bat 한 번으로 http://127.0.0.1:8000/ 에서 사이트 전체 접속
# -----------------------------

PROJECT_ROOT = Path(__file__).resolve().parent.parent
app.mount("/", StaticFiles(directory=str(PROJECT_ROOT), html=True), name="site")
