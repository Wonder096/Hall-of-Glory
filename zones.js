const CREST_FRAMES = {
  shield: "M50 5 L87 16 C89 52 80 78 50 96 C20 78 11 52 13 16 Z",
  arch: "M50 4 C62 14 78 17 91 18 C94 44 90 74 50 96 C10 74 6 44 9 18 C22 17 38 14 50 4 Z",
  hexagon: "M50 4 L88 25 L88 73 L50 96 L12 73 L12 25 Z",
  star: "M50 3 L65 17 L90 20 L85 48 L90 74 L65 80 L50 97 L35 80 L10 74 L15 48 L10 20 L35 17 Z",
};

const ZONE_ROWS = [
  [
    { name: "용기의 존", color: "#e2473c", dark: "#8f1f2b", frame: "shield", group: "brave", icon: '<path d="M50 20 L56 28 L55 57 L45 57 L44 28 Z"/><path d="M33 56 L67 56 L67 62 L33 62 Z M46 62 L54 62 L54 74 L46 74 Z"/><circle cx="50" cy="77" r="4.5"/>' },
    { name: "신념의 존", color: "#f08a2c", dark: "#a14a12", frame: "hexagon", group: "faith", icon: '<path d="M46.5 36 L53.5 36 L53.5 67 C61 66 66 61 67 55 L61 56 L70 45 L77 57 L73 56 C71 68 62 76 50 78 C38 76 29 68 27 56 L23 57 L30 45 L39 56 L33 55 C34 61 39 66 46.5 67 Z"/><path d="M37 41 L63 41 L63 47 L37 47 Z"/><circle cx="50" cy="29" r="7"/>' },
    { name: "영광의 존", color: "#f2b91d", dark: "#a96b05", frame: "star", noRecord: true, icon: '<path d="M29 66 L24 35 L39 48 L50 26 L61 48 L76 35 L71 66 Z"/><path d="M29 69 L71 69 L71 75 L29 75 Z"/><circle cx="24" cy="33" r="4"/><circle cx="50" cy="24" r="4.5"/><circle cx="76" cy="33" r="4"/>' },
  ],
  [
    { name: "평화의 존", color: "#6dbb45", dark: "#2f6f2b", frame: "arch", group: "peace", icon: '<path d="M50 24 C64 24 67 36 67 47 C67 57 70 62 75 66 L25 66 C30 62 33 57 33 47 C33 36 36 24 50 24 Z"/><circle cx="50" cy="72" r="6"/><circle cx="50" cy="22" r="4"/>' },
    { name: "신성의 존", color: "#4fbfe0", dark: "#1b6f98", frame: "hexagon", noRecord: true, icon: '<path d="M50 18 L55 34 L70 26 L63 41 L79 46 L64 52 L73 66 L57 60 L54 77 L47 62 L34 73 L38 57 L21 58 L35 48 L23 36 L39 38 L38 22 L48 34 Z"/><circle cx="50" cy="48" r="8"/>' },
    { name: "지혜의 존", color: "#3f73e0", dark: "#1c3790", frame: "shield", group: "hardcore", icon: '<path d="M50 42 C42 35 32 34 23 36 L23 68 C32 66 42 67 50 74 C58 67 68 66 77 68 L77 36 C68 34 58 35 50 42 Z"/><path d="M50 43 L50 73 M30 45 L42 48 M30 54 L42 57 M70 45 L58 48 M70 54 L58 57" fill="none"/><path d="M50 17 L53 24 L60 25 L55 30 L56 37 L50 33 L44 37 L45 30 L40 25 L47 24 Z"/>' },
    { name: "예언의 존", color: "#a953d6", dark: "#5a2189", frame: "star", group: "prophecy", icon: '<path d="M62 67 C44 74 28 62 29 46 C30 33 40 25 53 25 C43 35 46 57 62 67 Z"/><path d="M64 33 L67 41 L75 44 L67 47 L64 55 L61 47 L53 44 L61 41 Z"/>' },
  ],
  [
    { name: "초심의 존", color: "#2f9e63", dark: "#125739", frame: "arch", group: "beginner", icon: '<path d="M23 60 L27 36 L41 36 C43 45 52 49 65 51 C74 52 78 56 78 63 L23 63 Z"/><path d="M22 66 L79 66 L77 72 L24 72 Z"/><path d="M46 44 L41 50 M54 47 L49 54 M30 29 L44 29 M34 23 L48 23" fill="none"/>' },
    { name: "긍지의 존", color: "#7a5fe0", dark: "#3a2791", frame: "hexagon", noRecord: true, icon: '<path d="M35 25 L65 25 L65 41 C65 53 58 58 50 58 C42 58 35 53 35 41 Z"/><path d="M35 31 L25 31 C25 43 29 49 38 50 M65 31 L75 31 C75 43 71 49 62 50" fill="none"/><path d="M46 58 L54 58 L55 67 L64 67 L64 74 L36 74 L36 67 L45 67 Z"/>' },
    { name: "역전의 존", color: "#7e879b", dark: "#363c4d", frame: "star", group: "reversal", icon: '<path d="M33 23 L67 23 L67 29 L33 29 Z M33 69 L67 69 L67 75 L33 75 Z"/><path d="M37 29 L63 29 C63 41 54 45 54 49 C54 53 63 57 63 69 L37 69 C37 57 46 53 46 49 C46 45 37 41 37 29 Z"/><path d="M42 38 L58 38 M42 64 L58 64" fill="none"/>' },
  ],
];

const ZONE_ENTER_TIME = 1000;
const ZONES = ZONE_ROWS.flat();
let isEnteringZone = false;

const getZone = (group) => ZONES.find((zone) => zone.group === group);

let crestCount = 0;

function buildFlower(x, y) {
  const petals = Array.from({ length: 5 }, (_, i) => {
    const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return `<circle cx="${(x + Math.cos(angle) * 5).toFixed(1)}" cy="${(y + Math.sin(angle) * 5).toFixed(1)}" r="4.2" />`;
  }).join("");
  return `
    <g fill="#ffd94a" stroke="#4b2e2b" stroke-width="1.6">${petals}</g>
    <circle cx="${x}" cy="${y}" r="3.2" fill="#f08a00" />`;
}

function buildMedal({ color, dark, frame, icon }) {
  const id = `crest${crestCount++}`;
  const path = CREST_FRAMES[frame];
  const inner = `<path d="${path}" transform="translate(50 50) scale(0.8) translate(-50 -50)" />`;
  return `
    <svg class="medal" viewBox="0 0 100 104" aria-hidden="true">
      <defs>
        <linearGradient id="${id}gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fff3b0" />
          <stop offset="0.35" stop-color="#ffc93c" />
          <stop offset="0.6" stop-color="#c97a12" />
          <stop offset="0.8" stop-color="#ffd86b" />
          <stop offset="1" stop-color="#a85f0c" />
        </linearGradient>
        <radialGradient id="${id}enamel" cx="0.5" cy="0.38" r="0.7">
          <stop offset="0" stop-color="${color}" />
          <stop offset="1" stop-color="${dark}" />
        </radialGradient>
        <linearGradient id="${id}icon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="1" stop-color="#ffe39a" />
        </linearGradient>
        <clipPath id="${id}clip">${inner}</clipPath>
      </defs>
      <path d="${path}" fill="url(#${id}gold)" stroke="#4b2e2b" stroke-width="4" stroke-linejoin="round" />
      <g fill="url(#${id}enamel)" stroke="#4b2e2b" stroke-width="2.5" stroke-linejoin="round">${inner}</g>
      <g clip-path="url(#${id}clip)">
        <path d="M50 0 L100 0 L100 100 L50 100 Z" fill="#000" opacity="0.13" />
        <path d="M0 0 L62 0 L22 100 L0 100 Z" fill="#fff" opacity="0.16" />
        <ellipse cx="50" cy="12" rx="40" ry="17" fill="#fff" opacity="0.22" />
      </g>
      <g fill="url(#${id}icon)" stroke="#4b2e2b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${icon}</g>
      <path d="M50 0 L58 9 L50 18 L42 9 Z" fill="${color}" stroke="#4b2e2b" stroke-width="2.2" stroke-linejoin="round" />
      <path d="M50 2.5 L55.5 9 L50 9 L44.5 9 Z" fill="#fff" opacity="0.6" />
      ${buildFlower(17, 86)}${buildFlower(83, 86)}
    </svg>`;
}

function renderZones() {
  $("#zoneMap").replaceChildren(...ZONE_ROWS.map((zones) => {
    const row = createElement("div", "zone-row");
    row.append(...zones.map(createZoneButton));
    return row;
  }));
}

function createZoneButton(zone) {
  const isClosed = isZoneClosed(zone);
  const isOpen = Boolean(zone.group) && (!isClosed || isAdmin());
  const label = isClosed ? "닫힘" : "준비 중";
  const button = createElement("button", `zone ${isOpen ? "open" : "locked"}`);
  button.style.setProperty("--zone", zone.color);
  button.setAttribute("aria-label", isOpen ? zone.name : `${zone.name}, ${label}`);
  if (!isOpen) button.setAttribute("aria-disabled", "true");
  button.innerHTML = `
    <span class="zone-medal">${buildMedal(zone)}${isOpen ? "" : '<span class="zone-lock">🔒</span>'}</span>
    <span class="zone-name">${zone.name}</span>
    ${isOpen && !isClosed ? "" : `<span class="zone-soon">${label}</span>`}`;
  button.onclick = () => (isOpen ? enterZone(zone, button) : refuseZone(zone, button));
  return button;
}

function showZones() {
  isEnteringZone = false;
  renderZones();
  $("#zoneView").classList.remove("entering");
  $("#zoneStatus").textContent = "점령할 존을 골라주세요.";
  hide("#landingView");
  hide("#mainAppView");
  show("#zoneView");
  document.body.classList.remove("in-app");
  document.body.classList.add("in-zone");
  scrollTo(0, 0);
}

function refuseZone(zone, button) {
  if (isEnteringZone) return;
  $("#zoneStatus").textContent = isZoneClosed(zone) ? `${zone.name}은 지금 닫혀 있어요.` : `${zone.name}은 아직 준비 중이에요.`;
  button.classList.remove("shake");
  void button.offsetWidth;
  button.classList.add("shake");
}

function enterZone(zone, button) {
  if (isEnteringZone) return;
  isEnteringZone = true;
  $("#zoneStatus").textContent = `${zone.name} 입장!`;

  const start = () => {
    createTab("occ", undefined, zone.group);
    isEnteringZone = false;
  };
  if (!isMotionOn()) return start();

  const box = button.querySelector(".zone-medal").getBoundingClientRect();
  const wave = createElement("div", "zone-wave");
  wave.style.setProperty("--zone", zone.color);
  wave.style.left = `${box.left + box.width / 2}px`;
  wave.style.top = `${box.top + box.height / 2}px`;

  const burst = createElement("span", "zone-burst");
  burst.innerHTML = Array.from({ length: 12 }, (_, i) => `<i style="--angle: ${i * 30}deg"></i>`).join("");
  button.querySelector(".zone-medal").append(burst);
  button.classList.add("chosen");
  $("#zoneView").classList.add("entering");
  document.body.append(wave);

  setTimeout(() => {
    start();
    wave.classList.add("leaving");
    setTimeout(() => wave.remove(), 450);
  }, ZONE_ENTER_TIME);
}
