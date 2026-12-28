const ADMIN_CODE = "010814";
const ADMIN_KEY = "hog_admin_v1";
const ADMIN_OPEN_TIME = 750;
const ADMIN_CREST = {
  color: "#f2b91d",
  dark: "#a96b05",
  frame: "shield",
  icon: '<path class="shackle" d="M35 48 L35 37 C35 18 65 18 65 37 L65 48 L58 48 L58 38 C58 27 42 27 42 38 L42 48 Z"/><path d="M30 46 L70 46 L70 75 L30 75 Z"/><circle cx="50" cy="58" r="4"/><path d="M50 61 L50 68" fill="none"/>',
};

const ADMIN_TAPS = 5;
const ADMIN_TAP_GAP = 1000;

let adminAction = null;
let isAdminShown = false;
let versionTaps = 0;
let lastVersionTap = 0;

const isAdmin = () => localStorage.getItem(ADMIN_KEY) === "on";
const canSeeAdmin = () => isAdmin() || isAdminShown;

function renderAdminState() {
  $("#btnAdmin").textContent = isAdmin() ? "🔓 관리자 화면" : "🔒 관리자 전용";
  $("#btnAdmin").classList.toggle("hidden", !canSeeAdmin());
  renderAddRecordButton();
  applySite();
}

function onVersionTap() {
  const now = Date.now();
  versionTaps = now - lastVersionTap < ADMIN_TAP_GAP ? versionTaps + 1 : 1;
  lastVersionTap = now;
  if (versionTaps < ADMIN_TAPS) return;
  versionTaps = 0;
  isAdminShown = true;
  renderAdminState();
}

function runAsAdmin(action) {
  if (isAdmin()) return action();
  adminAction = action;
  $("#adminModal .modal-box").classList.remove("opened", "wrong");
  $("#adminCrest").innerHTML = buildMedal(ADMIN_CREST);
  $("#adminCode").value = "";
  $("#adminCode").disabled = false;
  setAdminMessage("관리자 전용 코드를 입력해주세요.");
  renderAdminCode();
  show("#adminModal");
  $("#adminCode").focus();
}

function setAdminMessage(text) {
  $("#adminMessage").textContent = text;
}

function renderAdminCode() {
  const { length } = $("#adminCode").value;
  $("#adminDots").innerHTML = Array.from({ length: ADMIN_CODE.length }, (_, i) => `
    <i class="${i < length ? "filled" : ""} ${i === length ? "next" : ""}"></i>`).join("");
}

function onAdminCodeInput() {
  const input = $("#adminCode");
  input.value = input.value.replace(/\D/g, "").slice(0, ADMIN_CODE.length);
  $("#adminModal .modal-box").classList.remove("wrong");
  renderAdminCode();
  if (input.value.length === ADMIN_CODE.length) checkAdminCode();
}

function checkAdminCode() {
  const input = $("#adminCode");
  const box = $("#adminModal .modal-box");
  if (input.value !== ADMIN_CODE) {
    input.value = "";
    renderAdminCode();
    setAdminMessage("코드가 맞지 않아요. 다시 입력해주세요.");
    void box.offsetWidth;
    box.classList.add("wrong");
    return;
  }

  input.disabled = true;
  setAdminMessage("확인됐어요!");
  box.classList.add("opened");
  localStorage.setItem(ADMIN_KEY, "on");
  renderAdminState();
  setTimeout(() => {
    if ($("#adminModal").classList.contains("hidden")) return;
    hide("#adminModal");
    adminAction?.();
  }, isMotionOn() ? ADMIN_OPEN_TIME : 0);
}

function leaveAdmin() {
  if (!canLeavePanel()) return;
  hide("#adminPanel");
  localStorage.removeItem(ADMIN_KEY);
  isAdminShown = false;
  renderAdminState();
}

const SITE_FILE = "site.json";
const SITE_CHECK_TIME = 120000;
const NOTICE_LENGTH = 100;

const getScoreZones = () => ZONES.filter((zone) => zone.group);
const isZoneClosed = (zone) => site.closedZones.includes(zone.name);

function readSite(data) {
  const names = getScoreZones().map((zone) => zone.name);
  return {
    open: data.open !== false,
    records: data.records !== false,
    closedZones: names.filter((name) => data.closedZones?.includes(name)),
    notice: String(data.notice ?? "").trim().slice(0, NOTICE_LENGTH),
  };
}

let site = readSite({});
let siteDraft = null;

async function loadSiteText() {
  if (getGithubToken()) {
    try {
      return (await readGithubFile(SITE_FILE)).text;
    } catch {}
  }
  const response = await fetch(`${SITE_FILE}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(response.status);
  return response.text();
}

async function loadSite() {
  try {
    site = readSite(JSON.parse(await loadSiteText()));
  } catch {}
  applySite();
}

function applySite() {
  const isClosed = !site.open && !isAdmin();
  const wasClosed = document.body.classList.contains("site-closed");
  document.body.classList.toggle("site-closed", isClosed);
  $("#landingContent").classList.toggle("hidden", isClosed);
  $("#closedContent").classList.toggle("hidden", !isClosed);
  if (isClosed && !wasClosed) {
    leaveIntro();
    $$(".modal:not(#adminModal)").forEach((modal) => modal.classList.add("hidden"));
    showLanding();
  }

  $$(".site-notice").forEach((notice) => {
    notice.textContent = site.notice;
    notice.classList.toggle("hidden", !site.notice);
  });

  const canSeeRecords = site.records || isAdmin();
  $("#btnRecords").classList.toggle("hidden", !canSeeRecords);
  $("#btnRecords").textContent = `🏆 주간 기록실${site.records ? "" : " (꺼짐)"}`;
  if (!canSeeRecords) hide("#recordsModal");

  const openZones = getScoreZones().filter((zone) => !isZoneClosed(zone));
  $("#btnOccMode small").textContent = openZones.length
    ? `(${openZones.map(({ name }) => name.replace("의 존", "")).join("/")})`
    : "(지금은 닫혀 있어요)";
  if (document.body.classList.contains("in-zone") && !isEnteringZone) renderZones();
}

function onAdminButton(e) {
  e.preventDefault();
  runAsAdmin(openAdminPanel);
}

function buildSwitch(key, title) {
  return `
    <button class="rival-toggle admin-switch" data-site="${key}" role="switch">
      <span class="admin-switch-name"><b>${title}</b><small></small></span>
      <span class="switch" aria-hidden="true"><span class="switch-state"></span><span class="switch-knob"></span></span>
    </button>`;
}

async function openAdminPanel() {
  siteDraft = null;
  $("#adminSwitches").innerHTML = buildSwitch("open", "사이트") + buildSwitch("records", "주간 기록실");
  $("#adminZones").innerHTML = ZONES.map((zone) => `
    <button class="rival-toggle admin-switch admin-zone" data-zone="${zone.name}" role="switch" ${zone.group ? "" : "disabled"} style="--zone: ${zone.color}">
      ${buildMedal(zone)}
      <span class="admin-switch-name"><b>${zone.name}</b><small></small></span>
      <span class="switch" aria-hidden="true"><span class="switch-state"></span><span class="switch-knob"></span></span>
    </button>`).join("");
  $("#adminGithub").append($("#githubBox"));
  renderGithubState();
  resetSiteDraft();
  show("#adminPanel");
  $("#adminPanel .modal-body").scrollTop = 0;

  await loadSite();
  if (!isDraftChanged()) resetSiteDraft();
}

function resetSiteDraft() {
  siteDraft = { ...site, closedZones: [...site.closedZones] };
  siteDraft.from = JSON.stringify(readSite(site));
  $("#adminNotice").value = site.notice;
  setPanelMessage("");
  renderAdminPanel();
}

const isDraftChanged = () => JSON.stringify(readSite(siteDraft)) !== siteDraft.from;

function setPanelMessage(text, isError = false) {
  $("#adminPanelMessage").textContent = text;
  $("#adminPanelMessage").classList.toggle("error", isError);
}

function renderSwitch(button, isOn, text) {
  button.setAttribute("aria-checked", isOn);
  button.querySelector("small").textContent = text;
  button.querySelector(".switch-state").textContent = isOn ? "ON" : "OFF";
}

function renderAdminPanel() {
  const { open, records, closedZones } = siteDraft;
  renderSwitch($('[data-site="open"]'), open, open ? "누구나 들어올 수 있어요" : "닫혔다는 안내만 보여요");
  renderSwitch($('[data-site="records"]'), records, records ? "첫 화면에 버튼이 보여요" : "버튼이 사라져요");
  $$("#adminZones [data-zone]").forEach((button) => {
    if (button.disabled) return renderSwitch(button, false, "준비 중");
    const isOpen = !closedZones.includes(button.dataset.zone);
    renderSwitch(button, isOpen, isOpen ? "열림" : "닫힘");
  });
  $("#adminNoticeCount").textContent = `${$("#adminNotice").value.length}/${NOTICE_LENGTH}`;
  $("#btnApplySite").disabled = !isDraftChanged();
}

function changeSite(e) {
  const button = e.target.closest(".admin-switch");
  if (!button) return;
  const { site: key, zone } = button.dataset;
  if (key) siteDraft[key] = !siteDraft[key];
  else if (siteDraft.closedZones.includes(zone)) siteDraft.closedZones = siteDraft.closedZones.filter((name) => name !== zone);
  else siteDraft.closedZones.push(zone);
  setPanelMessage("");
  renderAdminPanel();
}

function changeNotice() {
  const input = $("#adminNotice");
  input.value = input.value.replace(/\n/g, " ");
  siteDraft.notice = input.value;
  setPanelMessage("");
  renderAdminPanel();
}

async function publishSite() {
  if (!getGithubToken()) {
    setPanelMessage("모두에게 적용하려면 아래에서 GitHub 열쇠를 먼저 연결해주세요.", true);
    $("#githubToken").focus();
    return;
  }
  if (site.open && !siteDraft.open && !confirm("사이트를 닫으면 다른 사람은 점수 계산과 기록실을 쓸 수 없어요. 닫을까요?")) return;

  const next = readSite(siteDraft);
  const button = $("#btnApplySite");
  button.disabled = true;
  button.textContent = "적용하고 있어요...";
  $("#adminPanel").inert = true;
  try {
    const { sha } = await readGithubFile(SITE_FILE);
    await writeGithubFile(SITE_FILE, `${JSON.stringify(next, null, 2)}\n`, sha, "사이트 상태 변경");
    site = next;
    applySite();
    resetSiteDraft();
    setPanelMessage("적용했어요! 다른 사람 화면에는 보통 1~2분 뒤에 바뀌어요.");
  } catch (error) {
    setPanelMessage(error.message, true);
  } finally {
    $("#adminPanel").inert = false;
    button.textContent = "모두에게 적용";
    renderAdminPanel();
  }
}

function canLeavePanel() {
  return !isDraftChanged() || confirm("아직 적용하지 않은 변경이 있어요. 그냥 닫을까요?");
}

function closeAdminPanel() {
  if (canLeavePanel()) hide("#adminPanel");
}

function bindAdmin() {
  $("#btnAdmin").onclick = onAdminButton;
  $("#versionText").onclick = onVersionTap;
  $("#closeAdmin").onclick = () => hide("#adminModal");
  $("#adminCode").oninput = onAdminCodeInput;
  $("#adminSwitches").onclick = changeSite;
  $("#adminZones").onclick = changeSite;
  $("#adminNotice").oninput = changeNotice;
  $("#adminGithub").addEventListener("click", () => setPanelMessage(""));
  $("#btnApplySite").onclick = publishSite;
  $("#btnLeaveAdmin").onclick = leaveAdmin;
  $("#closeAdminPanel").onclick = closeAdminPanel;
  renderAdminState();
  setInterval(() => { if (!document.hidden) loadSite(); }, SITE_CHECK_TIME);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadSite(); });
}
