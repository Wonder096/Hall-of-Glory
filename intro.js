const INTRO_TIME = 2100;
const INTRO_WAIT_TIME = 1000;
const READY_WAIT_TIME = 2500;
const MUSIC_VOLUME = 0.05;
const MUSIC_FADE_IN_TIME = 2000;
const MUSIC_FADE_OUT_TIME = 500;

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

const isAtHome = () => !document.body.classList.contains("in-app") && !document.body.classList.contains("in-zone");
const canPlayMusic = () => isMusicOn() && isAtHome() && !document.hidden;

let musicGain = null;
let musicFade = 0;

function setMusicVolume(volume) {
  if (musicGain) musicGain.gain.value = volume;
  else music.volume = volume;
}

function getMusicVolume() {
  return musicGain ? musicGain.gain.value : music.volume;
}

function connectMusicGain() {
  if (musicGain) return musicGain.context.resume();
  music.volume = 0.5;
  if (music.volume === 0.5) return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  const context = new Context();
  musicGain = context.createGain();
  musicGain.gain.value = 0;
  context.createMediaElementSource(music).connect(musicGain).connect(context.destination);
  return context.resume();
}

function fadeMusic(target, time, onEnd) {
  const fade = ++musicFade;
  const from = getMusicVolume();
  const startedAt = performance.now();
  const step = (now) => {
    if (fade !== musicFade) return;
    const progress = Math.min(1, Math.max(0, now - startedAt) / time);
    setMusicVolume(from + (target - from) * progress);
    if (progress < 1) requestAnimationFrame(step);
    else onEnd?.();
  };
  requestAnimationFrame(step);
}

function pauseMusic() {
  musicFade++;
  music.pause();
}

async function playMusic() {
  if (!canPlayMusic()) return;
  if (music.paused) {
    connectMusicGain();
    setMusicVolume(0);
    try {
      await music.play();
    } catch {
      return;
    }
    if (!canPlayMusic()) return pauseMusic();
    musicChannel?.postMessage("playing");
  }
  fadeMusic(MUSIC_VOLUME, MUSIC_FADE_IN_TIME);
}

function onPlaceChanged() {
  if (isAtHome()) playMusic();
  else if (!music.paused) fadeMusic(0, MUSIC_FADE_OUT_TIME, pauseMusic);
}

function toggleMusic() {
  localStorage.setItem(MUSIC_KEY, isMusicOn() ? "off" : "on");
  renderMusicToggle();
  if (isMusicOn()) playMusic();
  else pauseMusic();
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
    if (document.hidden) pauseMusic();
    else playMusic();
  });
  if (musicChannel) musicChannel.onmessage = pauseMusic;
  let wasAtHome = isAtHome();
  new MutationObserver(() => {
    if (wasAtHome === isAtHome()) return;
    wasAtHome = isAtHome();
    onPlaceChanged();
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  music.onplaying = () => {
    document.removeEventListener("click", startMusicOnTouch, true);
    document.removeEventListener("keydown", startMusicOnTouch, true);
  };
  playMusic();
}

let introPictures = null;

function loadPicture(src) {
  const picture = new Image();
  picture.src = src;
  return picture.decode().catch(() => {});
}

function leaveIntro() {
  delete document.documentElement.dataset.intro;
  document.removeEventListener("click", leaveIntro);
  document.removeEventListener("keydown", leaveIntro);
}

async function startIntro(e) {
  if (e.type === "keydown" && !["Enter", " "].includes(e.key)) return;
  document.removeEventListener("click", startIntro);
  document.removeEventListener("keydown", startIntro);
  if (document.documentElement.dataset.intro !== "wait") return;
  e.preventDefault();

  const timeout = new Promise((resolve) => setTimeout(resolve, INTRO_WAIT_TIME));
  await Promise.race([introPictures, timeout]);

  document.documentElement.dataset.intro = "on";
  document.addEventListener("click", leaveIntro);
  document.addEventListener("keydown", leaveIntro);
  setTimeout(leaveIntro, INTRO_TIME);
}

function loadFonts(text) {
  return Promise.all([
    document.fonts.load('20px "Jua"', text),
    document.fonts.load('16px "Pretendard Variable"', text),
  ]).catch(() => {});
}

async function showWhenReady(pictures) {
  const text = $("#landingView").textContent + $(".site-footer").textContent + $(".intro-start").textContent;
  const siteLoaded = loadSite();
  const timeout = new Promise((resolve) => setTimeout(resolve, READY_WAIT_TIME));
  await Promise.race([Promise.all([loadFonts(text), pictures, isAdmin() ? null : siteLoaded]), timeout]);
  document.documentElement.dataset.ready = "on";
  loadFonts(document.body.textContent);
}

function playIntro() {
  const hasIntro = document.documentElement.dataset.intro === "wait";
  const style = getComputedStyle(document.documentElement);
  const load = (name) => loadPicture(style.getPropertyValue(name).match(/url\(["']?(.+?)["']?\)/)[1]);
  const background = load("--bg-picture");
  if (!hasIntro) return showWhenReady(background);

  const firstPictures = Promise.all(["--bloom-picture", "--bloom-near-picture", "--field-picture"].map(load));
  introPictures = Promise.all([firstPictures, load("--lala-picture"), background]);
  showWhenReady(firstPictures);
  document.addEventListener("click", startIntro);
  document.addEventListener("keydown", startIntro);
}

window.addEventListener("load", () => {
  setTimeout(() => ["night-bg.webp", "day-bg.webp"].forEach(loadPicture), 4000);
});
