const RIVAL_ON_KEY = "hog_rival_on_v1";
const RIVAL_BASE_KEY = "hog_rival_base_v1";

let rivalBook = {};
let rivalMemory = { tabId: null, games: 0, rank: null };

const getRivalWeeks = () => rivalBook[getZone(state?.zone ?? null)?.name] ?? [];
const canShowRival = () => getRivalWeeks().length > 0;
const isRivalOn = () => localStorage.getItem(RIVAL_ON_KEY) === "on";
const isRivalBoard = () => canShowRival() && isRivalOn();
const getRecentWeeks = () => getRivalWeeks().slice(0, RECENT_WEEKS);
const isAverageBase = () => getRivalWeeks().length > 1 && localStorage.getItem(RIVAL_BASE_KEY) !== "last";

function getRivals() {
  if (!isAverageBase()) {
    return getRivalWeeks()[0].guilds.slice(0, CUT_RANK).map(({ name, score }, i) => ({ rank: i + 1, name, score }));
  }
  return Array.from({ length: CUT_RANK }, (_, i) => {
    const scores = getRecentWeeks().map((week) => week.guilds[i]?.score).filter((score) => score !== undefined);
    if (!scores.length) return null;
    return {
      rank: i + 1,
      name: `${formatNumber(Math.min(...scores))}~${formatNumber(Math.max(...scores))}`,
      score: Math.round(average(scores)),
    };
  }).filter(Boolean);
}

const getMaxPerGame = () => state.players.reduce((sum, _, i) => sum + safeInt(state.settings.goalPoints[i + 1]), 0);
const formatGap = (gap) => (gap === 0 ? "±0" : `${gap > 0 ? "+" : "-"}${formatNumber(Math.abs(gap))}`);

async function loadRivals() {
  try {
    const response = await fetch(`${RECORDS_FILE}?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return;
    setRivals(parseRecordBook(await response.text()));
  } catch {}
}

function setRivals(book) {
  rivalBook = book;
  if (state && activeTabId && isRegistered()) {
    renderRival();
    renderRoundCheck();
  }
}

function getStatusAt(games, total) {
  const rivals = getRivals().map((rival) => {
    const pace = (rival.score * games) / SETTINGS.totalGames;
    return { ...rival, pace, gap: total - Math.round(pace), isBeaten: games > 0 && total >= pace };
  });
  const rank = rivals.find((rival) => rival.isBeaten)?.rank ?? null;
  const target = rank === 1 ? null : rivals[(rank ?? rivals.length + 1) - 2];
  return { games, total, rivals, rank, target, remain: Math.max(0, SETTINGS.totalGames - games) };
}

const getRivalStatus = () => getStatusAt(state.history.length, sumScores(state.players, state.totals));

const getNeededAverage = (score, total, remain) => Math.max(0, Math.ceil((score - total) / remain));

function getRivalHeadline({ games, total, rank, target, remain }) {
  if (games === 0) return `${target.rank}등을 하려면 판당 평균 <b>${formatNumber(getNeededAverage(target.score, 0, remain))}점</b>`;
  if (remain === 0) {
    if (rank) return `최종 ${formatNumber(total)}점, 지난 순위 기준 <b>${rank}등</b>이에요! 🎉`;
    return `최종 ${formatNumber(total)}점, ${target.rank}등까지 <b>${formatNumber(target.score - total)}점</b> 모자랐어요.`;
  }
  if (rank === 1) return `지금 <b>1등</b> 속도예요! 👑`;
  const gap = formatNumber(Math.max(1, Math.abs(target.gap)));
  if (rank) return `지금 <b>${rank}등</b> 속도! 다음 목표 ${target.rank}등까지 <b>${gap}점</b>`;
  return `${target.rank}등 속도까지 <b>${gap}점</b>`;
}

function getRivalAdvice({ games, total, rivals, rank, target, remain }) {
  if (remain === 0) return "";
  const goal = target || rivals[0];
  const needed = getNeededAverage(goal.score, total, remain);
  const max = getMaxPerGame();
  if (needed > max) {
    const shortage = goal.score - total - max * remain;
    return `남은 ${remain}판을 모두 1~4등으로 채워도 ${goal.rank}등 점수에 ${formatNumber(shortage)}점 모자라요.`;
  }
  if (needed === 0) return `이미 ${goal.rank}등 점수를 넘었어요!`;
  if (games === 0) return `${rivals[0].rank}등은 판당 평균 ${formatNumber(getNeededAverage(rivals[0].score, 0, remain))}점이었어요. 한 판 최고 점수는 ${formatNumber(max)}점이에요.`;
  return `남은 ${remain}판에서 평균 <b>${formatNumber(needed)}점</b>이면 ${goal.rank}등 점수${rank === 1 ? "를 지켜요" : "예요"}. 지금 우리 평균은 ${formatNumber(total / games)}점이에요.`;
}

function getRivalNews({ games, rank }) {
  const last = rivalMemory;
  rivalMemory = { tabId: activeTabId, games, rank };
  if (last.tabId !== activeTabId || games !== last.games + 1 || games < 2 || rank === last.rank) return null;
  const before = last.rank ?? Infinity;
  const after = rank ?? Infinity;
  if (after < before) return { isUp: true, text: `🎉 ${after}등을 넘었어요!` };
  return { isUp: false, text: `😣 ${before}등에게 다시 밀렸어요.` };
}

function buildRivalRow({ rank, name, score, pace, gap }, games) {
  const gapClass = gap >= 0 ? "ahead" : "behind";
  return `
    <tr>
      <td>${rank}등</td>
      <td>${escapeHTML(name)}</td>
      <td class="num">${formatNumber(games ? pace : score)}</td>
      <td class="num ${games ? gapClass : ""}">${games ? formatGap(gap) : `${formatNumber(score / SETTINGS.totalGames)}`}</td>
    </tr>`;
}

function buildRivalRows({ games, total, rivals, rank }) {
  const rows = rivals.map((rival) => buildRivalRow(rival, games));
  if (!games) return rows.join("");
  const ours = `
    <tr class="our-row">
      <td>${rank ? "▶" : "-"}</td>
      <td>우리 팀</td>
      <td class="num">${formatNumber(total)}</td>
      <td class="num"></td>
    </tr>`;
  rows.splice(rank ? rank - 1 : rows.length, 0, ours);
  return rows.join("");
}

function buildRoundRows() {
  let total = 0;
  return Array.from({ length: SETTINGS.totalGames }, (_, i) => {
    const games = i + 1;
    const round = state.history[i];
    const cut = getRivals().at(-1);
    const pace = formatNumber((cut.score * games) / SETTINGS.totalGames);
    if (!round) {
      return `<tr class="future"><td>${games}판</td><td class="num">-</td><td class="num">-</td><td class="num">${pace}</td><td class="num">-</td><td class="num">-</td></tr>`;
    }
    const score = sumScores(state.players, round.delta);
    total += score;
    const { rivals, rank } = getStatusAt(games, total);
    const { gap } = rivals.at(-1);
    return `
      <tr class="${games === state.history.length ? "our-row" : ""}">
        <td>${games}판</td>
        <td class="num">${formatNumber(score)}</td>
        <td class="num"><b>${formatNumber(total)}</b></td>
        <td class="num">${pace}</td>
        <td class="num ${gap >= 0 ? "ahead" : "behind"}">${formatGap(gap)}</td>
        <td class="num">${rank ? `${rank}등` : "순위 밖"}</td>
      </tr>`;
  }).join("");
}

function buildRoundTable() {
  const cutRank = getRivals().at(-1).rank;
  return `
    <h3 class="rival-subtitle">1~${SETTINGS.totalGames}판 기록</h3>
    <div class="rival-rounds" tabindex="0">
      <table class="guide-table record-table rival-table round-table">
        <thead>
          <tr>
            <th>판</th><th class="num">이번 판</th><th class="num">우리 합계</th>
            <th class="num">${cutRank}등 합계</th><th class="num">차이</th><th class="num">순위</th>
          </tr>
        </thead>
        <tbody>${buildRoundRows()}</tbody>
      </table>
    </div>`;
}

function buildBaseButtons() {
  if (getRivalWeeks().length < 2) {
    return `<p class="rival-note">지금은 ${formatDate(getRivalWeeks()[0].date)} 기록 하나로 비교해요. 기록실에 ${RECENT_WEEKS}주까지 쌓이면 평균으로 비교해요. (1/${RECENT_WEEKS}주)</p>`;
  }
  const isAverage = isAverageBase();
  const count = getRecentWeeks().length;
  return `
    <div class="rival-bases">
      <button class="ghost btn-sm ${isAverage ? "active" : ""}" data-base="average" aria-pressed="${isAverage}">최근 ${count}주 평균</button>
      <button class="ghost btn-sm ${isAverage ? "" : "active"}" data-base="last" aria-pressed="${!isAverage}">지난 기록 ${formatShortDate(getRivalWeeks()[0].date)}</button>
    </div>`;
}

function buildRivalBody() {
  const status = getRivalStatus();
  const news = getRivalNews(status);
  const { games } = status;
  return `
    ${buildBaseButtons()}
    ${news ? `<p class="rival-news ${news.isUp ? "up" : "down"}">${news.text}</p>` : ""}
    <p class="rival-headline" aria-live="polite">${getRivalHeadline(status)}</p>
    <p class="rival-advice">${getRivalAdvice(status)}</p>
    ${buildComboGuide(status)}
    <table class="guide-table record-table rival-table ${isAverageBase() ? "average" : ""}">
      <thead>
        <tr>
          <th>순위</th><th>${isAverageBase() ? "최저~최고" : "길드"}</th>
          <th class="num">${games ? `${games}판째 점수` : "최종 점수"}</th>
          <th class="num">${games ? "우리와 차이" : "판당 평균"}</th>
        </tr>
      </thead>
      <tbody>${buildRivalRows(status)}</tbody>
    </table>
    ${buildRoundTable()}`;
}

function renderRivalSwitch() {
  const button = $("#rivalSwitch");
  const isOn = isRivalOn();
  button.classList.toggle("hidden", !canShowRival());
  button.setAttribute("aria-checked", isOn);
  button.querySelector(".switch-state").textContent = isOn ? "ON" : "OFF";
}

function renderRival() {
  const card = $("#rivalCard");
  renderRivalSwitch();
  card.classList.toggle("hidden", !isRivalBoard());
  card.innerHTML = isRivalBoard() ? `<div class="card-head"><h2>🔥 망토 도전</h2></div>${buildRivalBody()}` : "";

  requestAnimationFrame(() => {
    const rounds = card.querySelector(".rival-rounds");
    const current = rounds?.querySelector(".our-row");
    if (current) rounds.scrollTop = current.offsetTop - rounds.clientHeight / 2;
  });
}

function toggleRival() {
  localStorage.setItem(RIVAL_ON_KEY, isRivalOn() ? "off" : "on");
  rivalMemory = { tabId: null, games: 0, rank: null };
  renderRival();
  renderRoundCheck();
}

function setRivalBase(base) {
  localStorage.setItem(RIVAL_BASE_KEY, base);
  rivalMemory = { tabId: null, games: 0, rank: null };
  renderRival();
  renderRoundCheck();
}

function bindRival() {
  $("#rivalSwitch").onclick = toggleRival;
  $("#rivalCard").onclick = (e) => {
    const button = e.target.closest("[data-base]");
    if (button) setRivalBase(button.dataset.base);
  };
}

function getRoundGoalText(roundTotal) {
  if (!isRivalBoard()) return "";
  const { target, rivals, remain, total } = getRivalStatus();
  if (!remain) return "";
  const goal = target || rivals[0];
  const needed = getNeededAverage(goal.score, total, remain);
  if (needed === 0 || needed > getMaxPerGame()) return "";
  const gap = roundTotal - needed;
  return `${goal.rank}등 목표 ${formatNumber(needed)}점${roundTotal ? ` (${formatGap(gap)})` : ""}`;
}
