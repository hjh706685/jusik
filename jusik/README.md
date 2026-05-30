# Jusik — 투자 성향 설문 + 종목 추천

## 한 번에 실행 (추천)

프로젝트 폴더에서 **`start.bat`** 을 더블클릭하세요.

- 라이브러리 자동 설치
- 서버 자동 시작
- 브라우저에서 http://127.0.0.1:8000/ 자동 열림

**`index.html` 을 직접 더블클릭하지 마세요.**  
`start.bat` 으로 실행해야 주식 데이터 API가 정상 동작합니다.

## 수동 실행 (개발용)

```bash
cd backend
py -m pip install -r requirements.txt
py -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

브라우저: http://127.0.0.1:8000/

## 구조

```
start.bat → FastAPI(8000) → 사이트(HTML/JS) + Yahoo 데이터 API
```

- API 문서: http://127.0.0.1:8000/docs
- 헬스체크: http://127.0.0.1:8000/api/health
