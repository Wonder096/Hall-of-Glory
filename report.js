const MAP_PICKS = 3;
const COMBO_PICKS = 3;

function getMapStats() {
  const maps = new Map();
  state.history.forEach((round) => {
    const scores = maps.get(round.map) ?? [];
    maps.set(round.map, [...scores, sumScores(state.players, round.delta)]);
  });
  return [...maps]
    .map(([name, scores]) => ({ name, games: scores.length, score: average(scores) }))
    .sort((a, b) => b.score - a.score);
}

function buildMapList(title, className, maps, teamAverage) {
  const rows = maps.map(({ name, games, score }) => {
    const gap = Math.round(score - teamAverage);
    return `
      <li>
        <span class="map-name">${escapeHTML(name)}<small>${games}판</small></span>
        <b>${formatNumber(score)}점</b>
        <span class="map-gap ${gap >= 0 ? "ahead" : "behind"}">${formatGap(gap)}</span>
      </li>`;
  });
  return `
    <div class="map-report ${className}">
      <h4>${title}</h4>
      <ul>${rows.join("")}</ul>
    </div>`;
}

function buildMapReport() {
  const maps = getMapStats();
  const count = Math.min(MAP_PICKS, Math.floor(maps.length / 2));
  if (!count) return "";
  const teamAverage = sumScores(state.players, state.totals) / state.history.length;
  return `
    <h3>🗺️ 맵 분석</h3>
    <p class="report-note">우리 팀 한 판 평균 <b>${formatNumber(teamAverage)}점</b>과 비교했어요.</p>
    <div class="map-reports">
      ${buildMapList("잘한 맵", "good", maps.slice(0, count), teamAverage)}
      ${buildMapList("아쉬운 맵", "bad", maps.slice(-count).reverse(), teamAverage)}
    </div>`;
}

function getCutGaps() {
  let total = 0;
  return state.history.map((round, i) => {
    total += sumScores(state.players, round.delta);
    return getStatusAt(i + 1, total).rivals.at(-1).gap;
  });
}

function getGapScale(gaps) {
  const min = Math.min(0, ...gaps);
  const max = Math.max(0, ...gaps);
  const rough = Math.max((max - min) / 4, 10);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough);
  const low = Math.floor(min / step) * step;
  const high = Math.max(Math.ceil(max / step) * step, low + step);
  const ticks = [];
  for (let tick = low; tick <= high; tick += step) ticks.push(tick);
  return { low, high, ticks };
}

function buildGapChart(width) {
  if (state.history.length < 2) return "";
  const gaps = getCutGaps();
  const { rank } = getRivals().at(-1);
  const height = 220;
  const area = { left: 54, right: width - 16, top: 16, bottom: height - 28 };
  const { low, high, ticks } = getGapScale(gaps);
  const toX = (i) => area.left + 8 + (i / (SETTINGS.totalGames - 1)) * (area.right - area.left - 16);
  const toY = (value) => area.bottom - ((value - low) / (high - low)) * (area.bottom - area.top);
  const points = gaps.map((gap, i) => `${toX(i)},${toY(gap)}`);
  const last = gaps.length - 1;

  const grid = ticks.map((tick) => `
    <line class="${tick ? "chart-grid" : "chart-zero"}" x1="${area.left}" x2="${area.right}" y1="${toY(tick)}" y2="${toY(tick)}" />
    <text class="chart-tick" x="${area.left - 8}" y="${toY(tick) + 4}" text-anchor="end">${tick ? formatGap(tick) : `${rank}등`}</text>`);
  const games = [1, 5, 10, 15, 20, 25, 30]
    .filter((game) => game <= SETTINGS.totalGames)
    .map((game) => `<text class="chart-tick" x="${toX(game - 1)}" y="${height - 6}" text-anchor="middle">${game}판</text>`);

  return `
    <h3>📈 ${rank}등과의 점수 차이</h3>
    <p class="report-note">점선보다 위면 ${rank}등보다 앞선 거예요.</p>
    <div class="cut-chart gap-chart">
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${rank}등과의 점수 차이 변화. 마지막은 ${formatGap(gaps[last])}점">
        ${grid.join("")}${games.join("")}
        <line class="chart-cursor hidden" y1="${area.top}" y2="${area.bottom}" />
        <polyline class="chart-line" points="${points.join(" ")}" />
        <circle class="chart-dot gap-point" cx="${toX(last)}" cy="${toY(gaps[last])}" r="5" />
      </svg>
      <div class="chart-tooltip hidden"></div>
    </div>`;
}

function bindGapChart() {
  const chart = $(".gap-chart");
  if (!chart) return;
  const svg = chart.querySelector("svg");
  const cursor = chart.querySelector(".chart-cursor");
  const tooltip = chart.querySelector(".chart-tooltip");
  const point = chart.querySelector(".gap-point");
  const spots = chart.querySelector(".chart-line").getAttribute("points").split(" ").map((spot) => spot.split(",").map(Number));
  const gaps = getCutGaps();

  const move = (i) => {
    point.setAttribute("cx", spots[i][0]);
    point.setAttribute("cy", spots[i][1]);
  };

  chart.onpointermove = chart.onpointerdown = (e) => {
    const box = svg.getBoundingClientRect();
    const scale = box.width / svg.viewBox.baseVal.width;
    const distances = spots.map(([x]) => Math.abs(x - (e.clientX - box.left) / scale));
    const i = distances.indexOf(Math.min(...distances));
    move(i);
    cursor.setAttribute("x1", spots[i][0]);
    cursor.setAttribute("x2", spots[i][0]);
    cursor.classList.remove("hidden");
    tooltip.innerHTML = `<b>${formatGap(gaps[i])}점</b>${i + 1}판 · ${escapeHTML(state.history[i].map)}`;
    tooltip.classList.remove("hidden");
    const half = tooltip.offsetWidth / 2;
    tooltip.style.left = `${Math.min(Math.max(spots[i][0] * scale, half), box.width - half)}px`;
  };
  chart.onpointerleave = () => {
    move(spots.length - 1);
    cursor.classList.add("hidden");
    tooltip.classList.add("hidden");
  };
}

function renderReport() {
  const report = $("#matchReport");
  report.classList.toggle("hidden", !isRivalBoard());
  report.innerHTML = "";
  if (!isRivalBoard()) return;
  const width = Math.max(270, report.clientWidth);
  report.innerHTML = buildGapChart(width) + buildMapReport();
  bindGapChart();
}

function getRankCombos(needed) {
  const ranks = Object.keys(state.settings.goalPoints).map(Number).sort((a, b) => a - b);
  const pointOf = (rank) => safeInt(state.settings.goalPoints[rank]);
  const combos = [];
  const pick = (start, team, score) => {
    if (team.length === TEAM_SIZE) {
      if (score >= needed) combos.push({ ranks: team, score });
      return;
    }
    for (let i = start; i < ranks.length; i++) pick(i + 1, [...team, ranks[i]], score + pointOf(ranks[i]));
  };
  pick(0, [], 0);
  combos.sort((a, b) => a.score - b.score);

  const picked = [];
  combos.forEach((combo) => {
    if (picked.length < COMBO_PICKS && picked.every(({ ranks }) => ranks[0] !== combo.ranks[0])) picked.push(combo);
  });
  return picked.sort((a, b) => a.ranks[0] - b.ranks[0]);
}

function buildComboGuide({ target, rivals, remain, total }) {
  if (!remain) return "";
  const goal = target || rivals[0];
  const needed = getNeededAverage(goal.score, total, remain);
  const combos = needed ? getRankCombos(needed) : [];
  if (!combos.length) return "";
  return `
    <div class="combo-guide">
      <span>매 판 이 정도면 ${goal.rank}등</span>
      ${combos.map(({ ranks }) => `<b>${ranks.join("·")}등</b>`).join("")}
    </div>`;
}
