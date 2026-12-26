const GLYPH_WIDTH = 10;
const GLYPH_HEIGHT = 14;
const DIGIT_STEP = 0.75;
const DIGIT_GAP = 0.125;
const CAPTURE_THRESHOLDS = [150, 175, 125, 200, 105];
const GUILD_SHAPES_KEY = "hog_guild_shapes_v1";
const NAME_WIDTH = 64;
const NAME_HEIGHT = 16;
const OCR_SCRIPT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const OCR_TIMEOUT = 60000;

let captureRows = [];
let isReadingCapture = false;

function getWhiteness(imageData) {
  const { data, width, height } = imageData;
  const values = new Uint8Array(width * height);
  for (let i = 0; i < values.length; i++) {
    values[i] = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  }
  return { values, width, height };
}

function findShapes({ values, width, height }, threshold) {
  const seen = new Uint8Array(values.length);
  const shapes = [];
  const stack = [];

  for (let start = 0; start < values.length; start++) {
    if (seen[start] || values[start] < threshold) continue;
    let left = width, right = 0, top = height, bottom = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      const x = i % width;
      const y = (i - x) / width;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (seen[next] || values[next] < threshold) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    const w = right - left + 1;
    const h = bottom - top + 1;
    if (h >= 5 && h <= 80 && w <= h * 5) shapes.push({ left, top, w, h });
  }
  return shapes.sort((a, b) => a.left - b.left);
}

function groupNumbers(shapes) {
  const buckets = new Map();
  shapes.forEach((shape) => {
    const key = Math.round((shape.top + shape.h / 2) / 8);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(shape);
  });

  const used = new Set();
  const numbers = [];
  shapes.forEach((first) => {
    if (used.has(first)) return;
    const box = { ...first };
    let last = first;
    for (;;) {
      const key = Math.round((box.top + box.h / 2) / 8);
      const next = [key - 1, key, key + 1]
        .flatMap((k) => buckets.get(k) || [])
        .filter((shape) => {
          const gap = shape.left - (box.left + box.w);
          return shape.left > last.left && gap >= -1 && gap <= box.h * 0.55
            && Math.abs(shape.top - box.top) <= Math.max(1, box.h * 0.2)
            && Math.abs(shape.h - box.h) <= Math.max(1, box.h * 0.25);
        })
        .sort((a, b) => a.left - b.left)[0];
      if (!next) break;
      const bottom = Math.max(box.top + box.h, next.top + next.h);
      box.w = Math.max(box.w, next.left + next.w - box.left);
      box.top = Math.min(box.top, next.top);
      box.h = bottom - box.top;
      last = next;
      used.add(next);
    }
    const count = Math.round((box.w / box.h + DIGIT_GAP) / DIGIT_STEP);
    if (count < 4 || count > 6) return;
    numbers.push({ count, x: box.left + box.w / 2, y: box.top + box.h / 2, h: box.h });
  });
  return numbers;
}

function sampleShape({ values, width, height }, box, columns, rows) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < width && y < height ? values[y * width + x] : 0);
  const sample = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let sum = 0;
      for (let part = 0; part < 4; part++) {
        const x = box.left + ((column + (part % 2 ? 0.75 : 0.25)) / columns) * box.w - 0.5;
        const y = box.top + ((row + (part < 2 ? 0.25 : 0.75)) / rows) * box.h - 0.5;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const fx = x - x0;
        const fy = y - y0;
        sum += (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy)
          + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
      }
      sample[row * columns + column] = sum / 4;
    }
  }
  return sample;
}

function correlate(a, b) {
  const meanA = a.reduce((sum, value) => sum + value, 0) / a.length;
  const meanB = b.reduce((sum, value) => sum + value, 0) / b.length;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

function sampleDigit(image, { x, y, h }) {
  const w = h * DIGIT_STEP;
  return sampleShape(image, { left: x - w / 2, top: y - h / 2, w, h }, GLYPH_WIDTH, GLYPH_HEIGHT);
}

const encodeSample = (sample) => [...sample].map((value) => Math.min(15, Math.round(value / 17)).toString(16)).join("");
const decodeSample = (text) => Float32Array.from(text, (char) => parseInt(char, 16));

const DIGIT_SHAPES = Object.fromEntries(Object.entries({
  0: "237bccb722468aaaa8646b843448b56c832238c66c832238c66c832238c66c832238c66c832238c66c832238c66c832238c66c832238c66b844448b6468aaaa864237bccb722",
  1: "22239932223667cb42225bcdeb42224789cb42222224bb42222223bb32222223bb32222223bb32222223bb42222223bb32222224bb42222224bb42222224bb42222223993222",
  2: "227bccb722368aaaa8635b843348b56c822228c65b822338b54642249864222247b73222239a64222247983222238b63322247884222226c944444336dcaaaaa955accccccb5",
  3: "237bccb732468aaaa8645b844448b647532238c633344448b6236aaaa864237bccc85322455558a522222238c633322238c647532238c65b844448b6468aaaa864337cccc733",
  4: "22239cb7322223bee8322224aee83222588ad832228c66c832228c66c832358a56c8225a8536c8226da769da636cddddedb547888adb84233336c832222226c822222225a722",
  5: "5acccccca56dcaaaaa946c943333326c822222226c943333226dcaaaa6225accccb84334555558a522222228c622222228c647522228c65b833338b5368aaaa863227bccb722",
  6: "237bccb732468aaaa8646b844448b56c832235746d944443326dcaaaa6226ddcccc8536da55558a56c832238c66c832238c66c832238c65b844448b5368aaaa864227bccb732",
  7: "5acccccca549aaaaacd633444449c62222247874222226c832222226c822222226c832222226c83222235896322224aa53222224bb42222224bb42222224bb42222224994222",
  8: "227bccb722368aaaa8635b833348b56c822228c65b833348b5368aaaa863348bccb8535a855558a56c822228c66c822228c66c822238c65b843348b6368aaaa864227bccb722",
  9: "227bccb722468aaaa8646b844448b66c832238c66c832238c66c832238c65a85555ad6358ccccdd6236aaaacd623344449d647532238c65b844448b6468aaaa864237bccb732",
}).map(([digit, shape]) => [digit, [decodeSample(shape)]]));

function readDigit(image, digit) {
  const sample = sampleDigit(image, digit);
  const scores = Object.entries(DIGIT_SHAPES)
    .map(([value, shapes]) => ({ value, score: Math.max(...shapes.map((shape) => correlate(sample, shape))) }))
    .sort((a, b) => b.score - a.score);
  return { value: scores[0].value, score: scores[0].score, margin: scores[0].score - scores[1].score };
}

function readDigits(image, { count, x, y, h }) {
  const digits = Array.from({ length: count }, (_, i) =>
    readDigit(image, { x: x + (i - (count - 1) / 2) * h * DIGIT_STEP, y, h }));
  return { digits, total: digits.reduce((sum, digit) => sum + digit.score, 0) };
}

function readNumber(image, number) {
  let place = number;
  let best = readDigits(image, place);
  [0.08, 0.04].forEach((step) => {
    const base = place;
    for (let size = -2; size <= 2; size++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const candidate = {
            ...base,
            x: base.x + dx * step * number.h,
            y: base.y + dy * step * number.h,
            h: base.h * (1 + size * step * 0.8),
          };
          const result = readDigits(image, candidate);
          if (result.total <= best.total) continue;
          best = result;
          place = candidate;
        }
      }
    }
  });
  return {
    ...place,
    value: Number(best.digits.map((digit) => digit.value).join("")),
    score: Math.min(...best.digits.map((digit) => digit.score)),
    margin: Math.min(...best.digits.map((digit) => digit.margin)),
  };
}

function findScoreColumn(image, threshold) {
  const numbers = groupNumbers(findShapes(image, threshold))
    .map((number) => readNumber(image, number))
    .filter((number) => number.score > 0.7)
    .sort((a, b) => a.y - b.y);

  let best = [];
  numbers.forEach((first, i) => {
    numbers.slice(i + 1).forEach((second) => {
      const pitch = second.y - first.y;
      if (pitch < first.h * 1.4 || pitch > first.h * 3.2 || Math.abs(second.x - first.x) > first.h) return;
      const column = [first];
      for (let step = 1; step < CUT_RANK; step++) {
        const next = numbers.find((number) =>
          Math.abs(number.y - (first.y + pitch * step)) <= pitch * 0.2 && Math.abs(number.x - first.x) <= first.h);
        if (!next || next.value > column.at(-1).value) break;
        column.push(next);
      }
      const quality = (rows) => rows.length * 10 + rows.reduce((sum, row) => sum + row.score, 0) / (rows.length || 1);
      if (quality(column) > quality(best)) best = column;
    });
  });
  return best;
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function completeColumn(image, column) {
  if (column.length < 3) return column;
  const pitch = (column.at(-1).y - column[0].y) / (column.length - 1);
  const shared = {
    count: median(column.map((row) => row.count)),
    x: median(column.map((row) => row.x)),
    h: median(column.map((row) => row.h)),
  };
  const readAt = (y) => readNumber(image, { ...shared, y });
  const rows = column.map((row) => {
    const again = readAt(row.y);
    return row.count !== shared.count || again.score > row.score ? again : row;
  });

  while (rows.length < CUT_RANK) {
    const above = readAt(rows[0].y - pitch);
    const below = readAt(rows.at(-1).y + pitch);
    const canAddAbove = above.score > 0.7 && above.value >= rows[0].value;
    const canAddBelow = below.score > 0.7 && below.value <= rows.at(-1).value;
    if (canAddAbove && (!canAddBelow || above.score >= below.score)) rows.unshift(above);
    else if (canAddBelow) rows.push(below);
    else break;
  }
  return rows;
}

function findTable(image) {
  let best = [];
  for (const threshold of CAPTURE_THRESHOLDS) {
    const rows = completeColumn(image, findScoreColumn(image, threshold)).map((row) => ({ ...row, threshold }));
    const worst = (list) => Math.min(...list.map((row) => row.score));
    if (rows.length > best.length || (rows.length === best.length && rows.length && worst(rows) > worst(best))) best = rows;
  }
  return best.length >= 3 ? best : [];
}

function findNameBox(image, row, pitch) {
  const area = {
    left: Math.max(0, Math.round(row.x - pitch * 12.7)),
    right: Math.round(row.x - pitch * 5.9),
    top: Math.max(0, Math.round(row.y - pitch * 0.46)),
    bottom: Math.min(image.height, Math.round(row.y + pitch * 0.46)),
  };
  let left = Infinity, right = -1, top = Infinity, bottom = -1;
  for (let y = area.top; y < area.bottom; y++) {
    for (let x = area.left; x < area.right; x++) {
      if (image.values[y * image.width + x] < row.threshold) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? null : { left, top, w: right - left + 1, h: bottom - top + 1 };
}

function loadGuildShapes() {
  try {
    return JSON.parse(localStorage.getItem(GUILD_SHAPES_KEY)) || [];
  } catch {
    return [];
  }
}

function describeName(image, box) {
  return { shape: encodeSample(sampleShape(image, box, NAME_WIDTH, NAME_HEIGHT)), ratio: box.w / box.h };
}

function findKnownGuild({ shape, ratio }) {
  const sample = decodeSample(shape);
  const matches = loadGuildShapes()
    .filter((guild) => Math.abs(guild.ratio - ratio) / ratio < 0.12)
    .map((guild) => ({ name: guild.name, score: correlate(sample, decodeSample(guild.shape)) }))
    .sort((a, b) => b.score - a.score);
  return matches[0]?.score > 0.9 ? matches[0].name : "";
}

function rememberGuilds(guilds) {
  if (!captureRows.length) return;
  let shapes = loadGuildShapes();
  captureRows.forEach((row) => {
    const guild = guilds.find(({ score }) => score === row.value);
    if (!guild || !row.nameShape) return;
    shapes = shapes.filter(({ shape }) => shape !== row.nameShape.shape);
    shapes.unshift({ name: guild.name, ...row.nameShape });
  });
  localStorage.setItem(GUILD_SHAPES_KEY, JSON.stringify(shapes.slice(0, 60)));
}

function drawNameForOcr({ values, width }, box) {
  const scale = 36 / box.h;
  const margin = 14;
  const source = document.createElement("canvas");
  source.width = box.w;
  source.height = box.h;
  const context = source.getContext("2d");
  const pixels = context.createImageData(box.w, box.h);
  for (let y = 0; y < box.h; y++) {
    for (let x = 0; x < box.w; x++) {
      const value = values[(box.top + y) * width + box.left + x];
      const ink = 255 - Math.min(255, Math.max(0, (value - 110) * 2.4));
      pixels.data.set([ink, ink, ink, 255], (y * box.w + x) * 4);
    }
  }
  context.putImageData(pixels, 0, 0);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(box.w * scale) + margin * 2;
  canvas.height = Math.round(box.h * scale) + margin * 2;
  const target = canvas.getContext("2d");
  target.fillStyle = "#fff";
  target.fillRect(0, 0, canvas.width, canvas.height);
  target.drawImage(source, margin, margin, box.w * scale, box.h * scale);
  return canvas;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

async function readNames(canvases) {
  if (!window.Tesseract) await loadScript(OCR_SCRIPT);
  const worker = await Tesseract.createWorker(["kor", "eng"]);
  try {
    await worker.setParameters({ tessedit_pageseg_mode: "7" });
    const names = [];
    for (const canvas of canvases) {
      const { data } = await worker.recognize(canvas);
      names.push(data.text.replace(/\s+/g, " ").replace(/^[^0-9A-Za-z가-힣]+|[^0-9A-Za-z가-힣]+$/g, ""));
    }
    return names;
  } finally {
    worker.terminate();
  }
}

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => { setTimeout(reject, ms); })]);

async function readCapture(file) {
  if (isReadingCapture) return;
  isReadingCapture = true;
  captureRows = [];
  $("#captureView").replaceChildren();
  setCaptureStatus("표를 찾고 있어요...");

  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const image = getWhiteness(context.getImageData(0, 0, canvas.width, canvas.height));

    const rows = findTable(image);
    if (!rows.length) {
      setCaptureStatus("순위표를 찾지 못했어요. 표 전체가 나오게 원본 크기로 다시 캡처해주세요.", true);
      return;
    }

    const pitch = (rows.at(-1).y - rows[0].y) / (rows.length - 1);
    captureRows = rows.map((row) => {
      const box = findNameBox(image, row, pitch);
      const nameShape = box && describeName(image, box);
      return { ...row, box, nameShape, name: nameShape ? findKnownGuild(nameShape) : "", isKnown: false };
    });
    captureRows.forEach((row) => { row.isKnown = Boolean(row.name); });
    showCapture(canvas, rows, pitch);
    fillRecordText();
    await fillUnknownNames(image);
    fillRecordText();
    setCaptureStatus(getCaptureMessage());
  } catch {
    setCaptureStatus("캡처를 읽지 못했어요. 다른 이미지로 다시 해주세요.", true);
  } finally {
    isReadingCapture = false;
  }
}

async function fillUnknownNames(image) {
  const unknown = captureRows.filter((row) => !row.name && row.box);
  if (!unknown.length) return;
  setCaptureStatus("점수를 넣었어요. 길드 이름을 읽고 있어요. 처음에는 조금 걸려요...");
  try {
    const names = await withTimeout(readNames(unknown.map((row) => drawNameForOcr(image, row.box))), OCR_TIMEOUT);
    unknown.forEach((row, i) => { row.name = names[i]; });
  } catch {
    unknown.forEach((row) => { row.name = ""; });
  }
}

function getCaptureMessage() {
  const messages = [];
  const guessed = captureRows.filter((row) => row.name && !row.isKnown).length;
  const empty = captureRows.filter((row) => !row.name).length;
  const unsure = captureRows.filter((row) => row.score < 0.88 || row.margin < 0.05);

  if (unsure.length) messages.push(`${unsure.map((row) => captureRows.indexOf(row) + 1).join(", ")}등 점수가 흐릿해요. 꼭 확인해주세요.`);
  if (captureRows.length < CUT_RANK) messages.push(`${captureRows.length}등까지만 읽었어요. 나머지는 직접 적어주세요.`);
  if (guessed) messages.push("길드 이름은 틀릴 수 있으니 캡처와 비교해서 고쳐주세요. 한 번 고친 이름은 다음부터 기억해요.");
  if (empty) messages.push("비어 있는 길드 이름은 / 앞에 적어주세요. 한 번 적은 이름은 다음부터 기억해요.");
  if (!messages.length) messages.push("다 채웠어요. 캡처와 같은지 확인하고 파일을 받아주세요.");
  return messages.join(" ");
}

function setCaptureStatus(message, isError = false) {
  $("#captureStatus").textContent = message;
  $("#captureStatus").classList.toggle("error", isError);
}

function fillRecordText() {
  $("#recordText").value = captureRows.map(({ name, value }) => `${name} / ${value}`.trim()).join("\n");
  renderRecordPreview();
}

function showCapture(source, rows, pitch) {
  const left = Math.max(0, rows[0].x - pitch * 14.6);
  const right = Math.min(source.width, rows[0].x + pitch * 2);
  const top = Math.max(0, rows[0].y - pitch * 0.7);
  const bottom = Math.min(source.height, rows.at(-1).y + pitch * 0.7);
  const canvas = document.createElement("canvas");
  const scale = Math.max(1, 720 / (right - left));
  canvas.width = (right - left) * scale;
  canvas.height = (bottom - top) * scale;
  canvas.getContext("2d").drawImage(source, left, top, right - left, bottom - top, 0, 0, canvas.width, canvas.height);
  $("#captureView").replaceChildren(canvas);
}

function resetCapture() {
  captureRows = [];
  $("#captureView").replaceChildren();
  setCaptureStatus("게임에서 순위표를 캡처한 뒤 여기서 Ctrl + V를 누르거나 이미지를 골라주세요.");
}

function bindCapture() {
  $("#btnCapture").onclick = () => $("#captureFile").click();
  $("#captureFile").onchange = (e) => {
    if (e.target.files[0]) readCapture(e.target.files[0]);
    e.target.value = "";
  };
  document.addEventListener("paste", (e) => {
    if ($("#recordsModal").classList.contains("hidden") || $("#recordForm").classList.contains("hidden")) return;
    const item = [...e.clipboardData.items].find(({ type }) => type.startsWith("image/"));
    if (!item) return;
    e.preventDefault();
    readCapture(item.getAsFile());
  });
}
