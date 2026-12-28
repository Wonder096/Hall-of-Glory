const RECORDS_FILE = "records.txt";
const CUT_RANK = 5;
const RECENT_WEEKS = 4;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

const FIRST_RECORD_ZONE = "지혜의 존";
const ZONE_OPEN_TIME = 650;
const PERIODS = { week: "저번주", month: "한달", all: "전체" };

let recordBook = null;
let recordZone = null;
let records = null;
let recordPeriod = "week";
let pickedDate = "";

const getRecordZones = () => ZONES.filter((zone) => !zone.noRecord);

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

function parseZoneLine(line) {
  const name = line.match(/^\[?\s*(\S+?)(?:의)?\s*존\s*\]?$/)?.[1];
  return getRecordZones().find((zone) => zone.name === `${name}의 존`)?.name ?? null;
}

function parseRecordBook(text) {
  const book = {};
  let zone = FIRST_RECORD_ZONE;
  let current = null;
  text.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    const zoneName = parseZoneLine(line);
    const date = parseDateLine(line);
    if (zoneName) {
      zone = zoneName;
      current = null;
    } else if (date) {
      current = [];
      (book[zone] ??= new Map()).set(date, current);
    } else if (current) {
      current.push(line);
    }
  });
  return Object.fromEntries(Object.entries(book).map(([name, linesByDate]) => [
    name,
    [...linesByDate]
      .map(([date, lines]) => ({ date, guilds: parseGuilds(lines).guilds }))
      .filter((week) => week.guilds.length)
      .sort((a, b) => b.date.localeCompare(a.date)),
  ]));
}

function findBrokenLines(text) {
  let hasDate = false;
  return text.replace(/^\uFEFF/, "").split(/\r?\n/).map((line) => line.trim()).filter((line) => {
    if (!line) return false;
    if (parseZoneLine(line)) {
      hasDate = false;
      return false;
    }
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

function serializeWeeks(weeks) {
  return weeks
    .map(({ date, guilds }) => [date, ...guilds.map(({ name, score }) => `${name} / ${score}`)].join("\n"))
    .join("\n\n");
}

function serializeRecordBook(book) {
  return getRecordZones()
    .filter(({ name }) => book[name]?.length)
    .map(({ name }) => `[${name}]\n${serializeWeeks(book[name])}`)
    .join("\n\n\n") + "\n";
}

async function openRecords() {
  recordBook = null;
  recordPeriod = "week";
  closeRecordZone();
  $("#recordsContent").innerHTML = `<p class="records-empty">기록을 불러오고 있어요...</p>`;
  show("#recordsModal");

  try {
    recordBook = parseRecordBook(await loadRecordsText());
    setRivals(recordBook);
    renderRecordZones();
  } catch {
    $("#recordsContent").innerHTML =
      `<p class="records-empty">기록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어주세요.</p>`;
  }
}

async function loadRecordsText() {
  if (getGithubToken()) {
    try {
      return (await readGithubFile(RECORDS_FILE)).text;
    } catch {}
  }
  const response = await fetch(`${RECORDS_FILE}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(response.status);
  return response.text();
}

function closeRecordZone() {
  recordZone = null;
  records = null;
  pickedDate = "";
  hide("#recordForm");
  hide("#btnAddRecord");
}

function getPeriodWeeks(weeks) {
  if (recordPeriod === "week") return weeks.slice(0, 1);
  if (recordPeriod === "month") return weeks.slice(0, RECENT_WEEKS);
  return weeks;
}

const getCuts = (weeks) => weeks.map(getCut).filter((cut) => cut !== null);

function buildPeriodTabs() {
  const buttons = Object.entries(PERIODS).map(([key, label]) => `
    <button data-period="${key}" aria-pressed="${key === recordPeriod}">${label}</button>`);
  return `<div class="period-tabs" role="group" aria-label="기간">${buttons.join("")}</div>`;
}

function buildZoneCard(zone, i) {
  const weeks = getPeriodWeeks(recordBook[zone.name] ?? []);
  const cuts = getCuts(weeks);
  const style = `--zone: ${zone.color}; --i: ${i}`;
  if (zone.noRecord) {
    return `
      <div class="record-zone locked" style="${style}">
        ${buildMedal(zone)}<b>${zone.name}</b><span>🔒 점수 책정 기준 확인중</span>
      </div>`;
  }
  return `
    <button class="record-zone" data-zone="${zone.name}" style="${style}">
      ${buildMedal(zone)}<b>${zone.name}</b>
      ${cuts.length
        ? `<span>${recordPeriod === "week" ? "5등 컷" : "평균 5등 컷"}</span><strong>${formatNumber(average(cuts))}</strong>`
        : `<span>${weeks.length ? "5등이 없었어요" : "아직 기록이 없어요"}</span>`}
    </button>`;
}

function renderRecordZones(isStill = false) {
  closeRecordZone();
  let i = 0;
  const rows = ZONE_ROWS.map((zones) => `<div class="record-zone-row">${zones.map((zone) => buildZoneCard(zone, i++)).join("")}</div>`);
  $("#recordsContent").innerHTML = `
    <div class="record-picker ${isStill ? "still" : ""}">
      <h2>🏆 주간 기록실</h2>
      <p>보고 싶은 존을 골라주세요.</p>
      ${buildPeriodTabs()}
      <div class="record-zones">${rows.join("")}</div>
    </div>`;
  if (!isStill) $("#recordsModal .modal-body").scrollTop = 0;
}

function openRecordZone(name, button) {
  const content = $("#recordsContent");
  const picker = content.querySelector(".record-picker");
  const box = content.getBoundingClientRect();
  const medal = (button.querySelector(".medal") ?? button).getBoundingClientRect();
  recordZone = name;
  records = recordBook[name] ?? [];
  pickedDate = "";
  hide("#recordForm");
  renderAddRecordButton();
  renderRecords();

  const detail = content.querySelector(".record-detail");
  detail.style.setProperty("--open-x", `${medal.left + medal.width / 2 - box.left}px`);
  detail.style.setProperty("--open-y", `${medal.top + medal.height / 2 - box.top}px`);
  detail.classList.add(picker ? "opening" : "switching");
  if (picker && isMotionOn()) {
    picker.classList.add("behind");
    content.prepend(picker);
    setTimeout(() => picker.remove(), ZONE_OPEN_TIME);
  }
  $("#recordsModal .modal-body").scrollTop = 0;
}

function renderAddRecordButton() {
  const button = $("#btnAddRecord");
  button.textContent = `${isAdmin() ? "➕" : "🔒"} ${recordZone ?? ""} 기록 추가`;
  button.classList.toggle("unlocked", isAdmin());
  const isFormOpen = !$("#recordForm").classList.contains("hidden");
  button.classList.toggle("hidden", !recordZone || isFormOpen || !canSeeAdmin());
}

function canLeaveForm() {
  const text = $("#recordText").value;
  const isTyping = !$("#recordForm").classList.contains("hidden") && text.trim() && text !== filledText;
  return !isTyping || confirm("적던 기록이 사라져요. 다른 존으로 갈까요?");
}

function renderRecords() {
  const zone = ZONES.find(({ name }) => name === recordZone);
  const picked = records.find(({ date }) => date === pickedDate);
  const weeks = recordPeriod === "all" && picked ? [picked] : getPeriodWeeks(records);
  $("#recordsContent").innerHTML = `
    <div class="record-detail" style="--zone: ${zone.color}; --zone-dark: ${zone.dark}">
      ${buildRecordHero(zone, weeks)}
      <div class="record-body">${buildRecordBody(zone, weeks)}</div>
    </div>`;
  bindCutChart(weeks);
  const cut = $("#recordsContent .hero-cut strong");
  if (cut) countUp(cut, 0, Math.round(average(getCuts(weeks))), (value) => `${formatNumber(value)}점`);
  const tabs = $("#recordsContent .record-tabs");
  const active = tabs.querySelector(".on");
  tabs.scrollLeft += active.getBoundingClientRect().left - tabs.getBoundingClientRect().left - (tabs.clientWidth - active.offsetWidth) / 2;
}

function buildRecordHero(zone, weeks) {
  const tabs = getRecordZones().map((item) => `
    <button data-zone="${item.name}" class="${item === zone ? "on" : ""}" aria-label="${item.name}" title="${item.name}">${buildMedal(item)}</button>`);
  const petals = Array.from({ length: 10 }, (_, i) => `<i style="--angle: ${i * 36}deg"></i>`).join("");
  return `
    <div class="record-hero">
      <div class="record-top">
        <button class="record-back" data-back>‹ 존 목록</button>
        <div class="record-tabs">${tabs.join("")}</div>
      </div>
      ${buildPeriodTabs()}
      <div class="hero-main">
        <span class="hero-medal">${buildMedal(zone)}<span class="zone-burst">${petals}</span></span>
        <div class="hero-name">
          <h2>${zone.name}</h2>
          ${weeks.length ? buildHeroDate(weeks) : ""}
        </div>
        ${weeks.length ? buildHeroCut(weeks) : ""}
      </div>
    </div>`;
}

function buildHeroDate(weeks) {
  if (recordPeriod === "week") return `<p class="hero-date">${formatDate(weeks[0].date)}</p>`;
  if (recordPeriod === "month") return `<p class="hero-date">최근 ${weeks.length}주 기록</p>`;
  const options = records.map(({ date }) => `<option value="${date}" ${date === pickedDate ? "selected" : ""}>${formatDate(date)}</option>`);
  return `
    <select id="recordPick" class="hero-pick" aria-label="날짜 선택">
      <option value="">전체 평균 (${records.length}주)</option>${options.join("")}
    </select>`;
}

function getCutChange(week) {
  const before = records.slice(records.indexOf(week) + 1).find((item) => getCut(item) !== null);
  if (!before) return "첫 기록이에요";
  const diff = getCut(week) - getCut(before);
  if (!diff) return "지난 기록과 같아요";
  return `${diff > 0 ? "▲" : "▼"} 지난 기록보다 ${formatNumber(Math.abs(diff))}점 ${diff > 0 ? "올랐어요" : "내려갔어요"}`;
}

function buildHeroCut(weeks) {
  const cuts = getCuts(weeks);
  if (!cuts.length) return `<div class="hero-cut"><small>5등이 없어서 망토 컷이 없어요</small></div>`;
  const isOneWeek = weeks.length === 1;
  return `
    <div class="hero-cut">
      <small>${isOneWeek ? "망토 컷 (5등)" : "평균 망토 컷 (5등)"}</small>
      <strong>${formatNumber(average(cuts))}점</strong>
      <span>${isOneWeek ? getCutChange(weeks[0]) : `${formatNumber(Math.min(...cuts))} ~ ${formatNumber(Math.max(...cuts))}점`}</span>
    </div>`;
}

function buildRecordBody(zone, weeks) {
  if (!weeks.length) return `<p class="records-empty">아직 등록된 기록이 없어요.<br />${zone.name} 순위가 올라오면 여기에 보여요.</p>`;
  if (weeks.length === 1) return buildRankList(weeks[0].guilds) + buildCutSummary(weeks);
  if (recordPeriod === "month") return buildWeekCards(weeks) + buildCutSummary(weeks) + buildCutChart(weeks);
  return `<h3>순위별 평균 점수</h3>${buildRankList(getRankAverages(weeks))}${buildCutSummary(weeks)}${buildCutChart(weeks)}`;
}

function getRankAverages(weeks) {
  return Array.from({ length: CUT_RANK }, (_, i) => {
    const scores = weeks.map((week) => week.guilds[i]?.score).filter((score) => score !== undefined);
    if (!scores.length) return null;
    return { name: `${formatNumber(Math.min(...scores))} ~ ${formatNumber(Math.max(...scores))}`, score: Math.round(average(scores)) };
  }).filter(Boolean);
}

const MIN_BAR_RANGE = 0.1;

function buildRankList(guilds) {
  const best = guilds[0].score || 1;
  const range = Math.max(best - guilds.at(-1).score, best * MIN_BAR_RANGE);
  const rows = guilds.map(({ name, score }, i) => {
    const width = Math.round(100 - ((best - score) / range) * 88);
    const isCut = i === CUT_RANK - 1;
    return `
      <li class="${isCut ? "cut" : ""}" style="--i: ${i}; --width: ${width}%">
        <i>${i + 1}</i>
        <b>${escapeHTML(name)}${isCut ? "<small>망토 컷</small>" : ""}</b>
        <strong>${formatNumber(score)}<small>${i ? `위와 -${formatNumber(guilds[i - 1].score - score)}` : "1등"}</small></strong>
      </li>`;
  });
  return `<ol class="rank-list">${rows.join("")}</ol>`;
}

function buildWeekCards(weeks) {
  const cards = weeks.map(({ date, guilds }, i) => `
    <section class="week-card" style="--i: ${i}">
      <h4>${formatDate(date)}</h4>
      <ol>${guilds.map(({ name, score }, rank) => `
        <li class="${rank === CUT_RANK - 1 ? "cut" : ""}"><i>${rank + 1}</i><b>${escapeHTML(name)}</b><span>${formatNumber(score)}</span></li>`).join("")}
      </ol>
    </section>`);
  return `<h3>주간 순위</h3><div class="week-cards">${cards.join("")}</div>`;
}

function buildCutSummary(weeks) {
  const cuts = getCuts(weeks);
  if (!cuts.length) return "";
  const tiles = [["5등 판당 평균", average(cuts) / SETTINGS.totalGames]];
  if (weeks.length === 1) {
    const best = weeks[0].guilds[0].score;
    tiles.push(["1등 판당 평균", best / SETTINGS.totalGames], ["1등과 5등 차이", best - cuts[0]]);
  } else {
    tiles.push(["가장 낮았던 컷", Math.min(...cuts)], ["가장 높았던 컷", Math.max(...cuts)]);
  }
  return `<div class="cut-tiles">${tiles.map(([title, value], i) => `<div style="--i: ${i}">${title}<b>${formatNumber(value)}점</b></div>`).join("")}</div>`;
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

function buildCutChart(shownWeeks) {
  const weeks = shownWeeks.filter((week) => getCut(week) !== null).reverse();
  if (weeks.length < 2) return "";

  const width = Math.max(270, $("#recordsContent").clientWidth - (innerWidth > 600 ? 56 : 28));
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
        <polyline class="chart-line" pathLength="1" points="${points.map(({ x, y }) => `${x},${y}`).join(" ")}" />
        ${dots.join("")}
        <text class="chart-label" x="${last.x + 8}" y="${last.y - 12}" text-anchor="end">${formatNumber(getCut(last.week))}</text>
      </svg>
      <div class="chart-tooltip hidden"></div>
    </div>`;
}

function bindCutChart(shownWeeks) {
  const chart = $(".cut-chart");
  if (!chart) return;
  const svg = chart.querySelector("svg");
  const cursor = chart.querySelector(".chart-cursor");
  const tooltip = chart.querySelector(".chart-tooltip");
  const dots = [...chart.querySelectorAll(".chart-dot")];
  const weeks = shownWeeks.filter((week) => getCut(week) !== null).reverse();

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

function openRecordForm() {
  if (!records) return alert("기존 기록을 먼저 불러와야 해요. 기록실을 닫고 다시 열어주세요.");
  runAsAdmin(showRecordForm);
}

function showRecordForm() {
  if (!recordZone) return;
  $("#recordFormTitle").textContent = `${recordZone} 기록 추가`;
  $("#recordDate").value = getLastSaturday();
  $("#recordText").value = "";
  hide("#recordDone");
  hide("#btnAddRecord");
  show("#recordForm");
  resetCapture();
  $("#recordForm").append($("#githubBox"));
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
  recordBook = { ...recordBook, [recordZone]: mergeWeek(records, { date, guilds }) };

  const url = URL.createObjectURL(new Blob([serializeRecordBook(recordBook)], { type: "text/plain;charset=utf-8" }));
  downloadFile(url, RECORDS_FILE);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showSavedWeek(date);
  showRecordDone("받은 records.txt를 GitHub에 올리면 모두에게 보여요. 올리기 전까지는 이 화면에서만 보여요. 파일 이름이 records (1).txt처럼 됐다면 records.txt로 바꿔서 올려주세요.");
}

function showSavedWeek(date) {
  records = recordBook[recordZone];
  setRivals(recordBook);
  recordPeriod = records[0].date === date ? "week" : "all";
  pickedDate = recordPeriod === "all" ? date : "";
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
  $("#recordsContent").onchange = (e) => {
    if (e.target.id !== "recordPick") return;
    pickedDate = e.target.value;
    renderRecords();
    $("#recordPick").focus({ preventScroll: true });
  };
  $("#recordsContent").onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    if (button.dataset.period) {
      recordPeriod = button.dataset.period;
      pickedDate = "";
      if (recordZone) renderRecords();
      else renderRecordZones(true);
      $(`#recordsContent [data-period="${recordPeriod}"]`).focus({ preventScroll: true });
    } else if (button.dataset.zone !== recordZone && canLeaveForm()) {
      if (button.dataset.zone) openRecordZone(button.dataset.zone, button);
      else if ("back" in button.dataset) renderRecordZones();
    }
  };
}
