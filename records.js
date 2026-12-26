const RECORDS_FILE = "records.txt";
const CUT_RANK = 5;
const RECENT_WEEKS = 4;
const CHART_WEEKS = 12;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

let records = null;
let recordIndex = 0;

const formatNumber = (value) => Math.round(value).toLocaleString("ko-KR");
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const getCut = (week) => week.guilds[CUT_RANK - 1]?.score ?? null;

function formatDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  return `${year}년 ${month}월 ${day}일 (${weekday})`;
}

function formatShortDate(date) {
  const [, month, day] = date.split("-").map(Number);
  return `${month}/${day}`;
}

function toDateText(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getLastSaturday() {
  const date = new Date();
  date.setHours(date.getHours() - 28, date.getMinutes() - 30);
  date.setDate(date.getDate() - ((date.getDay() + 1) % 7));
  return toDateText(date);
}

function parseDateLine(line) {
  const match = line.match(/^\[?\s*(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\s*(?:\(.\))?\s*\]?$/);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? toDateText(date) : null;
}

function parseGuildLine(line) {
  const text = line.replace(/^\d+\s*(?:등|위|[.)])\s*/, "");
  const match = text.match(/^(.+?)(?:\s*[/|:,\t]\s*|\s+)(\d{1,3}(?:,\d{3})+|\d+)\s*점?$/);
  if (!match || !/[\p{L}\p{N}]/u.test(match[1])) return null;
  return { name: match[1].trim(), score: Number(match[2].replaceAll(",", "")) };
}

function parseGuilds(lines) {
  const errors = [];
  const guilds = [];
  lines.map((line) => line.trim()).filter(Boolean).forEach((line) => {
    const guild = parseGuildLine(line);
    if (guild) guilds.push(guild);
    else errors.push(line);
  });
  return { guilds: guilds.sort((a, b) => b.score - a.score), errors };
}

function parseRecords(text) {
  const linesByDate = new Map();
  let current = null;
  text.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    const date = parseDateLine(line);
    if (date) {
      current = [];
      linesByDate.set(date, current);
    } else if (current) {
      current.push(line);
    }
  });
  return [...linesByDate]
    .map(([date, lines]) => ({ date, guilds: parseGuilds(lines).guilds }))
    .filter((week) => week.guilds.length)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function findBrokenLines(text) {
  let hasDate = false;
  return text.replace(/^\uFEFF/, "").split(/\r?\n/).map((line) => line.trim()).filter((line) => {
    if (!line) return false;
    if (parseDateLine(line)) {
      hasDate = true;
      return false;
    }
    return !hasDate || !parseGuildLine(line);
  });
}

function mergeWeek(weeks, week) {
  return [week, ...weeks.filter(({ date }) => date !== week.date)].sort((a, b) => b.date.localeCompare(a.date));
}

function serializeRecords(weeks) {
  return weeks
    .map(({ date, guilds }) => [date, ...guilds.map(({ name, score }) => `${name} / ${score}`)].join("\n"))
    .join("\n\n") + "\n";
}

async function openRecords() {
  records = null;
  recordIndex = 0;
  $("#recordsContent").innerHTML = `<p class="records-empty">기록을 불러오고 있어요...</p>`;
  hide("#recordForm");
  show("#btnAddRecord");
  show("#recordsModal");

  try {
    records = parseRecords(await loadRecordsText());
    renderRecords();
  } catch {
    $("#recordsContent").innerHTML =
      `<p class="records-empty">기록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어주세요.</p>`;
  }
}

async function loadRecordsText() {
  if (getGithubToken()) {
    try {
      return (await readGithubRecords()).text;
    } catch {}
  }
  const response = await fetch(`${RECORDS_FILE}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(response.status);
  return response.text();
}

function renderRecords() {
  setRivals(records);
  if (!records.length) {
    $("#recordsContent").innerHTML = `<p class="records-empty">아직 등록된 기록이 없어요.</p>`;
    return;
  }
  $("#recordsContent").innerHTML = buildCutSummary() + buildCutChart() + buildWeekTable() + buildRankAverages();
  bindCutChart();
}

function buildTile(title, value, note) {
  return `
    <div class="cut-tile">
      <div class="cut-title">${title}</div>
      <div class="cut-value">${value}</div>
      <div class="cut-note">${note}</div>
    </div>`;
}

function buildCutSummary() {
  const weeks = records.filter((week) => getCut(week) !== null);
  if (!weeks.length) return `<p class="records-empty">5등까지 적힌 주가 있어야 5등 컷을 볼 수 있어요.</p>`;

  const cuts = weeks.map(getCut);
  const recent = cuts.slice(0, RECENT_WEEKS);
  const diff = cuts.length > 1 ? cuts[0] - cuts[1] : null;
  let diffText = "비교할 지난 기록이 없어요";
  if (diff === 0) diffText = "지난 기록과 같아요";
  else if (diff !== null) diffText = `지난 기록보다 ${formatNumber(Math.abs(diff))}점 ${diff > 0 ? "올랐어요" : "내려갔어요"}`;

  return `
    <div class="cut-tiles">
      ${buildTile(`${formatShortDate(weeks[0].date)} 5등 컷`, `${formatNumber(cuts[0])}점`, diffText)}
      ${buildTile("평균 5등 컷", `${formatNumber(average(recent))}점`, `최근 ${recent.length}주 기준`)}
      ${buildTile("안정권", `${formatNumber(Math.max(...recent))}점`, `최근 ${recent.length}주 중 가장 높았던 컷`)}
    </div>`;
}

function getChartScale(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const rough = Math.max((max - min) / 3, max * 0.005, 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough);
  const low = Math.max(0, Math.floor(min / step) * step);
  const high = Math.max(Math.ceil(max / step) * step, low + step);
  const ticks = [];
  for (let tick = low; tick <= high; tick += step) ticks.push(tick);
  return { low, high, ticks };
}

function buildCutChart() {
  const weeks = records.filter((week) => getCut(week) !== null).slice(0, CHART_WEEKS).reverse();
  if (weeks.length < 2) return "";

  const width = Math.max(280, $("#recordsContent").clientWidth);
  const height = 210;
  const area = { left: 54, right: width - 24, top: 30, bottom: height - 30 };
  const { low, high, ticks } = getChartScale(weeks.map(getCut));
  const toX = (i) => area.left + 12 + (i / (weeks.length - 1)) * (area.right - area.left - 24);
  const toY = (value) => area.bottom - ((value - low) / (high - low)) * (area.bottom - area.top);

  const points = weeks.map((week, i) => ({ week, x: toX(i), y: toY(getCut(week)) }));
  const last = points.at(-1);
  const labelEvery = Math.ceil(weeks.length / Math.floor((area.right - area.left) / 52));

  const grid = ticks.map((tick) => `
    <line class="chart-grid" x1="${area.left}" x2="${area.right}" y1="${toY(tick)}" y2="${toY(tick)}" />
    <text class="chart-tick" x="${area.left - 8}" y="${toY(tick) + 4}" text-anchor="end">${formatNumber(tick)}</text>`);
  const dates = points
    .filter((_, i) => (points.length - 1 - i) % labelEvery === 0)
    .map(({ week, x }) => `<text class="chart-tick" x="${x}" y="${height - 8}" text-anchor="middle">${formatShortDate(week.date)}</text>`);
  const dots = points.map(({ x, y }) => `<circle class="chart-dot" cx="${x}" cy="${y}" r="5" />`);

  return `
    <h3>5등 컷 변화</h3>
    <div class="cut-chart">
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="최근 ${weeks.length}주 5등 컷 변화. 자세한 점수는 아래 표에 있어요.">
        ${grid.join("")}${dates.join("")}
        <line class="chart-cursor hidden" y1="${area.top}" y2="${area.bottom}" />
        <polyline class="chart-line" points="${points.map(({ x, y }) => `${x},${y}`).join(" ")}" />
        ${dots.join("")}
        <text class="chart-label" x="${last.x + 8}" y="${last.y - 12}" text-anchor="end">${formatNumber(getCut(last.week))}</text>
      </svg>
      <div class="chart-tooltip hidden"></div>
    </div>`;
}

function bindCutChart() {
  const chart = $(".cut-chart");
  if (!chart) return;
  const svg = chart.querySelector("svg");
  const cursor = chart.querySelector(".chart-cursor");
  const tooltip = chart.querySelector(".chart-tooltip");
  const dots = [...chart.querySelectorAll(".chart-dot")];
  const weeks = records.filter((week) => getCut(week) !== null).slice(0, CHART_WEEKS).reverse();

  chart.onpointermove = chart.onpointerdown = (e) => {
    const box = svg.getBoundingClientRect();
    const scale = box.width / svg.viewBox.baseVal.width;
    const pointerX = (e.clientX - box.left) / scale;
    const distances = dots.map((dot) => Math.abs(dot.cx.baseVal.value - pointerX));
    const i = distances.indexOf(Math.min(...distances));
    const x = dots[i].cx.baseVal.value;

    dots.forEach((dot, j) => dot.classList.toggle("active", i === j));
    cursor.setAttribute("x1", x);
    cursor.setAttribute("x2", x);
    cursor.classList.remove("hidden");
    tooltip.innerHTML = `<b>${formatNumber(getCut(weeks[i]))}점</b>${formatDate(weeks[i].date)}`;
    tooltip.classList.remove("hidden");
    const half = tooltip.offsetWidth / 2;
    tooltip.style.left = `${Math.min(Math.max(x * scale, half), box.width - half)}px`;
  };
  chart.onpointerleave = () => {
    dots.forEach((dot) => dot.classList.remove("active"));
    cursor.classList.add("hidden");
    tooltip.classList.add("hidden");
  };
}

function buildWeekTable() {
  const week = records[recordIndex];
  const rows = week.guilds.map(({ name, score }, i) => {
    const gap = i === 0 ? "-" : `-${formatNumber(week.guilds[i - 1].score - score)}`;
    return `
      <tr class="${i === CUT_RANK - 1 ? "cut-row" : ""}">
        <td>${i + 1}등</td>
        <td>${escapeHTML(name)}</td>
        <td class="num"><b>${formatNumber(score)}</b></td>
        <td class="num">${gap}</td>
      </tr>`;
  });
  return `
    <div class="week-nav">
      <button class="ghost pager-arrow" data-week="1" aria-label="이전 주" ${recordIndex === records.length - 1 ? "disabled" : ""}>‹</button>
      <h3>${formatDate(week.date)}</h3>
      <button class="ghost pager-arrow" data-week="-1" aria-label="다음 주" ${recordIndex === 0 ? "disabled" : ""}>›</button>
    </div>
    <table class="guide-table record-table">
      <thead><tr><th>순위</th><th>길드</th><th class="num">점수</th><th class="num">위 순위와 차이</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table>`;
}

function buildRankAverages() {
  if (records.length < 2) return "";
  const rows = Array.from({ length: CUT_RANK }, (_, i) => {
    const scores = records.map((week) => week.guilds[i]?.score).filter((score) => score !== undefined);
    if (!scores.length) return "";
    return `
      <tr>
        <td>${i + 1}등</td>
        <td class="num"><b>${formatNumber(average(scores))}</b></td>
        <td class="num">${formatNumber(Math.min(...scores))}</td>
        <td class="num">${formatNumber(Math.max(...scores))}</td>
      </tr>`;
  });
  return `
    <h3>순위별 평균 점수 <small>전체 ${records.length}주</small></h3>
    <table class="guide-table record-table">
      <thead><tr><th>순위</th><th class="num">평균</th><th class="num">최저</th><th class="num">최고</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table>`;
}

function openRecordForm() {
  if (!records) return alert("기존 기록을 먼저 불러와야 해요. 기록실을 닫고 다시 열어주세요.");
  if (!checkAdminAuth()) return;
  $("#recordDate").value = getLastSaturday();
  $("#recordText").value = "";
  hide("#recordDone");
  hide("#btnAddRecord");
  show("#recordForm");
  resetCapture();
  renderGithubState();
  fillExistingWeek();
  $("#recordForm").scrollIntoView({ behavior: "smooth", block: "start" });
}

let filledText = "";

function fillExistingWeek() {
  const isUntouched = !$("#recordText").value.trim() || $("#recordText").value === filledText;
  if (isUntouched) {
    const week = records.find(({ date }) => date === $("#recordDate").value);
    filledText = week ? week.guilds.map(({ name, score }) => `${name} / ${score}`).join("\n") : "";
    $("#recordText").value = filledText;
  }
  renderRecordPreview();
}

function readRecordForm() {
  const date = $("#recordDate").value;
  return { date, ...parseGuilds($("#recordText").value.split("\n")) };
}

function renderRecordPreview() {
  const { date, guilds, errors } = readRecordForm();
  const messages = [];
  if (date && new Date(`${date}T00:00:00`).getDay() !== 6) messages.push("토요일이 아닌 날짜예요.");
  if (records.some((week) => week.date === date)) messages.push("이미 기록이 있는 날이에요. 저장하면 지금 적힌 내용으로 바뀌어요.");
  errors.forEach((line) => messages.push(/^\/\s*\d+$/.test(line) ? `길드 이름을 적어주세요: ${line}` : `읽을 수 없는 줄: ${line}`));
  if (guilds.length && guilds.length < CUT_RANK) messages.push(`${guilds.length}개만 적혀 있어요. 5등까지 적어야 5등 컷이 나와요.`);

  const rows = guilds.map(({ name, score }, i) => `<li>${i + 1}등 ${escapeHTML(name)} <b>${formatNumber(score)}점</b></li>`);
  $("#recordPreview").innerHTML =
    (rows.length ? `<ol>${rows.join("")}</ol>` : "")
    + messages.map((message) => `<p>${escapeHTML(message)}</p>`).join("");
  const isIncomplete = !date || !guilds.length || errors.length > 0;
  $("#btnDownloadRecord").disabled = isIncomplete;
  $("#btnPublishRecord").disabled = isIncomplete;
}

function downloadRecords() {
  const { date, guilds } = readRecordForm();
  rememberGuilds(guilds);
  records = mergeWeek(records, { date, guilds });

  const url = URL.createObjectURL(new Blob([serializeRecords(records)], { type: "text/plain;charset=utf-8" }));
  downloadFile(url, RECORDS_FILE);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showSavedWeek(date);
  showRecordDone("받은 records.txt를 GitHub에 올리면 모두에게 보여요. 올리기 전까지는 이 화면에서만 보여요. 파일 이름이 records (1).txt처럼 됐다면 records.txt로 바꿔서 올려주세요.");
}

function showSavedWeek(date) {
  recordIndex = records.findIndex((week) => week.date === date);
  renderRecords();
  $$("#recordPreview p").forEach((message) => message.remove());
}

function showRecordDone(message) {
  $("#recordDone").textContent = message;
  show("#recordDone");
}

function bindRecords() {
  bindCapture();
  bindGithub();
  $("#btnRecords").onclick = openRecords;
  $("#closeRecords").onclick = () => hide("#recordsModal");
  $("#btnAddRecord").onclick = openRecordForm;
  $("#btnDownloadRecord").onclick = downloadRecords;
  $("#recordDate").oninput = fillExistingWeek;
  $("#recordText").oninput = renderRecordPreview;
  $("#recordsContent").onclick = (e) => {
    const button = e.target.closest("[data-week]");
    if (!button) return;
    recordIndex += Number(button.dataset.week);
    renderRecords();
  };
}
