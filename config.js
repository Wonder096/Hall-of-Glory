const APP_VERSION = "v0.7";

const UPDATES = [
  {
    version: "v0.7",
    date: "2026.12.28",
    items: [
      "평화, 예언, 역전의 존도 점수를 계산할 수 있어요. 이제 7개 존이 열려 있어요.",
      "주간 기록실이 새로워졌어요. 존을 고르면 1~5등 길드와 점수, 망토 컷이 나와요.",
      "주간 기록실에서 저번주, 한달, 전체 기록을 골라 볼 수 있어요.",
      "망토 도전을 점수 계산이 열린 모든 존에서 쓸 수 있어요.",
      "첫 화면에 공지가 나올 수 있어요.",
      "이용약관을 읽기 쉽게 새로 썼어요.",
    ],
  },
  {
    version: "v0.6",
    date: "2026.12.27",
    items: [
      "점수판을 만들 때 점령할 존을 고를 수 있어요. 지금은 용기, 신념, 지혜, 초심이 열려 있어요.",
      "지혜의 존에서 망토 도전을 켜면 판마다 지난 1~5등과 점수 차이를 볼 수 있어요.",
      "망토 도전을 켜고 정산하면 점수 차이 그래프와 맵 분석이 나와요.",
      "지혜의 존 주간 기록실에서 매주 1~5등 점수와 5등 컷을 볼 수 있어요.",
      "1완주, 1완, 1리타, 1초사처럼 적어도 점수가 들어가요.",
      "사용방법이 더 자세해지고, 링크 공유 버튼이 생겼어요.",
      "정산에 팀 총점과 날짜가 크게 나와요.",
      "점수가 올라가는 애니메이션이 생겼고, 사이트 오른쪽 아래에서 애니메이션을 켜고 끌 수 있어요.",
      "사이트에 처음 들어오면 라라가 맞아주는 시작 화면과 음악이 나와요. 음악도 오른쪽 아래에서 끌 수 있어요.",
      "다크 모드를 켜면 배경이 달과 별이 뜬 밤 꽃밭으로 바뀌어요.",
      "같은 점수판을 창 여러 개로 열어도 점수가 서로 맞춰져요.",
    ],
  },
  {
    version: "v0.5",
    date: "2026.12.26",
    items: [
      "순위를 적으면 점수와 이번 판 합계가 바로 나와서 게임 화면과 비교할 수 있어요.",
      "점수가 안 맞을 때 잘못 적은 것 같은 판을 찾아주는 의심 판 찾기가 생겼어요.",
      "최근 기록에서 지난 판을 수정할 수 있어요.",
      "1를, 1f, ㄹ1처럼 잘못 적어도 리타로 알아들어요. 초사도 똑같아요.",
      "결과 화면의 포인트(예: 99)를 그대로 적어도 돼요.",
      "사용방법과 업데이트 버튼이 생겼어요.",
    ],
  },
  {
    version: "v0.4",
    date: "2026.12.26",
    items: [
      "디자인을 새로 바꾸고 다크 모드를 넣었어요.",
      "초심과 지혜 점령전의 맵을 나눴어요.",
      "첫 화면에서 기존 점수판을 이어서 할 수 있어요.",
    ],
  },
];

const GITHUB_OWNER = "wonder096";
const MAIN_REPO = "Hall-of-Glory";
const TEST_REPO = "Sphinx";
const CURRENT_REPO = location.pathname.split("/")[1] === TEST_REPO ? TEST_REPO : MAIN_REPO;
const GITHUB_REPO = `${GITHUB_OWNER}/${CURRENT_REPO}`;
const GITHUB_BRANCH = "main";

const THEME_KEY = "hog_theme_v1";
const MOTION_KEY = "hog_motion_v1";
const MUSIC_KEY = "hog_music_v1";
const SEEN_VERSION_KEY = "hog_seen_version";
const PHOTO_KEY = "talse_runner_settle_photo_v1";
const TABS_KEY = "tr_tabs_v2";
const ACTIVE_TAB_KEY = "tr_active_tab_v2";
const STATE_PREFIX = "tr_state_v2_";
const CUSTOM_SETTINGS_KEY = "tr_custom_settings_v1";

const SETTINGS = {
  totalGames: 30,
  goalPoints: { 1: 288, 2: 270, 3: 252, 4: 234, 5: 216, 6: 198, 7: 180, 8: 162 },
  retaPoints: { 1: 144, 2: 135, 3: 126, 4: 117, 5: 108, 6: 99, 7: 90, 8: 81 },
  xPoints: 0,
};

const TEAM_SIZE = 4;

const CIVIL_ENABLED = false;

const LANDING_TABS_PER_PAGE = 4;

const MODES = {
  occ: {
    rosterSize: 4,
    isTeam: false,
    tabTitle: "점령 점수판",
    label: "점령(4인)",
    mapGroupSuffix: " 점령전",
    hasRandomMap: false,
    registerHint: "인원 4명 고정 · 닉네임 중복 불가",
    slots: ["첫번째", "두번째", "세번째", "네번째"],
  },
  civil: {
    rosterSize: 8,
    isTeam: true,
    tabTitle: "내전 점수판",
    label: "내전(8인)",
    mapGroupSuffix: "",
    hasRandomMap: true,
    registerHint: "레드팀 4명, 블루팀 4명 · 닉네임 중복 불가",
    slots: ["레드 1", "레드 2", "레드 3", "레드 4", "블루 1", "블루 2", "블루 3", "블루 4"],
  },
};

const RANDOM_MAP = "랜덤";

const BEGINNER_MAPS = [
  "피터팬-시계탑의 거리",
  "미지의 섬으로",
  "진격의 삐에로",
  "흥부와 놀부1",
  "흥부와 놀부2",
  "피노키오의 모험",
  "인어공주",
  "복숭아 동자",
  "알라딘(E)",
  "설녀를 찾아서",
  "피리부는 사나이",
  "해와 달",
  "슈퍼점프 EASY",
];

const HARDCORE_MAPS = [
  "(HC) 트레이닝 허들",
  "(HC) 닥터헬 연구소",
  "(HC) 트레이닝 MIX",
  "(HC) 트레이닝 스피드",
  "(HC) 박스 위를 샤샤샤",
  "(HC) 초초초스피드",
  "(HC) 바람의 나라",
  "(HC) 앙리성 지하감옥",
  "(HC) 이세계 아누비스",
  "(HC) 이세계 아누비스EX",
  "(HC) 디멘션 : RSP",
  "내 다리 내놔!",
];

const BRAVE_MAPS = [
  "흥부와 놀부1",
  "흥부와 놀부2",
  "해와 달",
  "해와 달2",
  "개구리 왕자",
  "설녀의 나라로",
  "복숭아 동자",
  "알라딘(E)",
  "알라딘(N)",
  "피터팬",
  "피리부는 사나이",
  "피노키오의 모험",
  "오즈의 마법사",
  "인어공주",
  "신데렐라의 유리구두",
  "알리바바",
  "성냥팔이 소녀",
  "토끼와 거북이C",
];

const FAITH_MAPS = [
  "블럭(E)",
  "블럭(H)",
  "블럭헬",
  "업다운 블럭(N)",
  "블럭 믹스",
  "블럭 믹스2",
  "변신캠페인 슈퍼점프3",
  "변신캠페인 슈퍼점프2",
  "드림 스타디움",
  "기쁨의 왕국 탐험대",
  "바우 스트릿R",
  "곰 발바닥 섬R",
  "호텔 나이트메어(E)",
  "호텔 나이트메어(N)",
  "곰 발바닥 섬",
  "허둥지둥 출근길",
  "디멘션: 액티브",
  "디멘션: 시프트",
  "바우 스트릿",
  "걸작: 오시아스의 밤",
  "사막 왕국, 오시아스로!",
];

const PEACE_MAPS = [
  "울렁울렄",
  "할로윈 대소동",
  "블럭 바이크",
  "인터스텔라",
  "초초초스피드 블럭",
  "블럭 우주 탈출",
  "차사 훈련소",
  "지옥탈출 EASY",
  "서유기 : 사막의 미궁",
];

const PROPHECY_MAPS = [
  "진 블럭헬",
  "아이스 로드",
  "닥터헬을 밟아라",
  "닥터헬을 밟아라(H)",
  "블럭헬 리턴즈",
  "네버엔드 블럭헬",
  "닥터헬 심연의 세계",
];

const REVERSAL_MAPS = [
  "넷이서 한마음R(N)",
  "넷이서 한마음(N)",
  "넷이서 한마음(E)",
  "ICE 넷이서 한마음",
  "닥터헬 연구소",
];

const DEFAULT_MAP_GROUP = "beginner";

const MAP_GROUPS = {
  beginner: { label: "초심", maps: BEGINNER_MAPS, hasRandomMap: true },
  hardcore: { label: "지혜", maps: HARDCORE_MAPS, hasRandomMap: false },
  brave: { label: "용기", maps: BRAVE_MAPS, zoneOnly: true },
  faith: { label: "신념", maps: FAITH_MAPS, zoneOnly: true },
  peace: { label: "평화", maps: PEACE_MAPS, zoneOnly: true },
  prophecy: { label: "예언", maps: PROPHECY_MAPS, zoneOnly: true },
  reversal: { label: "역전", maps: REVERSAL_MAPS, zoneOnly: true },
};
