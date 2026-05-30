const questions = [
  {
    text: "1. 귀하의 연령대는 어떻게 되십니까?",
    options: ["19~34세", "35~50세", "51~64세", "65세 이상"],
    scores: [10, 8, 6, 4],
  },
  {
    text: "2. 연간 소득 대비 저축 가능 비중은?",
    options: ["50% 이상", "30~50%", "10~30%", "10% 미만"],
    scores: [10, 8, 6, 4],
  },
  {
    text: "3. 투자 자금의 성격은?",
    options: ["여유자금", "목적자금", "비상금", "생계형자금"],
    scores: [10, 7, 4, 2],
  },
  {
    text: "4. 가장 높았던 위험자산 투자 경험은?",
    options: ["파생/가상자산", "주식직접투자", "펀드/ELS", "예적금"],
    scores: [10, 8, 6, 4],
  },
  {
    text: "5. 금융상품 구조에 대한 이해도는?",
    options: ["전문가수준", "높은수준", "보통수준", "낮은수준"],
    scores: [10, 8, 6, 4],
  },
  {
    text: "6. 손실 발생 시 심리 상태는?",
    options: ["추가매수 기회", "원칙대응", "원금회복 대기", "매우불안/매도"],
    scores: [10, 8, 6, 4],
  },
  {
    text: "7. 기대수익 및 감수 가능한 손실 범위는?",
    options: ["+30%/-30%", "+15%/-15%", "+5%/원금보존중시", "확정수익원함"],
    scores: [10, 8, 5, 2],
  },
  {
    text: "8. 시장 급락 시 귀하의 행동은?",
    options: ["저점 매수", "리밸런싱", "관망", "패닉 셀"],
    scores: [10, 8, 6, 4],
  },
  {
    text: "9. 투자 결정 방식은?",
    options: ["독자적 결정", "조언참고 후 본인결정", "지인/커뮤니티 의존", "전문가 추천 전적수용"],
    scores: [10, 8, 6, 4],
  },
  {
    text: "10. 투자를 통한 최종 목표 수익률은?",
    options: ["연 15% 이상", "연 8~15%", "연 4~8%", "연 4% 미만"],
    scores: [10, 8, 6, 4],
  },
];

const state = {
  currentStep: 0, // 0-based
  answers: Array(questions.length).fill(null), // choice index 0..3
};

function computeTotalScore() {
  let total = 0;
  for (let i = 0; i < questions.length; i++) {
    const choiceIdx = state.answers[i];
    if (choiceIdx === null) continue;
    total += questions[i].scores[choiceIdx];
  }
  return total;
}

function diagnose(totalScore) {
  // Python 코드와 동일한 임계값/가중치 로직을 그대로 옮겼습니다.
  if (totalScore >= 85) {
    return {
      typeName: "공격투자형 (Aggressive)",
      desc: "높은 수익을 위해 원금 손실 위험을 적극 수용하며, 시장 변동에 능동적으로 대응합니다.",
      weights: { low_v: 20, dividend: 10, high_v: 70 },
    };
  }
  if (totalScore >= 70) {
    return {
      typeName: "적극투자형 (Active)",
      desc: "예적금보다 높은 수익을 원하며, 투자 원금의 일부 손실 위험을 감수할 수 있습니다.",
      weights: { low_v: 30, dividend: 30, high_v: 40 },
    };
  }
  if (totalScore >= 55) {
    return {
      typeName: "위험중립형 (Balanced)",
      desc: "투자 원금의 보존보다는 적정 수준의 수익을 추구하며, 분산 투자를 선호합니다.",
      weights: { low_v: 40, dividend: 40, high_v: 20 },
    };
  }
  if (totalScore >= 40) {
    return {
      typeName: "안정추구형 (Conservative)",
      desc: "원금 손실을 최소화하면서 이자 수익보다 높은 수익을 목표로 합니다.",
      weights: { low_v: 50, dividend: 40, high_v: 10 },
    };
  }
  return {
    typeName: "안정형 (Very Conservative)",
    desc: "무슨 일이 있어도 원금을 보존하는 것이 최우선이며, 안전한 자산 위주로 운용합니다.",
    weights: { low_v: 60, dividend: 30, high_v: 10 },
  };
}

function el(id) {
  return document.getElementById(id);
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderStep() {
  const step = state.currentStep;
  const totalSteps = questions.length;

  // 설문 도중에는 결과 패널이 보이면 안 되므로 강제로 숨깁니다.
  // (마지막 문항 제출 이후에만 renderResult()에서 표시합니다.)
  const resultPanel = el("result");
  if (resultPanel) resultPanel.hidden = true;

  el("stepLabel").textContent = `문항 ${step + 1}/${totalSteps}`;

  const percent = Math.round((step / totalSteps) * 100);
  el("progressFill").style.width = `${percent}%`;

  el("questionText").textContent = questions[step].text;

  const optionsWrap = el("options");
  optionsWrap.innerHTML = "";

  const existing = state.answers[step];
  for (let i = 0; i < 4; i++) {
    const label = document.createElement("label");
    label.className = "option";
    label.htmlFor = `q_${step}_opt_${i}`;

    const input = document.createElement("input");
    input.type = "radio";
    input.name = `q_${step}`;
    input.id = `q_${step}_opt_${i}`;
    input.value = String(i);
    input.checked = existing === i;

    const text = document.createElement("div");
    text.className = "optionText";
    text.textContent = `${i + 1}: ${questions[step].options[i]}`;

    label.appendChild(input);
    label.appendChild(text);

    input.addEventListener("change", () => {
      state.answers[step] = i;
      el("error").hidden = true;
      // 버튼 상태 반영(이전/다음)
      renderButtons();
    });

    optionsWrap.appendChild(label);
  }

  el("error").hidden = true;

  // 폼 제출 버튼 텍스트
  el("nextBtn").textContent = step === totalSteps - 1 ? "결과 보기" : "다음";
  renderButtons();
}

function renderButtons() {
  const step = state.currentStep;
  el("backBtn").disabled = step === 0;
}

function renderResult() {
  const totalScore = computeTotalScore();
  const diag = diagnose(totalScore);

  // 다음 화면(추천/상세)으로 성향 결과를 넘기기 위한 저장
  localStorage.setItem(
    "jusik_survey_result",
    JSON.stringify({
      totalScore,
      typeName: diag.typeName,
      desc: diag.desc,
      weights: diag.weights,
      ts: Date.now(),
    })
  );

  // 결과 페이지로 이동
  window.location.href = "./recommend.html";
}

function resetAll() {
  state.currentStep = 0;
  state.answers = Array(questions.length).fill(null);

  // 초기 진입 홈 화면이 보이면 닫고 설문을 보여줍니다.
  const homePanel = el("homePanel");
  const surveyPanel = el("surveyPanel");
  if (homePanel) homePanel.hidden = true;
  if (surveyPanel) surveyPanel.hidden = false;

  el("surveyForm").hidden = false;
  el("stepBar").hidden = false;
  const resultPanel = el("result");
  if (resultPanel) resultPanel.hidden = true;
  renderStep();
}

function init() {
  const homePanel = el("homePanel");
  const surveyPanel = el("surveyPanel");

  // 초기 진입 시 홈(인트로) 화면 먼저 표시
  if (homePanel) homePanel.hidden = false;
  if (surveyPanel) surveyPanel.hidden = true;

  // 이전/다음
  el("backBtn").addEventListener("click", () => {
    if (state.currentStep <= 0) return;
    state.currentStep -= 1;
    el("error").hidden = true;
    renderStep();
  });

  el("surveyForm").addEventListener("submit", (e) => {
    e.preventDefault();

    const step = state.currentStep;
    const choiceIdx = state.answers[step];
    if (choiceIdx === null) {
      el("error").hidden = false;
      return;
    }

    if (step === questions.length - 1) {
      // 마지막 문항 제출 시 결과를 계산한 뒤 새 페이지에서 표시
      renderResult();
      return;
    }

    state.currentStep += 1;
    el("error").hidden = true;
    renderStep();
  });

  const restartBtn = el("restartBtn");
  if (restartBtn) restartBtn.addEventListener("click", resetAll);

  // 홈 -> 설문 시작
  el("startSurveyBtn").addEventListener("click", () => {
    state.currentStep = 0;
    state.answers = Array(questions.length).fill(null);

    if (homePanel) homePanel.hidden = true;
    if (surveyPanel) {
      surveyPanel.hidden = false;
      surveyPanel.classList.add("isEntering");
      window.setTimeout(() => surveyPanel.classList.remove("isEntering"), 560);
    }

    el("surveyForm").hidden = false;
    el("stepBar").hidden = false;

    const resultPanel = el("result");
    if (resultPanel) resultPanel.hidden = true;
    renderStep();
  });

  const goRecommendBtn = el("goRecommendBtn");
  if (goRecommendBtn)
    goRecommendBtn.addEventListener("click", () => {
      window.location.href = "./recommend.html";
    });
}

init();

