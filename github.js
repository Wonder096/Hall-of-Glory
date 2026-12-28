const GITHUB_API = `https://api.github.com/repos/${GITHUB_REPO}`;
const GITHUB_TOKEN_KEY = "hog_github_token_v1";

function getGithubToken() {
  try {
    return localStorage.getItem(GITHUB_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

async function requestGithub(path, { token = getGithubToken(), method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(`${GITHUB_API}${path}`, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error("GitHub에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러주세요."), { status: 0 });
  }
  if (response.ok) return response.json();

  const messages = {
    401: "열쇠가 맞지 않거나 사용 기한이 끝났어요. 새 열쇠를 만들어 다시 연결해주세요.",
    403: "이 열쇠에는 파일을 고칠 권한이 없어요. Contents 권한을 Read and write로 바꿔주세요.",
    404: `저장소를 찾지 못했어요. 열쇠를 만들 때 ${CURRENT_REPO} 저장소를 골랐는지 확인해주세요.`,
    409: "동시에 다른 수정이 있었어요. 다시 눌러주세요.",
  };
  throw Object.assign(
    new Error(messages[response.status] || `GitHub에 저장하지 못했어요. 잠시 뒤 다시 눌러주세요. (${response.status})`),
    { status: response.status }
  );
}

function encodeBase64(text) {
  return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));
}

function decodeBase64(base64) {
  return new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, "")), (char) => char.charCodeAt(0)));
}

async function readGithubFile(name) {
  try {
    const file = await requestGithub(`/contents/${name}?ref=${GITHUB_BRANCH}&t=${Date.now()}`);
    return { text: decodeBase64(file.content), sha: file.sha };
  } catch (error) {
    if (error.status === 404) return { text: "", sha: undefined };
    throw error;
  }
}

function writeGithubFile(name, text, sha, message) {
  return requestGithub(`/contents/${name}`, {
    method: "PUT",
    body: { message, content: encodeBase64(text), branch: GITHUB_BRANCH, ...(sha && { sha }) },
  });
}

async function writeGithubRecords(zone, week) {
  const { text, sha } = await readGithubFile(RECORDS_FILE);
  const broken = findBrokenLines(text);
  if (broken.length) {
    throw new Error(`records.txt에 읽을 수 없는 줄이 있어서 멈췄어요. GitHub에서 먼저 고쳐주세요: ${broken[0]}`);
  }

  const book = parseRecordBook(text);
  book[zone] = mergeWeek(book[zone] ?? [], week);
  await writeGithubFile(RECORDS_FILE, serializeRecordBook(book), sha, `주간 기록: ${zone} ${week.date}`);
  return book;
}

function renderGithubState(message = "") {
  const isConnected = Boolean(getGithubToken());
  $("#btnPublishRecord").classList.toggle("hidden", !isConnected);
  $("#btnDownloadRecord").classList.toggle("btn-main", !isConnected);
  $("#btnDownloadRecord").classList.toggle("ghost", isConnected);
  $("#githubConnect").classList.toggle("hidden", isConnected);
  $("#githubConnected").classList.toggle("hidden", !isConnected);
  $("#githubMessage").textContent = message;
}

async function connectGithub() {
  const token = $("#githubToken").value.trim();
  if (!token) return renderGithubState("열쇠를 붙여넣어 주세요.");

  $("#btnConnectGithub").disabled = true;
  $("#githubMessage").textContent = "확인하고 있어요...";
  try {
    await requestGithub("", { token });
    localStorage.setItem(GITHUB_TOKEN_KEY, token);
    $("#githubToken").value = "";
    renderGithubState("연결됐어요! 이제 파일을 올리지 않아도 바로 적용돼요.");
  } catch (error) {
    renderGithubState(error.message);
  } finally {
    $("#btnConnectGithub").disabled = false;
  }
}

function disconnectGithub() {
  if (!confirm("이 기기에 저장된 열쇠를 지울까요? 열쇠 자체는 GitHub에서 따로 삭제해야 해요.")) return;
  localStorage.removeItem(GITHUB_TOKEN_KEY);
  renderGithubState("이 기기에서 열쇠를 지웠어요.");
}

async function publishRecord() {
  const { date, guilds } = readRecordForm();
  $("#btnPublishRecord").disabled = true;
  $("#btnPublishRecord").textContent = "등록하고 있어요...";
  hide("#recordDone");
  $("#githubMessage").textContent = "";

  try {
    recordBook = await writeGithubRecords(recordZone, { date, guilds });
    rememberGuilds(guilds);
    showSavedWeek(date);
    showRecordDone("등록했어요! 다른 사람 화면에는 보통 1~2분 뒤에 나와요.");
  } catch (error) {
    $("#githubMessage").textContent = error.message;
  } finally {
    $("#btnPublishRecord").textContent = "사이트에 등록";
    $("#btnPublishRecord").disabled = false;
  }
}

function bindGithub() {
  $("#btnConnectGithub").onclick = connectGithub;
  $("#btnDisconnectGithub").onclick = disconnectGithub;
  $("#btnPublishRecord").onclick = publishRecord;
}
