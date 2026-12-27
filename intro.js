const INTRO_TIME = 1150;
const INTRO_LEAVE_TIME = 850;
const INTRO_WAIT_TIME = 1000;
const MUSIC_VOLUME = 0.45;
const MUSIC_FADE_TIME = 2000;

const music = new Audio();
music.loop = true;
music.preload = "none";
music.src = "bgm.mp3";

const musicChannel = "BroadcastChannel" in window ? new BroadcastChannel("hog_music") : null;
const isMusicOn = () => localStorage.getItem(MUSIC_KEY) !== "off";

function renderMusicToggle() {
  $("#musicToggle").setAttribute("aria-checked", isMusicOn());
  $("#musicToggle .switch-state").textContent = isMusicOn() ? "ON" : "OFF";
}

function fadeInMusic() {
  const startedAt = performance.now();
  const step = (now) => {
    const progress = Math.min(1, Math.max(0, now - startedAt) / MUSIC_FADE_TIME);
    music.volume = MUSIC_VOLUME * progress;
    if (progress < 1 && !music.paused) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function playMusic() {
  if (!isMusicOn() || document.hidden || !music.paused) return;
  music.volume = 0;
  try {
    await music.play();
  } catch {
    return;
  }
  if (!isMusicOn() || document.hidden) return music.pause();
  musicChannel?.postMessage("playing");
  fadeInMusic();
}

function toggleMusic() {
  localStorage.setItem(MUSIC_KEY, isMusicOn() ? "off" : "on");
  renderMusicToggle();
  if (isMusicOn()) playMusic();
  else music.pause();
}

function startMusicOnTouch(e) {
  if (!e.target.closest?.("#musicToggle")) playMusic();
}

function bindMusic() {
  renderMusicToggle();
  $("#musicToggle").onclick = toggleMusic;
  document.addEventListener("click", startMusicOnTouch, true);
  document.addEventListener("keydown", startMusicOnTouch, true);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) music.pause();
    else playMusic();
  });
  if (musicChannel) musicChannel.onmessage = () => music.pause();
  music.onplaying = () => {
    document.removeEventListener("click", startMusicOnTouch, true);
    document.removeEventListener("keydown", startMusicOnTouch, true);
  };
  playMusic();
}

function loadPicture(src) {
  const picture = new Image();
  picture.src = src;
  return picture.decode().catch(() => {});
}

function leaveIntro() {
  const root = document.documentElement;
  if (!["wait", "on"].includes(root.dataset.intro)) return;
  root.dataset.intro = "leaving";
  document.removeEventListener("click", leaveIntro);
  document.removeEventListener("keydown", leaveIntro);
  setTimeout(() => { root.dataset.intro = "off"; }, INTRO_LEAVE_TIME);
}

async function playIntro() {
  const root = document.documentElement;
  if (root.dataset.intro !== "wait") return;
  sessionStorage.setItem(INTRO_KEY, "seen");
  document.addEventListener("click", leaveIntro);
  document.addEventListener("keydown", leaveIntro);

  const timeout = new Promise((resolve) => setTimeout(resolve, INTRO_WAIT_TIME));
  const pictures = ["field.webp", "bloom.webp", "lala.webp", "my-bg-wide.jpg?v=2"].map(loadPicture);
  await Promise.race([Promise.all(pictures), timeout]);

  if (root.dataset.intro !== "wait") return;
  root.dataset.intro = "on";
  setTimeout(leaveIntro, INTRO_TIME);
}
