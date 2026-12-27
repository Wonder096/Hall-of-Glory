let tabs = [];
let activeTabId = null;
let landingPage = 0;
let editing = null;
let suspects = null;
let state = null;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const show = (selector) => $(selector).classList.remove("hidden");
const hide = (selector) => $(selector).classList.add("hidden");

function safeInt(value, fallback = 0) {
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? fallback : parsed;
}

function escapeHTML(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function nowText() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const date = [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())].join("-");
  const time = [p(d.getHours()), p(d.getMinutes()), p(d.getSeconds())].join(":");
  return `${date} ${time}`;
}

function renderUpdateBadge() {
  const isNew = localStorage.getItem(SEEN_VERSION_KEY) !== APP_VERSION;
  $("#btnUpdates").classList.toggle("has-new", isNew);
}

function openUpdates() {
  $("#updateList").innerHTML = UPDATES.map(({ version, date, items }) => `
    <section class="update-item">
      <h3>${version} <small>${date}</small></h3>
      <ul>${items.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>
    </section>`).join("");
  $("#updateStatus").textContent = `지금 버전은 ${APP_VERSION}이에요.`;
  hide("#btnReloadLatest");
  show("#btnCheckUpdate");
  localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
  renderUpdateBadge();
  show("#updateModal");
}

async function checkUpdate() {
  $("#updateStatus").textContent = "확인하고 있어요...";
  try {
    const response = await fetch(`config.js?t=${Date.now()}`, { cache: "no-store" });
    const latest = (await response.text()).match(/APP_VERSION = "([^"]+)"/)[1];
    const isLatest = latest === APP_VERSION;
    $("#updateStatus").textContent = isLatest
      ? `최신 버전(${APP_VERSION})을 쓰고 있어요.`
      : `새 버전 ${latest}이 나왔어요! 점수 기록은 그대로 남아요.`;
    $("#btnReloadLatest").classList.toggle("hidden", isLatest);
    $("#btnCheckUpdate").classList.toggle("hidden", !isLatest);
  } catch {
    $("#updateStatus").textContent = "확인하지 못했어요. 인터넷 연결을 확인하고 다시 눌러주세요.";
  }
}

function reloadLatest() {
  location.replace(`${location.pathname}?t=${Date.now()}`);
}

const isDarkTheme = () => document.documentElement.dataset.theme === "dark";

function renderThemeToggle() {
  const isDark = isDarkTheme();
  $("#themeToggle").setAttribute("aria-checked", isDark);
  $("#themeToggle .theme-state").textContent = isDark ? "ON" : "OFF";
}

function toggleTheme() {
  const theme = isDarkTheme() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  renderThemeToggle();
}

const isMotionOn = () => document.documentElement.dataset.motion !== "off";

function renderMotionToggle() {
  $("#motionToggle").setAttribute("aria-checked", isMotionOn());
  $("#motionToggle .switch-state").textContent = isMotionOn() ? "ON" : "OFF";
}

function toggleMotion() {
  const motion = isMotionOn() ? "off" : "on";
  document.documentElement.dataset.motion = motion;
  localStorage.setItem(MOTION_KEY, motion);
  if (!isMotionOn()) finishCounting();
  renderMotionToggle();
}

const COUNT_TIME = 700;
const counting = new Map();
let lastTotal = { tabId: null, total: 0 };

function finishCounting() {
  counting.forEach((finalText, el) => { el.textContent = finalText; });
  counting.clear();
}

function countUp(el, from, to, format) {
  if (!isMotionOn() || from === to) return;
  counting.set(el, format(to));
  el.textContent = format(from);
  const startedAt = performance.now();
  const step = (now) => {
    if (!counting.has(el)) return;
    const progress = Math.min(1, Math.max(0, now - startedAt) / COUNT_TIME);
    el.textContent = format(Math.round(from + (to - from) * (1 - (1 - progress) ** 3)));
    if (progress < 1) requestAnimationFrame(step);
    else counting.delete(el);
  };
  requestAnimationFrame(step);
}

function animateTotal() {
  const total = sumScores(state.players, state.totals);
  const { tabId, total: before } = lastTotal;
  lastTotal = { tabId: activeTabId, total };
  if (tabId !== activeTabId || before === total || getMode().isTeam) return;
  const el = $("#board .kpi .v-main");
  el.classList.add("pop");
  countUp(el, before, total, (value) => `${value}점`);
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    alert(successMessage);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.className = "copy-helper";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    alert(copied ? successMessage : "복사에 실패했습니다.");
  }
}

function downloadFile(href, filename) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

const INITIALS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";

async function shareSite() {
  const url = location.origin + location.pathname;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      return await navigator.share({ title: document.title, url });
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  copyText(url, "사이트 주소가 복사되었습니다!\n디스코드나 카카오톡에 붙여넣기 하세요.");
}

function openGuide() {
  const { goalPoints, retaPoints, xPoints } = state?.settings ?? SETTINGS;
  $("#guidePoints").innerHTML = Object.keys(goalPoints).map((rank) => `
    <tr><td>${rank}등</td><td>${goalPoints[rank]}점</td><td>${retaPoints[rank]}점</td><td>${xPoints}점</td></tr>`).join("");
  show("#guideModal");
  $("#guideModal .modal-body").scrollTop = 0;
}

function getConsonants(text) {
  return [...text].map((char) => {
    if (char === "f") return "ㄹ";
    if (char === "c") return "ㅊ";
    const code = char.charCodeAt(0) - 0xac00;
    return code >= 0 && code < 11172 ? INITIALS[Math.floor(code / 588)] : char;
  });
}

function findByPoints(points) {
  const matches = [];
  for (let rank = 1; rank <= 8; rank++) {
    if (safeInt(state.settings.goalPoints[rank]) === points) matches.push({ rank, re: false, x: false });
    if (safeInt(state.settings.retaPoints[rank]) === points) matches.push({ rank, re: true, x: false });
  }
  return matches.length === 1 ? matches[0] : null;
}

function parseToken(token) {
  const text = token
    .normalize("NFC")
    .toLowerCase()
    .replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    .replace(/[^0-9a-zㄱ-ㅣ가-힣]/g, "");
  if (!text) throw new Error("입력이 비어 있어요");

  const numbers = text.match(/\d+/g);
  if (!numbers) throw new Error("등수도 적어주세요. 예: 1완주, 1리타");
  if (new Set(numbers).size > 1) throw new Error("숫자는 하나만 적어주세요");

  const number = Number(numbers[0]);
  const letters = text.replace(/\d+|등/g, "");
  if (number > 8 && !letters) {
    const found = findByPoints(number);
    if (found) return found;
  }
  if (number < 1 || number > 8) throw new Error("등수는 1~8만 가능해요");

  const consonants = getConsonants(letters);
  const re = consonants.includes("ㄹ");
  const x = consonants.includes("ㅊ");
  const isFinish = /^(완|ㅇㅈ)/.test(letters);
  if (re + x + isFinish > 1) throw new Error("완주, 리타, 초사 중 하나만 적어주세요");
  if (letters && !re && !x && !isFinish) throw new Error("완주는 1, 리타는 1리, 초사는 1초로 적어주세요");
  return { rank: number, re, x };
}

function scoreFrom({ rank, re, x }) {
  const { goalPoints, retaPoints, xPoints } = state.settings;
  if (x) return safeInt(xPoints);
  return safeInt((re ? retaPoints : goalPoints)[rank]);
}

function rankLabel({ rank, re, x }) {
  if (x) return `${rank}등 초사`;
  if (re) return `${rank}등 리타`;
  return `${rank}등`;
}

const isRedSlot = (index) => index < TEAM_SIZE;

function sumScores(players, scores) {
  return players.reduce((sum, name) => sum + safeInt(scores[name]), 0);
}

function getTeamTotals(scores) {
  return {
    red: sumScores(state.players.slice(0, TEAM_SIZE), scores),
    blue: sumScores(state.players.slice(TEAM_SIZE), scores),
  };
}

function getRanking() {
  return state.players
    .map((name, i) => ({ name, score: safeInt(state.totals[name]), isRed: isRedSlot(i) }))
    .sort((a, b) => b.score - a.score);
}

function recalculateHistory() {
  const totals = Object.fromEntries(state.players.map((name) => [name, 0]));

  state.history.forEach((round) => {
    round.delta = {};
    state.players.forEach((name, i) => {
      const score = scoreFrom(round.parsed[i]);
      round.delta[name] = score;
      totals[name] += score;
    });
  });

  state.totals = totals;
  saveState();
  render();
}

const getMode = () => MODES[state.mode];

function copyPointSettings() {
  return {
    goalPoints: { ...SETTINGS.goalPoints },
    retaPoints: { ...SETTINGS.retaPoints },
    xPoints: SETTINGS.xPoints,
  };
}

function createState(mode, players = Array(MODES[mode].rosterSize).fill(""), zone = null) {
  return {
    mode,
    players,
    totals: {},
    history: [],
    zone,
    mapGroup: zone || DEFAULT_MAP_GROUP,
    settings: copyPointSettings(),
  };
}

function normalizeState(data, mode) {
  const result = createState(mode);
  if (Array.isArray(data?.players)) {
    result.players = result.players.map((_, i) => String(data.players[i] ?? ""));
  }
  if (data?.totals && typeof data.totals === "object") result.totals = data.totals;
  if (Array.isArray(data?.history)) result.history = data.history;
  if (data?.settings?.goalPoints && data.settings.retaPoints) result.settings = data.settings;
  if (MAP_GROUPS[data?.mapGroup]) result.mapGroup = data.mapGroup;
  if (MAP_GROUPS[data?.zone]) result.zone = result.mapGroup = data.zone;
  return result;
}

function saveState() {
  if (activeTabId) localStorage.setItem(STATE_PREFIX + activeTabId, JSON.stringify(state));
}

function isRegistered() {
  const names = state.players.map((name) => name.trim());
  return names.every(Boolean) && new Set(names).size === names.length;
}

const isFinished = () => state.history.length >= SETTINGS.totalGames;
const getRemainingGames = () => Math.max(0, SETTINGS.totalGames - state.history.length);

function syncTotals() {
  state.totals = Object.fromEntries(
    state.players.map((name) => [name, safeInt(state.totals[name])])
  );
}

const getActiveTab = () => tabs.find((tab) => tab.id === activeTabId);
const getActiveTabName = () => getActiveTab()?.name || "점수판";

function showLanding() {
  renderLandingTabs();
  show("#landingView");
  hide("#mainAppView");
  hide("#zoneView");
  document.body.classList.remove("in-app", "in-zone");
}

function showApp() {
  hide("#landingView");
  hide("#zoneView");
  show("#mainAppView");
  document.body.classList.remove("in-zone");
  document.body.classList.add("in-app");
}

function initTabs() {
  try {
    const saved = JSON.parse(localStorage.getItem(TABS_KEY));
    tabs = Array.isArray(saved) ? saved : [];
  } catch {
    tabs = [];
  }

  activeTabId = null;
  openActiveTab();
}

function saveTabs() {
  localStorage.setItem(TABS_KEY, JSON.stringify(tabs));
  if (activeTabId) localStorage.setItem(ACTIVE_TAB_KEY, activeTabId);
  else localStorage.removeItem(ACTIVE_TAB_KEY);
}

function openActiveTab() {
  renderTabs();
  if (!activeTabId) return showLanding();

  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STATE_PREFIX + activeTabId));
  } catch {}
  editing = null;
  state = normalizeState(saved, getActiveTab().mode || "occ");
  showApp();
  render();
}

function readTypedInputs() {
  return {
    map: $("#mapSelect").value,
    randomMap: $("#randomMapSelect").value,
    ranks: $$("#scoreInputs input").map((input) => input.value),
    focused: $$("#scoreInputs input").indexOf(document.activeElement),
  };
}

function restoreTypedInputs({ map, randomMap, ranks, focused }) {
  $("#mapSelect").value = map;
  onMapChange();
  $("#randomMapSelect").value = randomMap;
  const inputs = $$("#scoreInputs input");
  inputs.forEach((input, i) => { input.value = ranks[i] ?? ""; });
  inputs[focused]?.focus({ preventScroll: true });
  updateAddButton();
}

function syncState(saved) {
  const wasEditing = editing;
  const isRenaming = isRegistered() && $("#mainBoard").classList.contains("hidden");
  const typed = readTypedInputs();
  editing = null;
  state = normalizeState(JSON.parse(saved), getActiveTab().mode || "occ");
  if (isRenaming && isRegistered()) return;
  render();
  if (wasEditing) $("#mapSelect").value = "";
  else if (isRegistered()) restoreTypedInputs(typed);
}

function syncTabs(saved) {
  tabs = JSON.parse(saved) ?? [];
  if (activeTabId && getActiveTab()) return renderTabs();
  if (activeTabId) {
    activeTabId = null;
    return showLanding();
  }
  renderLandingTabs();
}

function onOtherWindowSaved({ key, newValue }) {
  if (key === TABS_KEY) syncTabs(newValue);
  else if (activeTabId && newValue && key === STATE_PREFIX + activeTabId) syncState(newValue);
}

function selectTab(id) {
  activeTabId = id;
  saveTabs();
  openActiveTab();
}

function createTab(mode, players, zone) {
  const id = `tab_${Date.now()}`;
  tabs.push({ id, name: `${tabs.length + 1}번째 ${zone ? getZone(zone).name : MODES[mode].tabTitle}`, mode });
  activeTabId = id;
  saveTabs();

  editing = null;
  state = createState(mode, players, zone);
  saveState();

  showApp();
  renderTabs();
  render();
}

function renameTab(tab) {
  const name = prompt("새로운 점수판 이름을 입력해주세요:", tab.name)?.trim();
  if (!name) return;
  tab.name = name;
  saveTabs();
  renderTabs();
}

function deleteTab(tab) {
  if (!confirm(`'${tab.name}' 탭을 정말 삭제하시겠습니까?\n삭제된 데이터는 복구할 수 없습니다.`)) return;

  localStorage.removeItem(STATE_PREFIX + tab.id);
  tabs = tabs.filter((t) => t.id !== tab.id);
  selectTab(activeTabId === tab.id ? tabs[0]?.id ?? null : activeTabId);
}

function createElement(tag, className, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function createTabElement(tab) {
  const el = createElement("div", `tab ${tab.id === activeTabId ? "active" : ""}`);

  const name = createElement("span", "tab-name", tab.name);
  name.title = "더블클릭하여 이름 변경";
  name.onclick = () => { if (tab.id !== activeTabId) selectTab(tab.id); };
  name.ondblclick = () => renameTab(tab);

  const close = createElement("button", "tab-close", "×");
  close.onclick = () => deleteTab(tab);

  el.append(name, close);
  return el;
}

function renderLandingTabs() {
  const pageCount = Math.max(1, Math.ceil(tabs.length / LANDING_TABS_PER_PAGE));
  landingPage = Math.min(Math.max(landingPage, 0), pageCount - 1);

  const start = landingPage * LANDING_TABS_PER_PAGE;
  const tabButtons = tabs.slice(start, start + LANDING_TABS_PER_PAGE).map((tab) => {
    const button = createElement("button", "ghost landing-tab", tab.name);
    button.title = tab.name;
    button.onclick = () => selectTab(tab.id);
    return button;
  });

  const pageButtons = Array.from({ length: pageCount }, (_, page) => {
    const isActive = page === landingPage;
    const button = createElement("button", `ghost pager-number ${isActive ? "active" : ""}`, page + 1);
    if (isActive) button.setAttribute("aria-current", "page");
    button.onclick = () => goToLandingPage(page);
    return button;
  });

  $("#landingTabs").classList.toggle("hidden", !tabs.length);
  $("#landingTabs").classList.toggle("has-pages", pageCount > 1);
  $("#landingTabList").replaceChildren(...tabButtons);
  $("#landingPages").replaceChildren(...pageButtons);
  $("#landingPrev").disabled = landingPage === 0;
  $("#landingNext").disabled = landingPage === pageCount - 1;
}

function goToLandingPage(page) {
  landingPage = page;
  renderLandingTabs();
}

function renderTabs() {
  const home = createElement("button", "tab-home", "🏠 처음으로");
  home.onclick = showLanding;

  const add = createElement("button", "tab-add", "➕ 추가");
  add.onclick = () => selectTab(null);

  $("#tabsContainer").replaceChildren(home, ...tabs.map(createTabElement), add);
}

function playRegisterEffect({ left, top, width, height }) {
  if (!isMotionOn()) return;
  const burst = createElement("div", "register-burst");
  burst.style.left = `${left + width / 2}px`;
  burst.style.top = `${top + height / 2}px`;
  burst.innerHTML = Array.from({ length: 16 }, (_, i) => `<i style="--angle: ${i * 22.5}deg"></i>`).join("");
  document.body.append(burst);

  const board = $("#mainBoard");
  board.classList.add("arriving");
  setTimeout(() => {
    burst.remove();
    board.classList.remove("arriving");
  }, 1000);
}

function registerPlayers() {
  const names = $$("#playerInputs input").map((input) => input.value.trim());

  if (names.some((name) => !name)) return alert("닉네임을 모두 입력해주세요.");
  if (new Set(names).size !== names.length) {
    return alert("중복된 닉네임이 있습니다. 다르게 설정해주세요.");
  }

  const oldNames = state.players;
  const renameKeys = (scores) =>
    Object.fromEntries(names.map((name, i) => [name, safeInt(scores?.[oldNames[i]])]));

  state.totals = renameKeys(state.totals);
  state.history = state.history.map((round) => ({ ...round, delta: renameKeys(round.delta) }));
  editing = null;
  state.players = names;
  const buttonBox = $("#savePlayers").getBoundingClientRect();
  saveState();
  render();
  playRegisterEffect(buttonBox);
}

function editPlayers() {
  show("#registerCard");
  hide("#mainBoard");
  renderActionBar(false);
  $("#playerInputs input").focus();
}

function getSelectedMap() {
  const map = $("#mapSelect").value;
  if (map !== RANDOM_MAP) return map;

  const randomMap = $("#randomMapSelect").value;
  return randomMap && `${RANDOM_MAP} - ${randomMap}`;
}

function selectMapGroup(group) {
  if (group === state.mapGroup) return;
  state.mapGroup = group;
  saveState();
  renderMapPicker();
}

function fillMapSelect(selector, maps) {
  const select = $(selector);
  const selected = select.value;
  select.replaceChildren(select.options[0], ...maps.map((map) => new Option(map, map)));
  select.value = maps.includes(selected) ? selected : "";
}

function renderMapPicker() {
  const { mapGroupSuffix, hasRandomMap } = getMode();
  const { maps, hasRandomMap: groupHasRandomMap } = MAP_GROUPS[state.mapGroup];
  const canUseRandom = hasRandomMap && groupHasRandomMap;

  const groups = Object.entries(MAP_GROUPS).filter(([, { zoneOnly }]) => !zoneOnly);
  const buttons = groups.map(([group, { label }]) => {
    const isActive = group === state.mapGroup;
    const button = createElement(
      "button",
      `map-group-btn map-group-${group} ${isActive ? "active" : ""}`,
      label + mapGroupSuffix
    );
    button.setAttribute("aria-pressed", isActive);
    button.onclick = () => selectMapGroup(group);
    return button;
  });
  $("#mapGroups").classList.toggle("hidden", Boolean(state.zone));
  $("#mapGroups").replaceChildren(...buttons);

  const selectableMaps = canUseRandom ? [RANDOM_MAP, ...maps] : [...maps];
  if (editing?.extraMap) selectableMaps.push(editing.extraMap);
  fillMapSelect("#mapSelect", selectableMaps);
  fillMapSelect("#randomMapSelect", canUseRandom ? maps : []);
  onMapChange();
}

function onMapChange() {
  const isRandom = $("#mapSelect").value === RANDOM_MAP;
  $("#randomMapSelect").classList.toggle("hidden", !isRandom);
  if (!isRandom) $("#randomMapSelect").value = "";
  updateAddButton();
}

const isInputLocked = () => isFinished() && !editing;

function updateAddButton() {
  const allFilled = $$("#scoreInputs input").every((input) => input.value.trim());
  $("#addRound").disabled = !isRegistered() || isInputLocked() || !allFilled || !getSelectedMap();
  renderRoundCheck();
}

function renderRoundCheck() {
  const results = $$("#scoreInputs input").map((input) => {
    if (!input.value.trim()) return {};
    try {
      return { parsed: parseToken(input.value) };
    } catch (e) {
      return { error: e.message };
    }
  });

  let total = 0;
  $$("#scoreInputs .score-check").forEach((el, i) => {
    const { parsed, error } = results[i];
    const isDuplicate = parsed && results.some((other, j) => j !== i && other.parsed?.rank === parsed.rank);
    const score = parsed ? scoreFrom(parsed) : 0;
    total += score;

    el.classList.toggle("error", Boolean(error || isDuplicate));
    if (error) el.textContent = error;
    else if (isDuplicate) el.textContent = `${parsed.rank}등이 겹쳐요`;
    else if (parsed) el.innerHTML = `${rankLabel(parsed)} <b>${score}점</b>`;
    else el.textContent = "";
  });
  $("#roundTotal").textContent = `${total}점`;
  const isComplete = results.every(({ parsed }) => parsed);
  $("#roundGoal").textContent = editing ? "" : getRoundGoalText(isComplete ? total : 0);
}

function clearScoreInputs() {
  const inputs = $$("#scoreInputs input");
  inputs.forEach((input) => { input.value = ""; });
  inputs[0]?.focus();
  updateAddButton();
}

function findDuplicateRanks(parsed) {
  const namesByRank = {};
  parsed.forEach(({ rank }, i) => {
    (namesByRank[rank] ??= []).push(state.players[i]);
  });
  return Object.entries(namesByRank)
    .filter(([, names]) => names.length > 1)
    .map(([rank, names]) => `${rank}등: ${names.join(", ")}`)
    .join("\n");
}

function readRound() {
  const tokens = $$("#scoreInputs input").map((input) => input.value.trim());

  let parsed;
  try {
    parsed = tokens.map(parseToken);
  } catch (e) {
    alert(`입력값을 확인해주세요: ${e.message}`);
    return null;
  }

  const duplicates = findDuplicateRanks(parsed);
  if (duplicates) {
    alert(`등수가 중복되었습니다!\n${duplicates}`);
    return null;
  }

  const delta = Object.fromEntries(state.players.map((name, i) => [name, scoreFrom(parsed[i])]));
  return { map: getSelectedMap(), tokens, parsed, delta };
}

function addToTotals(delta, sign) {
  state.players.forEach((name) => {
    state.totals[name] = safeInt(state.totals[name]) + sign * safeInt(delta?.[name]);
  });
}

function submitRound() {
  const round = readRound();
  if (!round) return;
  if (editing) saveEditedRound(round);
  else addRound(round);
}

function addRound(round) {
  state.history.push({ ts: nowText(), ...round });
  addToTotals(round.delta, 1);
  saveState();
  $("#mapSelect").value = "";
  render();
}

function tokenFrom({ rank, re, x }) {
  if (x) return `${rank}초`;
  return re ? `${rank}리` : String(rank);
}

function startEditRound(index) {
  const round = state.history[index];
  const map = round.map || "";
  const selectableGroups = state.zone
    ? [state.zone]
    : [state.mapGroup, ...Object.keys(MAP_GROUPS).filter((key) => !MAP_GROUPS[key].zoneOnly)];
  const group = selectableGroups.find((key) => MAP_GROUPS[key].maps.includes(map));

  editing = {
    index,
    previousGroup: editing ? editing.previousGroup : state.mapGroup,
    extraMap: group ? "" : map,
  };
  if (group) state.mapGroup = group;

  render();
  $("#mapSelect").value = map;
  $$("#scoreInputs input").forEach((input, i) => { input.value = tokenFrom(round.parsed[i]); });
  onMapChange();
  $("#scoreCard").scrollIntoView({ behavior: "smooth", block: "start" });
}

function finishEditing() {
  state.mapGroup = editing.previousGroup;
  editing = null;
  saveState();
  $("#mapSelect").value = "";
  render();
}

function saveEditedRound(round) {
  const { index } = editing;
  addToTotals(state.history[index].delta, -1);
  addToTotals(round.delta, 1);
  state.history[index] = { ...state.history[index], ...round };
  finishEditing();

  const entry = $(`[data-entry="${index}"]`);
  entry.classList.add("saved");
  entry.scrollIntoView({ behavior: "smooth", block: "center" });
}

function undoRound() {
  if (!state.history.length) return alert("되돌릴 기록이 없습니다.");
  if (!confirm("마지막 1판의 기록을 삭제하시겠습니까?")) return;

  editing = null;
  const { delta } = state.history.pop();
  addToTotals(delta, -1);
  saveState();
  render();
}

function deleteRound(index) {
  if (!confirm(`${index + 1}판 기록을 삭제하시겠습니까?`)) return;
  editing = null;
  state.history.splice(index, 1);
  recalculateHistory();
}

const getHistoryKey = () => activeTabId + JSON.stringify(state.history.map((round) => round.parsed));
const isSuspect = (index) => suspects?.key === getHistoryKey() && suspects.indexes.has(index);

function findScoreUnit() {
  const { goalPoints, retaPoints, xPoints } = state.settings;
  const points = [...Object.values(goalPoints), ...Object.values(retaPoints), xPoints].map(Math.abs);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  return points.reduce(gcd, 0);
}

function getSuspectLevel(from, to) {
  const isSameResult = from.re === to.re && from.x === to.x;
  if (from.rank === to.rank) return 0;
  if (isSameResult) return Math.abs(from.rank - to.rank) === 1 ? 1 : 2;
  return 3;
}

function findSuspects(diff, player) {
  const found = [];
  state.history.forEach((round, index) => {
    state.players.forEach((name, i) => {
      if (player && name !== player) return;
      const from = round.parsed[i];
      const otherRanks = round.parsed.filter((_, j) => j !== i).map((result) => result.rank);

      for (let rank = 1; rank <= 8; rank++) {
        if (otherRanks.includes(rank)) continue;
        const options = [{ rank, re: false, x: false }, { rank, re: true, x: false }];
        if (rank === from.rank) options.push({ rank, re: false, x: true });
        options.forEach((to) => {
          if (scoreFrom(to) - safeInt(round.delta[name]) !== diff) return;
          found.push({ index, map: round.map, name, from, to, level: getSuspectLevel(from, to) });
        });
      }
    });
  });
  return found.sort((a, b) => a.level - b.level || b.index - a.index);
}

function findRepeatedRounds(diff, player) {
  const names = player ? [player] : state.players;
  const key = (round) => round.map + JSON.stringify(round.parsed);
  return state.history
    .map((_, index) => index)
    .filter((index) => index > 0 && key(state.history[index]) === key(state.history[index - 1]))
    .filter((index) => sumScores(names, state.history[index].delta) === -diff);
}

const resultLabel = (result) => rankLabel(result) + (result.re || result.x ? "" : " 완주");

function buildSuspectItem(index, map, description, isRepeated = false) {
  return `
    <li>
      <div>
        <strong>${index + 1}판</strong> ${escapeHTML(map || "맵 미지정")}
        <div>${description}</div>
      </div>
      ${isRepeated
        ? `<button class="del-btn" data-repeated="${index}">삭제</button>`
        : `<button class="edit-btn" data-suspect="${index}">수정</button>`}
    </li>`;
}

function buildSuspectGroup(title, items) {
  const rows = items.map(({ index, map, name, from, to }) =>
    buildSuspectItem(index, map, `${escapeHTML(name)}: ${resultLabel(from)} → <b>${resultLabel(to)}</b>`)
  );
  return items.length ? `<h3>${title}</h3><ul class="suspect-list">${rows.join("")}</ul>` : "";
}

function buildRepeatedGroup(repeated) {
  if (!repeated.length) return "";
  const rows = repeated.map((index) =>
    buildSuspectItem(index, state.history[index].map, `바로 앞 ${index}판과 맵과 순위가 똑같아요.`, true)
  );
  return `<h3>두 번 들어갔을 수 있어요</h3><ul class="suspect-list">${rows.join("")}</ul>`;
}

function buildSuspectResult(diff, player) {
  const gap = `<p class="suspect-gap">사이트 점수가 실제보다 <b>${Math.abs(diff)}점 ${diff > 0 ? "적어요" : "많아요"}</b>.</p>`;

  const unit = findScoreUnit();
  if (unit > 1 && diff % unit !== 0) {
    return `${gap}<p>나올 수 없는 차이예요. 실제 점수를 잘못 적었는지 확인해주세요.</p>`;
  }

  const found = findSuspects(diff, player);
  const byLevel = (...levels) => found.filter(({ level }) => levels.includes(level));
  const likely = byLevel(0, 1);
  const others = byLevel(2, 3);
  const repeatedRounds = findRepeatedRounds(diff, player);
  const repeated = buildRepeatedGroup(repeatedRounds);
  suspects = {
    key: getHistoryKey(),
    indexes: new Set([
      ...repeatedRounds,
      ...(likely.length || repeated ? likely : others).map(({ index }) => index),
    ]),
  };

  const missing = state.history.length < SETTINGS.totalGames
    ? `<p class="suspect-tip">지금 ${state.history.length}판만 기록돼 있어요. 빠뜨린 판이 없는지도 확인해주세요.</p>`
    : "";
  if (!found.length && !repeated) {
    return `${gap}<p>한 판만 고쳐서는 맞지 않아요. 두 판 이상 틀렸을 수 있어요. 선수별 실제 점수를 안다면 선수를 골라서 한 명씩 찾아보세요.</p>${missing}`;
  }

  const othersHTML = others.length
    ? `<details ${likely.length || repeated ? "" : "open"}><summary>다른 가능성 ${others.length}개</summary>${buildSuspectGroup("등수나 결과를 다르게 적은 경우", others)}</details>`
    : "";
  return gap + repeated
    + buildSuspectGroup("완주, 리타, 초사를 바꿔 적은 것 같아요", byLevel(0))
    + buildSuspectGroup("등수를 하나 다르게 적은 것 같아요", byLevel(1))
    + othersHTML + missing;
}

function openSuspectModal() {
  if (!state.history.length) return alert("기록이 최소 1판 이상 있어야 합니다.");
  const allLabel = getMode().isTeam ? "전체 합계" : "우리 팀 전체";
  $("#suspectTarget").replaceChildren(
    new Option(allLabel, ""),
    ...state.players.map((name) => new Option(name, name))
  );
  $("#suspectScore").value = "";
  $("#suspectResult").innerHTML = "";
  renderSuspectCurrent();
  show("#suspectModal");
}

function getSuspectCurrent() {
  const player = $("#suspectTarget").value;
  return player ? safeInt(state.totals[player]) : sumScores(state.players, state.totals);
}

function renderSuspectCurrent() {
  $("#suspectCurrent").textContent = `${getSuspectCurrent()}점`;
  $("#suspectResult").innerHTML = "";
}

function runSuspectSearch() {
  const actual = $("#suspectScore").value.replace(/[^0-9]/g, "");
  if (!actual) return alert("게임에서 확인한 실제 점수를 적어주세요.");

  const diff = Number(actual) - getSuspectCurrent();
  suspects = null;
  $("#suspectResult").innerHTML = diff === 0
    ? `<p class="suspect-gap">점수가 딱 맞아요! 🎉</p>`
    : buildSuspectResult(diff, $("#suspectTarget").value);
  $("#gameLog").innerHTML = buildLogHTML();
}

function resetAll() {
  if (!confirm("현재 점수판의 모든 데이터를 초기화하시겠습니까?")) return;
  const games = state.history.length;
  if (games && !confirm(`⚠️ 정말 리셋할까요?\n\n${games}판 기록과 닉네임이 모두 지워지고, 되돌릴 수 없어요.`)) return;
  editing = null;
  state = createState(state.mode, undefined, state.zone);
  saveState();
  render();
}

function renderActionBar(isPlaying) {
  $$(".action-bar button").forEach((button) => {
    button.classList.toggle("hidden", !isPlaying && button.id !== "importData");
  });
  $("#saveNote").textContent = isPlaying
    ? "점수는 이 기기에 자동으로 저장돼요. 다른 기기로 옮길 때만 파일로 저장해 주세요."
    : "전에 파일로 저장한 점수판이 있으면 불러올 수 있어요.";
}

function render() {
  if (!activeTabId) return;
  const registered = isRegistered();

  $("#registerHint").textContent = getMode().registerHint;
  renderZoneBadge();
  $("#registerCard").classList.toggle("hidden", registered);
  $("#mainBoard").classList.toggle("hidden", !registered);
  renderActionBar(registered);

  renderInputs($("#playerInputs"), createPlayerInput);
  renderInputs($("#scoreInputs"), createScoreInput);
  if (!registered) return;

  syncTotals();
  finishCounting();
  $("#board").innerHTML = buildKpiHTML() + buildRankingHTML();
  animateTotal();
  $("#gameLog").innerHTML = buildLogHTML();
  renderRival();
  renderMapPicker();
  renderStatus();
  updateAddButton();
}

function renderZoneBadge() {
  const zone = state.zone && getZone(state.zone);
  $("#zoneBadge").classList.toggle("hidden", !zone);
  if (!zone) return;
  $("#zoneBadge").style.setProperty("--zone", zone.color);
  $("#zoneBadge").innerHTML = `${buildMedal(zone)}<span>${zone.name}</span>`;
}

function renderStatus() {
  const finished = isFinished();

  $("#playStatus").className = finished ? "pill success-pill" : "pill";
  $("#playStatus").textContent = finished
    ? `${SETTINGS.totalGames}판 완료했어요 🎉`
    : `진행: ${state.history.length}판 · 남은 판 ${getRemainingGames()}판`;

  $$("#scoreInputs input, #clearInputs, #mapGroups button, #mapSelect, #randomMapSelect").forEach((el) => {
    el.disabled = isInputLocked();
  });

  $("#scoreTitle").textContent = editing ? `${editing.index + 1}판 수정` : "순위 입력";
  $("#addRound").textContent = editing ? "수정 저장" : "점수 추가";
  $("#cancelEdit").classList.toggle("hidden", !editing);
  $("#scoreCard").classList.toggle("editing", Boolean(editing));
}

function createPlayerInput(index) {
  const wrap = createElement("div", "input-wrap");
  const input = document.createElement("input");
  input.placeholder = `${getMode().slots[index]} 닉네임`;
  input.value = state.players[index];
  wrap.append(input);
  return wrap;
}

function createScoreInput(index) {
  const wrap = createElement("div", "input-wrap");
  const label = createElement("div", "label big-label", state.players[index] || getMode().slots[index]);
  const input = document.createElement("input");
  input.setAttribute("aria-label", `${label.textContent} 순위`);
  input.placeholder = "예: 1, 1리, 1초";
  input.oninput = updateAddButton;
  input.onkeydown = (e) => onScoreKeydown(e, index);
  const check = createElement("div", "score-check");
  check.setAttribute("aria-live", "polite");
  wrap.append(label, input, check);
  return wrap;
}

function onScoreKeydown(e, index) {
  if (e.key === "Enter") {
    e.preventDefault();
    const next = $$("#scoreInputs input")[index + 1];
    if (next) next.focus();
    else if (!$("#addRound").disabled) submitRound();
  } else if (e.key === "Escape") {
    e.preventDefault();
    clearScoreInputs();
  }
}

function renderInputs(container, createInput) {
  const inputs = state.players.map((_, i) => createInput(i));

  if (!getMode().isTeam) {
    container.className = "grid";
    container.replaceChildren(...inputs);
    return;
  }

  const createGroup = (color, title, children) => {
    const group = createElement("div", `team-group team-${color}`);
    group.append(createElement("div", "team-title", title), ...children);
    return group;
  };
  container.className = "grid-team";
  container.replaceChildren(
    createGroup("red", "레드팀", inputs.slice(0, TEAM_SIZE)),
    createGroup("blue", "블루팀", inputs.slice(TEAM_SIZE))
  );
}

function buildKpiBox(title, value, { boxClass = "", note = "" } = {}) {
  return `
    <div class="box ${boxClass}">
      <div class="t">${title}</div>
      <div class="v"><span class="v-main">${value}</span>${note}</div>
    </div>`;
}

function buildKpiHTML() {
  const remain = getRemainingGames();

  if (getMode().isTeam) {
    const { red, blue } = getTeamTotals(state.totals);
    return `
      <div class="kpi team-kpi">
        ${buildKpiBox("레드팀 점수", `${red}점`, { boxClass: "red-box" })}
        ${buildKpiBox("남은 판 수", `${remain}판`, { boxClass: "vs-box" })}
        ${buildKpiBox("블루팀 점수", `${blue}점`, { boxClass: "blue-box" })}
      </div>`;
  }

  const current = sumScores(state.players, state.totals);
  const maxPerGame = state.players.reduce((sum, _, i) => sum + safeInt(state.settings.goalPoints[i + 1]), 0);
  const maxPossible = current + remain * maxPerGame;
  const diff = maxPossible - SETTINGS.totalGames * maxPerGame;
  const diffText = diff === 0 ? "±0점" : `${diff > 0 ? "+" : ""}${diff}점`;
  return `
    <div class="kpi">
      ${buildKpiBox("현재 점령 점수", `${current}점`)}
      ${buildKpiBox("남은 판 수", `${remain}판`)}
      ${buildKpiBox("최대 가능 점수", `${maxPossible}점`, { note: `<span class="diff">(${diffText})</span>` })}
    </div>`;
}

function buildRankingHTML() {
  const rowClass = (isRed) => {
    if (!getMode().isTeam) return "";
    return isRed ? "row-red" : "row-blue";
  };
  const rows = getRanking().map(({ name, score, isRed }, i) => `
    <tr class="${rowClass(isRed)}">
      <td>${i + 1}</td>
      <td><span class="player-link" data-player="${escapeHTML(name)}">${escapeHTML(name)}</span></td>
      <td class="score-cell">${score}</td>
    </tr>`);

  return `
    <table class="table">
      <thead><tr><th>순위</th><th>이름</th><th>점수</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table>`;
}

function buildLogHTML() {
  if (!state.history.length) return `<div class="empty-log">아직 기록이 없습니다.</div>`;
  return state.history.map(buildLogEntry).reverse().join("");
}

function buildLogEntry(round, index) {
  const { isTeam } = getMode();

  let teamScore = "";
  if (isTeam) {
    const { red, blue } = getTeamTotals(round.delta);
    teamScore = `
      <div class="log-vs">
        <span class="log-red">🔴 ${red}</span>
        <span class="log-vs-sep">vs</span>
        <span class="log-blue">🔵 ${blue}</span>
      </div>`;
  }

  const lines = state.players
    .map((name, i) => ({ name, isRed: isRedSlot(i), result: round.parsed[i] }))
    .sort((a, b) => a.result.rank - b.result.rank)
    .map(({ name, isRed, result }) => {
      const color = isTeam ? (isRed ? "log-red" : "log-blue") : "";
      const failMark = result.re || result.x ? ` <span class="log-fail">❌</span>` : "";
      return `<span class="${color}">${escapeHTML(name)} ㅣ ${rankLabel(result)} ㅣ ${round.delta[name]}점${failMark}</span>`;
    });

  return `
    <div class="log-entry ${editing?.index === index ? "editing" : ""}" data-entry="${index}">
      <div class="log-head">
        <div class="log-title-group">
          <div class="log-badge">${index + 1}판 [ ${escapeHTML(round.map || "맵 미지정")} ]</div>
          ${isSuspect(index) ? '<span class="suspect-badge">🔍 의심</span>' : ""}
          ${teamScore}
        </div>
        <div class="log-actions">
          <button class="edit-btn" data-edit="${index}">수정</button>
          <button class="del-btn" data-round="${index}">삭제</button>
        </div>
      </div>
      <div class="log-body">${lines.join("<br>")}</div>
    </div>`;
}

function getMatches(name) {
  const index = state.players.indexOf(name);
  return state.history.map((round, i) => ({
    matchNum: i + 1,
    map: round.map,
    ...round.parsed[index],
  }));
}

const getRecentMatches = (name) => getMatches(name).slice(-30);
const matchText = (m) => `${m.matchNum}번째 판 - (${m.map}) - ${rankLabel(m)}`;

function showPlayerProfile(name) {
  const matches = getMatches(name);
  const finished = matches.filter((m) => !m.x && !m.re);
  const xCount = matches.filter((m) => m.x).length;
  const reCount = matches.length - finished.length - xCount;
  const firstCount = matches.filter((m) => m.rank === 1).length;
  const avgRank = finished.length
    ? (finished.reduce((sum, m) => sum + m.rank, 0) / finished.length).toFixed(1)
    : "-";

  const score = safeInt(state.totals[name]);
  const isMvp = score === getRanking()[0].score;

  const recent = getRecentMatches(name).reverse();
  const recentHTML = recent.length
    ? `<ul class="profile-match-list">${recent.map((m) => `<li>${escapeHTML(matchText(m))}</li>`).join("")}</ul>`
    : `<div class="profile-empty">기록 없음</div>`;

  const buildItem = (title, value, valueClass = "") => `
    <div class="profile-item">
      <div class="profile-t">${title}</div>
      <div class="profile-v ${valueClass}">${value}</div>
    </div>`;

  $("#profileContent").innerHTML = `
    <div class="profile-header">
      <h2 class="profile-name">${escapeHTML(name)} ${isMvp ? '<span class="mvp-badge">👑 MVP</span>' : ""}</h2>
    </div>
    <div class="profile-grid">
      ${buildItem("총 획득 점수", `${score}점`, "text-soft")}
      ${buildItem("평균 순위", `${avgRank}등`)}
      ${buildItem("1등 횟수", `${firstCount}회`)}
      ${buildItem("완주 / 리타 / 초사", `${finished.length} / <span class="text-red">${reCount}</span> / ${xCount}`)}
    </div>
    <div class="profile-recent">
      <div class="profile-recent-head">
        <div class="profile-t">최근 경기 폼 (최대 30판)</div>
        <button class="ghost btn-sm" data-copy-player="${escapeHTML(name)}">📋 전체 복사</button>
      </div>
      ${recentHTML}
    </div>`;
  show("#profileModal");
}

function copyPlayerProfile(name) {
  const recent = getRecentMatches(name);
  if (!recent.length) return alert("복사할 기록이 없습니다.");

  const mapStats = {};
  recent.forEach((m) => {
    const stats = (mapStats[m.map] ??= {});
    const key = m.x ? "x" : m.re ? "re" : m.rank;
    stats[key] = (stats[key] || 0) + 1;
  });

  const mapLines = Object.entries(mapStats).map(([map, { re, x, ...ranks }]) => {
    const parts = Object.entries(ranks).map(([rank, count]) => `${rank}등 : ${count}번`);
    if (re) parts.push(`리타 : ${re}번`);
    if (x) parts.push(`초사 : ${x}번`);
    return `[${map}] ${parts.join(", ")}`;
  });

  const text = [
    `[ ${name} 님의 최근 경기 폼 ]`,
    "",
    "■ 경기 기록",
    ...recent.map(matchText),
    "",
    "■ 맵별 등수 통계",
    ...mapLines,
  ].join("\n");

  copyText(text, "프로필 기록이 복사되었습니다!");
}

function settle() {
  if (!isRegistered()) return alert("선수 등록을 먼저 진행해주세요.");
  if (!state.history.length) return alert("기록이 최소 1판 이상 있어야 합니다.");

  $("#receiptArea").innerHTML = buildReceiptHTML();
  show("#resultModal");
  renderReport();
  const total = $("#receiptArea .r-total");
  if (total) countUp(total, 0, sumScores(state.players, state.totals), formatTotal);
  $(".result-scroll").scrollTop = 0;
}

function buildReceiptRow({ name, score }, index, { isMvp, highlight = false }) {
  return `
    <div class="r-row ${highlight ? "r-first" : ""}">
      <div class="r-rank">${index + 1}</div>
      <div class="r-name">${escapeHTML(name)}${isMvp ? '<span class="r-mvp">MVP</span>' : ""}</div>
      <div class="r-score">${score}</div>
    </div>`;
}

function buildSoloReceipt(ranking) {
  const rows = ranking.map((row, i) =>
    buildReceiptRow(row, i, { isMvp: i === 0, highlight: i === 0 })
  );
  return `<div class="receipt-list">${rows.join("")}</div>`;
}

function buildTeamReceipt(ranking) {
  const { red, blue } = getTeamTotals(state.totals);
  const topScore = ranking[0].score;

  const buildTeam = (title, colorClass, score, isWin) => `
    <div class="r-team ${isWin ? "win" : ""}">
      <div class="r-team-name ${colorClass}">${title}</div>
      <div class="r-team-val">${score}</div>
    </div>`;
  const buildColumn = (rows) => `
    <div class="r-col">
      ${rows.map((row, i) => buildReceiptRow(row, i, { isMvp: row.score === topScore })).join("")}
    </div>`;

  return `
    <div class="receipt-team-score">
      ${buildTeam("RED TEAM", "text-red", red, red > blue)}
      <div class="r-vs">VS</div>
      ${buildTeam("BLUE TEAM", "text-blue", blue, blue > red)}
    </div>
    <div class="receipt-grid-team">
      ${buildColumn(ranking.filter((row) => row.isRed))}
      ${buildColumn(ranking.filter((row) => !row.isRed))}
    </div>`;
}

function getPlayedDate() {
  const [year, month, day] = (state.history.at(-1).ts || nowText()).slice(0, 10).split("-").map(Number);
  const weekday = "일월화수목금토"[new Date(year, month - 1, day).getDay()];
  return `${year}년 ${month}월 ${day}일 (${weekday})`;
}

const formatTotal = (total) => `${total.toLocaleString("ko-KR")}점`;
const getTotalText = () => formatTotal(sumScores(state.players, state.totals));

function buildReceiptTotal() {
  return `
    <div class="receipt-total">
      <div class="r-total-label">팀 총점 · ${state.history.length}판</div>
      <div class="r-total">${getTotalText()}</div>
    </div>`;
}

function buildReceiptHTML() {
  const ranking = getRanking();
  return `
    <div class="receipt-inner">
      <div class="receipt-header">
        <div class="r-title">Match Result</div>
        <div class="r-date">${getPlayedDate()}</div>
        <div class="r-subtitle">${escapeHTML(getActiveTabName())}</div>
      </div>
      ${getMode().isTeam ? buildTeamReceipt(ranking) : buildReceiptTotal() + buildSoloReceipt(ranking)}
      <div class="receipt-footer">Generated by Hall of Glory · 제작 : 찬뽀</div>
    </div>`;
}

function copyReceiptText() {
  const { isTeam } = getMode();
  const ranking = getRanking();
  const topScore = ranking[0].score;

  let text = `[ Hall of Glory - ${getActiveTabName()} ]\n📅 ${getPlayedDate()}\n\n`;
  if (isTeam) {
    const { red, blue } = getTeamTotals(state.totals);
    text += `🔴 RED TEAM : ${red}점 ${red > blue ? "👑" : ""}\n`;
    text += `🔵 BLUE TEAM : ${blue}점 ${blue > red ? "👑" : ""}\n\n`;
    text += `[ 개인 점수 ]\n`;
  } else {
    text += `🏆 팀 총점 : ${getTotalText()} (${state.history.length}판)\n\n[ 개인 점수 ]\n`;
  }

  ranking.forEach(({ name, score, isRed }, i) => {
    const team = isTeam ? (isRed ? "🔴 " : "🔵 ") : "";
    const mvp = score === topScore ? " 👑 MVP" : "";
    text += `${i + 1}위. ${team}${name} (${score}점)${mvp}\n`;
  });

  copyText(text, "결과가 복사되었습니다!\n디스코드나 카카오톡에 바로 붙여넣기(Ctrl+V) 하세요.");
}

async function exportReceiptImage() {
  finishCounting();
  $("#receiptArea .receipt-total")?.classList.add("still");
  $(".result-scroll").scrollTop = 0;
  const canvas = await html2canvas($("#receiptArea"), { backgroundColor: isDarkTheme() ? "#212e59" : "#ffffff", scale: 2 });
  downloadFile(canvas.toDataURL("image/png"), `HallOfGlory_Result_${Date.now()}.png`);
}

function exportData() {
  const tabName = getActiveTabName();
  const savedAt = nowText();
  const pack = {
    app: "Hall of Glory",
    tabName,
    savedAt,
    state,
    settlePhoto: localStorage.getItem(PHOTO_KEY) || "",
  };

  const url = URL.createObjectURL(new Blob([JSON.stringify(pack)], { type: "application/json" }));
  const timestamp = savedAt.replaceAll(":", "").replaceAll(" ", "_");
  downloadFile(url, `hall_of_glory_${tabName}_${timestamp}.json`);
  URL.revokeObjectURL(url);
}

async function onImportFileChange(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    importPack(JSON.parse(await file.text()));
  } catch {
    alert("데이터 불러오기에 실패했습니다.");
  }
  e.target.value = "";
}

function importPack(pack) {
  const data = pack?.state;
  const isValid = data && Array.isArray(data.players) && Array.isArray(data.history)
    && typeof data.totals === "object";
  if (!isValid) return alert("잘못된 형식의 파일입니다.");

  const fileMode = MODES[data.mode || "occ"];
  if (fileMode !== getMode()) {
    return alert(
      `불러오기 실패!\n현재 탭은 [${getMode().label}] 모드인데, 불러오려는 파일은 [${fileMode.label}] 모드입니다.\n`
      + "알맞은 모드의 탭에서 불러와주세요."
    );
  }

  if (typeof pack.settlePhoto === "string") localStorage.setItem(PHOTO_KEY, pack.settlePhoto);
  else localStorage.removeItem(PHOTO_KEY);

  editing = null;
  state = normalizeState(data, state.mode);
  saveState();
  render();
  alert("데이터를 성공적으로 불러왔습니다.");
}

const ADMIN_PASSWORD = "010814";

function checkAdminAuth() {
  const input = prompt("임시 비밀번호를 입력해주세요.");
  if (input === ADMIN_PASSWORD) return true;
  if (input !== null) alert("비밀번호가 일치하지 않습니다.");
  return false;
}

function loadCustomSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOM_SETTINGS_KEY));
    SETTINGS.goalPoints = saved?.goalPoints || SETTINGS.goalPoints;
    SETTINGS.retaPoints = saved?.retaPoints || SETTINGS.retaPoints;
    SETTINGS.xPoints = saved?.xPoints ?? SETTINGS.xPoints;
  } catch {}
}

function openSettingsModal() {
  $("#setTbody").innerHTML = Object.keys(SETTINGS.goalPoints).map((rank) => `
    <tr>
      <td class="set-rank">${rank}등</td>
      <td><input type="number" id="setG_${rank}" value="${SETTINGS.goalPoints[rank]}" class="set-inp" /></td>
      <td><input type="number" id="setR_${rank}" value="${SETTINGS.retaPoints[rank]}" class="set-inp" /></td>
    </tr>`).join("");
  $("#setXPoints").value = SETTINGS.xPoints;
  show("#settingsModal");
}

function keepSettingsOfExistingTabs() {
  tabs.forEach((tab) => {
    const key = STATE_PREFIX + tab.id;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved || saved.settings) return;
      localStorage.setItem(key, JSON.stringify({ ...saved, settings: copyPointSettings() }));
    } catch {}
  });
}

function saveSettings() {
  keepSettingsOfExistingTabs();
  const custom = { goalPoints: {}, retaPoints: {}, xPoints: safeInt($("#setXPoints").value) };
  Object.keys(SETTINGS.goalPoints).forEach((rank) => {
    custom.goalPoints[rank] = safeInt($(`#setG_${rank}`).value);
    custom.retaPoints[rank] = safeInt($(`#setR_${rank}`).value);
  });

  localStorage.setItem(CUSTOM_SETTINGS_KEY, JSON.stringify(custom));
  Object.assign(SETTINGS, custom);

  alert("설정이 저장되었습니다.\n새로 만드는 점수판부터 적용되며, 기존 점수판은 그대로 유지됩니다.");
  hide("#settingsModal");
}

function closeTopModal() {
  const modal = $$(".modal:not(.hidden)").at(-1);
  if (!modal) return false;
  const isTyping = modal.id === "settingsModal"
    || (modal.id === "recordsModal" && !$("#recordForm").classList.contains("hidden"));
  if (!isTyping) hide(`#${modal.id}`);
  return true;
}

function bindModalClose() {
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.isComposing || !closeTopModal()) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  $$(".modal-overlay").forEach((overlay) => { overlay.onclick = closeTopModal; });
}

function bindEvents() {
  const clickHandlers = {
    "#btnOccMode": showZones,
    "#btnZoneBack": showLanding,
    "#btnCivilMode": () => createTab("civil"),
    "#themeToggle": toggleTheme,
    "#motionToggle": toggleMotion,
    "#landingPrev": () => goToLandingPage(landingPage - 1),
    "#landingNext": () => goToLandingPage(landingPage + 1),
    "#btnLandingSettings": (e) => { e.preventDefault(); if (checkAdminAuth()) openSettingsModal(); },
    "#btnLandingPinball": () => { if (checkAdminAuth()) openPinballModal(); },

    "#savePlayers": registerPlayers,
    "#editPlayers": editPlayers,
    "#addRound": submitRound,
    "#cancelEdit": finishEditing,
    "#clearInputs": clearScoreInputs,
    "#undoRound": undoRound,
    "#resetAll": resetAll,
    "#settle": settle,
    "#exportData": exportData,
    "#importData": () => $("#importFile").click(),

    "#openTermsBtn": (e) => { e.preventDefault(); show("#termsModal"); },
    "#btnShare": shareSite,
    "#btnLandingGuide": openGuide,
    "#btnScoreGuide": openGuide,
    "#btnUpdates": openUpdates,
    "#btnCheckUpdate": checkUpdate,
    "#btnReloadLatest": reloadLatest,
    "#closeUpdates": () => hide("#updateModal"),
    "#btnSuspect": openSuspectModal,
    "#btnFindSuspect": runSuspectSearch,
    "#closeSuspect": () => hide("#suspectModal"),
    "#closeGuide": () => hide("#guideModal"),
    "#closeTermsBtn": () => hide("#termsModal"),
    "#btnExportImage": exportReceiptImage,
    "#btnCopyText": copyReceiptText,
    "#closeResult": () => hide("#resultModal"),
    "#closeProfile": () => hide("#profileModal"),
    "#saveSettingsBtn": saveSettings,
    "#closeSettingsBtn": () => hide("#settingsModal"),

    "#runPinballBtn": runPinball,
    "#speedPinballAnim": cyclePinballSpeed,
    "#skipPinballAnim": finishPinball,
    "#applyPinballBtn": applyPinballResult,
    "#copyPinballBtn": copyPinballResult,
    "#closePinballBtn1": () => hide("#pinballModal"),
    "#closePinballBtn2": () => hide("#pinballModal"),
  };
  Object.entries(clickHandlers).forEach(([selector, handler]) => {
    $(selector).onclick = handler;
  });

  $("#importFile").onchange = onImportFileChange;
  $("#mapSelect").onchange = onMapChange;
  $("#randomMapSelect").onchange = updateAddButton;

  $("#board").onclick = (e) => {
    const link = e.target.closest("[data-player]");
    if (link) showPlayerProfile(link.dataset.player);
  };
  $("#gameLog").onclick = (e) => {
    const editButton = e.target.closest("[data-edit]");
    if (editButton) startEditRound(Number(editButton.dataset.edit));
    const deleteButton = e.target.closest("[data-round]");
    if (deleteButton) deleteRound(Number(deleteButton.dataset.round));
  };
  $("#suspectTarget").onchange = renderSuspectCurrent;
  $("#suspectScore").onkeydown = (e) => { if (e.key === "Enter") runSuspectSearch(); };
  $("#suspectResult").onclick = (e) => {
    const button = e.target.closest("[data-suspect], [data-repeated]");
    if (!button) return;
    hide("#suspectModal");
    if (button.dataset.repeated) deleteRound(Number(button.dataset.repeated));
    else startEditRound(Number(button.dataset.suspect));
  };
  $("#profileContent").onclick = (e) => {
    const button = e.target.closest("[data-copy-player]");
    if (button) copyPlayerProfile(button.dataset.copyPlayer);
  };
}

document.addEventListener("DOMContentLoaded", () => {
  loadCustomSettings();
  bindEvents();
  bindModalClose();
  bindRecords();
  bindRival();
  renderThemeToggle();
  renderMotionToggle();
  playIntro();
  bindMusic();
  renderUpdateBadge();
  $("#appVersion").textContent = APP_VERSION;
  $("#btnCivilMode").classList.toggle("hidden", !CIVIL_ENABLED);
  $("#btnLandingPinball").classList.toggle("hidden", !CIVIL_ENABLED);
  document.addEventListener("touchstart", () => {}, { passive: true });
  initTabs();
  window.addEventListener("storage", onOtherWindowSaved);
  loadRivals();
});
