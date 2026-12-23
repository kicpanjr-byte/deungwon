'use strict';
/* 등원 준비 대시보드 — 서버 없이 이 기기 브라우저(localStorage)에만 저장한다. */

const KEY = 'deungwon.v1';
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const CITIES = [
  ['서울', 37.5665, 126.978], ['인천', 37.4563, 126.7052], ['수원', 37.2636, 127.0286],
  ['성남', 37.42, 127.1265], ['고양', 37.6584, 126.832], ['용인', 37.2411, 127.1776],
  ['춘천', 37.8813, 127.7298], ['대전', 36.3504, 127.3845], ['세종', 36.48, 127.289],
  ['청주', 36.6424, 127.489], ['전주', 35.8242, 127.148], ['광주', 35.1595, 126.8526],
  ['대구', 35.8714, 128.6014], ['울산', 35.5384, 129.3114], ['부산', 35.1796, 129.0756],
  ['창원', 35.228, 128.6811], ['제주', 33.4996, 126.5312]
];

const $ = (s, el) => (el || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };

function defaults() {
  return {
    v: 11,
    settings: {
      name: '', depart: '08:50', wakeLimit: '08:20', start: '07:40', days: [1, 2, 3, 4, 5],
      voice: true, awake: true, loc: { name: '서울', lat: 37.5665, lon: 126.978 },
      rewardGoal: 10, rewardName: '마이쮸 먹기', med: false, voiceStyle: 'girl'
    },
    tasks: [
      { id: 'washup', emoji: '🚽🧼🪥', name: '쉬·세수·양치', timer: 0 },
      { id: 'lotion', emoji: '🧴☀️', name: '선크림·로션 바르기', timer: 0 },
      { id: 'dress', emoji: '👕', name: '옷 갈아입기', timer: 0 },
      { id: 'eat', emoji: '🍚', name: '밥 먹기', timer: 20 },
      { id: 'hair', emoji: '🎀', name: '머리 묶기', timer: 0 },
      { id: 'socks', emoji: '🧦', name: '양말 신기', timer: 0 }
    ],
    pack: { 0: '', 1: '', 2: '', 3: '', 4: '', 5: '', 6: '' },
    stars: 0,        // 보상에 쓸 수 있는 스티커 수
    stickers: [],    // 스티커 책: { d: 날짜, e: 그림, gold: 제시간 여부 }
    water: 0,        // 나무에 준 물방울
    cans: 0,         // 아직 쓰지 않은 물뿌리개(시간 안에 다 한 날마다 1개)
    log: {}
  };
}

function load() {
  const base = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return base;
    // 첫 버전의 기본 순서(양치가 맨 끝)를 그대로 쓰던 기기는 양치를 맨 앞으로 옮긴다.
    if (raw.v !== 2 && Array.isArray(raw.tasks) && raw.tasks.map(t => t.id).join() === 'potty,wash,dress,hair,eat,med,teeth') raw.tasks.unshift(raw.tasks.pop());
    if ((raw.v || 1) < 3 && raw.settings && raw.settings.depart === '08:40') raw.settings.depart = '09:00';
    // 쉬하기·세수하기·양치하기를 따로 쓰던 기기는 한 가지로 합친다.
    if ((raw.v || 1) < 4 && Array.isArray(raw.tasks)) {
      const old = ['teeth', 'potty', 'wash'], at = raw.tasks.findIndex(t => old.includes(t.id));
      if (old.every(id => raw.tasks.some(t => t.id === id))) {
        raw.tasks = raw.tasks.filter(t => !old.includes(t.id));
        raw.tasks.splice(Math.min(at, raw.tasks.length), 0, base.tasks[0]);
        Object.values(raw.log || {}).forEach(l => { if (l && l.done && old.every(id => l.done[id])) l.done.washup = l.done.wash; });
      }
    }
    // 기상 버튼 없이 진행된 오늘 기록은 한 번 비워, 일어났어요부터 다시 시작하게 한다.
    if ((raw.v || 1) < 5 && raw.log) {
      const tl = raw.log[dateKey(new Date())];
      if (tl) { raw.water = Math.max(0, (Number(raw.water) || 0) - Object.keys(tl.done || {}).length); tl.done = {}; tl.dur = {}; delete tl.finishedAt; delete tl.wokeAt; }
    }
    // 보상 기본값을 그대로 쓰던 기기는 마이쮸 먹기(스티커 10장)로 바꾼다.
    if ((raw.v || 1) < 6 && raw.settings && (!raw.settings.rewardName || raw.settings.rewardName === '주말에 놀이터 가기')) { raw.settings.rewardName = '마이쮸 먹기'; raw.settings.rewardGoal = 10; }
    // 새 순서(쉬·세수·양치 → 옷 → 밥 → 머리 → 양말)로 바꾸고, 약 먹기는 목록에서 빼서 설정의 선택 항목으로 옮긴다.
    if ((raw.v || 1) < 7 && Array.isArray(raw.tasks)) {
      raw.tasks = raw.tasks.filter(t => t.id !== 'med');
      if (raw.tasks.map(t => t.id).join() === 'washup,dress,hair,eat') raw.tasks = base.tasks;
      raw.settings = raw.settings || {}; raw.settings.med = false;
    }
    // 12-22 요청: 종료 시각 08:50, 08:20 이후에는 일어났어요를 못 누르게.
    if ((raw.v || 1) < 8) { raw.settings = raw.settings || {}; raw.settings.depart = '08:50'; raw.settings.wakeLimit = '08:20'; }
    // 12-22 요청: 주말은 쓰지 않는다.
    if ((raw.v || 1) < 9 && raw.settings && Array.isArray(raw.settings.days)) raw.settings.days = raw.settings.days.filter(d => d >= 1 && d <= 5);
    // 12-23 요청: 씻기 다음에 선크림·로션 바르기, 목소리는 요정 말투로.
    if ((raw.v || 1) < 10) {
      if (Array.isArray(raw.tasks) && !raw.tasks.some(t => t.id === 'lotion')) raw.tasks.splice(raw.tasks.findIndex(t => t.id === 'washup') + 1, 0, base.tasks.find(t => t.id === 'lotion'));
    }
    // 12-23 요청: 기계음 대신 미리 녹음한 여자아이 목소리로.
    if ((raw.v || 1) < 11) { raw.settings = raw.settings || {}; raw.settings.voiceStyle = 'girl'; delete raw.settings.voiceName; }
    return {
      v: 11,
      settings: Object.assign(base.settings, raw.settings || {}),
      tasks: Array.isArray(raw.tasks) ? raw.tasks : base.tasks,
      pack: Object.assign(base.pack, raw.pack || {}),
      stars: Number(raw.stars) || 0,
      stickers: Array.isArray(raw.stickers) ? raw.stickers : [],
      water: Number(raw.water) || 0,
      cans: Number(raw.cans) || 0,
      log: raw.log && typeof raw.log === 'object' ? raw.log : {}
    };
  } catch (e) { return base; }
}
let state = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('저장하지 못했어요. 사파리 개인정보 보호 모드인지 확인해 주세요.'); } }
save();   // 버전 변환 결과를 바로 저장해 다음에 열 때 또 변환되지 않게 한다

/* ───────── 어린이집 간식 (식단표에서 옮겨 적음: 날짜 → [오전간식, 오후간식]) ───────── */
const SNACKS = {
  '2026-12': {
    1: ['배, 우유', '채소전'], 2: ['떠먹는 요구르트', '후레쉬번, 옥수수차'], 3: ['당근, 우유', '치즈채소주먹밥'], 4: ['귤', '찐감자, 우유'],
    7: ['배추채소죽, 치즈', '물만두'], 8: ['사과', '핫케이크, 우유'], 9: ['오이, 우유', '찐고구마, 보리차'], 10: ['시리얼, 우유', '잔치국수'], 11: ['단감', '모닝빵, 우유'],
    14: ['고구마채소죽, 치즈', '수제비'], 15: ['사과', '부추전, 우유'], 16: ['떠먹는 요구르트', '스틱빵, 둥굴레차'], 17: ['당근, 치즈', '볶음우동'], 18: ['바나나', '찐단호박, 우유'],
    21: ['무채소죽', '프렌치토스트, 우유'], 22: ['파프리카, 우유', '호박죽'], 23: ['귤', '찐고구마, 우유'], 24: ['사과, 치즈', '로제스파게티'],
    28: ['애호박채소죽', '감자튀김, 우유'], 29: ['배, 우유', '쇠고기채소주먹밥'], 30: ['떠먹는 요구르트', '치즈빵, 보리차'], 31: ['사과, 우유', '온메밀국수']
  }
};
const snackOf = key => (SNACKS[key.slice(0, 7)] || {})[Number(key.slice(8))] || null;

/* ───────── 오늘 기록 ───────── */
let today = dateKey(new Date());
let focusId = null;          // 아이가 타일을 눌러 고른 할 일
let lastMark = 0;            // 직전 완료 시각(ms) — 할 일별 소요 시간 계산용
let taskTimer = null;        // { id, end }
let announced = {};          // 음성 안내 중복 방지

function dayLog(create) {
  let l = state.log[today];
  if (!l && create) l = state.log[today] = { done: {}, dur: {}, total: activeTasks().length, depart: state.settings.depart };
  return l || { done: {}, dur: {} };
}
const MED_TASK = { id: 'med', emoji: '💊', name: '약 먹기', timer: 0 };
function activeTasks() {
  const list = state.tasks.slice();
  if (state.settings.med) { const i = list.findIndex(t => t.id === 'eat'); list.splice(i < 0 ? list.length : i + 1, 0, MED_TASK); }
  return list;
}
const isDone = id => !!dayLog().done[id];
const doneCount = () => activeTasks().filter(t => isDone(t.id)).length;
// 이미 끝낸 날은 나중에 할 일이 늘어도 끝난 것으로 본다.
const allDone = () => !!dayLog().finishedAt || (activeTasks().length > 0 && doneCount() === activeTasks().length);
function currentTask() {
  const f = activeTasks().find(t => t.id === focusId && !isDone(t.id));
  return f || activeTasks().find(t => !isDone(t.id)) || null;
}
const isSchoolDay = d => state.settings.days.includes(d.getDay());

function markDone(id) {
  const now = new Date();
  const l = dayLog(true);
  l.done[id] = `${hm(now)}:${pad(now.getSeconds())}`;
  if (lastMark && now - lastMark < 60 * 60000) l.dur[id] = Math.round((now - lastMark) / 1000);
  lastMark = now.getTime();
  l.total = activeTasks().length;
  l.depart = state.settings.depart;
  focusId = null;
  if (taskTimer && taskTimer.id === id) taskTimer = null;
  if (allDone()) finishDay();
  else {
    save(); renderKid(); celebrate(false);
    say(`${PRAISE[Math.floor(Math.random() * PRAISE.length)]} 이번에는 ${currentTask().name}!`);
  }
}
// 시간 안에 다 하면 성공: 금테 스티커와 물뿌리개를 준다. 늦으면 스티커만 준다.
function finishDay() {
  const now = new Date(), l = dayLog(true);
  l.finishedAt = hm(now); l.depart = state.settings.depart; l.total = activeTasks().length;
  const left = toMin(l.depart) - toMin(l.finishedAt);
  if (!l.star) {
    l.star = true; state.stars += 1;
    const owned = state.stickers.map(x => x.e), fresh = STICKERS.filter(e => !owned.includes(e));
    const pool = fresh.length ? fresh : STICKERS;
    l.sticker = pool[Math.floor(Math.random() * pool.length)];
    state.stickers.push({ d: today, e: l.sticker, gold: left >= 0 });
  }
  if (left >= 0 && !l.can) { l.can = true; state.cans += 1; }
  save(); renderKid(); celebrate(true);
  say(`와, 다 했어요! ${(stickerName(l.sticker) || {}).name || ''} 스티커를 받았어요. ${state.cans > 0 ? '이제 나무에 물을 주세요!' : '이제 유치원에 가요!'}`);
}
const WATER_PER_CAN = 5;     // 물뿌리개 한 번에 주는 물방울
function waterTree() {
  if (state.cans < 1) return;
  const before = treeStage(state.water);
  state.cans -= 1; state.water += WATER_PER_CAN;
  save(); renderKid(); celebrate(false); pulseTree();
  say(treeStage(state.water) > before ? '나무가 쑥 자랐어요!' : '나무가 물을 꿀꺽꿀꺽 마셔요. 고마워요!');
}
// 약 먹기를 켜고 끈다. 남은 할 일이 약뿐일 때 끄면 그대로 준비 끝이 된다.
function setMed(on) {
  state.settings.med = on; save();
  if (!on && started() && !dayLog().finishedAt && allDone()) finishDay();
}
function undo(id) {
  const l = dayLog(true);
  delete l.done[id]; delete l.dur[id]; delete l.finishedAt;
  save(); renderKid();
}
function wakeUp() {
  if (!isSchoolDay(new Date())) { renderKid(); return; }
  if (wakeClosed()) { renderKid(); toast(`${state.settings.wakeLimit}이 지나서 오늘은 시작할 수 없어요`); return; }
  const now = new Date(), l = dayLog(true);
  l.wokeAt = hm(now); lastMark = now.getTime();
  save(); renderKid(); celebrate(false);
  const first = currentTask();
  say(`좋은 아침! 타이머 시작! ${first ? `첫 번째는 ${first.name}!` : ''}`);
}
const started = () => !!dayLog().wokeAt;
// '일어났어요'를 누를 수 있는 마지막 시각이 지났는지
function wakeClosed(d) { d = d || new Date(); return d.getHours() * 60 + d.getMinutes() >= toMin(state.settings.wakeLimit || '08:20'); }   // '일어났어요'를 눌러야만 시작된다

/* ───────── 나무와 스티커 ───────── */
// 스티커: 동물·곤충·양서류·파충류 중에서 하나씩 뽑는다.
// 그림 글자로 있는 생물은 110종쯤이라, 모자라는 만큼은 같은 생물의 '반짝이' 스티커로 채워 200장을 만든다.
const STICKER_SET = {
  동물: `🦁사자 🐯호랑이 🐻곰 🐼판다 🐰토끼 🦊여우 🐨코알라 🐘코끼리 🦒기린 🦓얼룩말 🐵원숭이 🦍고릴라 🦧오랑우탄 🐶강아지 🐩푸들 🐺늑대 🦝너구리 🐱고양이 🐈‍⬛검은고양이 🐆표범
    🐴말 🫎큰뿔사슴 🫏당나귀 🦌사슴 🦬들소 🐮소 🐂황소 🐃물소 🐷돼지 🐗멧돼지 🐏숫양 🐑양 🐐염소 🐪낙타 🐫쌍봉낙타 🦙라마 🦣매머드 🦏코뿔소 🦛하마 🐭생쥐
    🐹햄스터 🐿️다람쥐 🦫비버 🦔고슴도치 🦇박쥐 🐻‍❄️북극곰 🦥나무늘보 🦦수달 🦨스컹크 🦘캥거루 🦡오소리
    🐧펭귄 🐔닭 🐓수탉 🐣알병아리 🐥병아리 🐦작은새 🕊️비둘기 🦅독수리 🦆오리 🦢백조 🦉부엉이 🦤도도새 🦩홍학 🦚공작 🦜앵무새 🦃칠면조 🐦‍⬛까마귀 🪿거위
    🐳고래 🐋혹등고래 🐬돌고래 🦭물개 🐟물고기 🐠열대어 🐡복어 🦈상어 🐙문어 🪼해파리 🦀게 🦞바닷가재 🦐새우 🦑오징어 🐚소라 🪸산호`,
  곤충: `🦋나비 🐞무당벌레 🐝꿀벌 🐜개미 🦗귀뚜라미 🐛애벌레 🪲딱정벌레 🪰파리 🦟모기 🐌달팽이 🕷️거미 🦂전갈 🪱지렁이`,
  양서류: `🐸개구리`,
  파충류: `🐢거북이 🦎도마뱀 🐍뱀 🐊악어 🦕목긴공룡 🦖티라노사우루스`
};
const SHINY = '✨';
const STICKER_INFO = {};
Object.entries(STICKER_SET).forEach(([kind, txt]) => txt.trim().split(/\s+/).forEach(w => {
  const m = w.match(/^([^가-힣]+)([가-힣]+)$/); if (m) STICKER_INFO[m[1]] = { name: m[2], kind };
}));
const STICKER_BASE = Object.keys(STICKER_INFO);
const STICKERS = STICKER_BASE.concat(STICKER_BASE.slice(0, Math.max(0, 200 - STICKER_BASE.length)).map(e => e + SHINY));
const isShiny = e => String(e || '').endsWith(SHINY);
const plain = e => String(e || '').replace(SHINY, '');
const stickerName = e => { const i = STICKER_INFO[plain(e)]; return i ? { name: (isShiny(e) ? '반짝이 ' : '') + i.name, kind: i.kind } : null; };
const PRAISE = ['잘했어요!', '멋져요!', '최고예요!', '우와, 빠르다!', '척척 잘하네요!'];
const STAGES = [0, 4, 12, 26, 45, 70, 100];
const STAGE_NAMES = ['씨앗', '새싹', '어린 풀', '아기 나무', '쑥쑥 나무', '큰 나무', '꽃 피는 나무'];
function treeStage(w) { let s = 0; STAGES.forEach((t, i) => { if (w >= t) s = i; }); return s; }
function treeSVG(stage, fruits) {
  const gy = 150;
  let s = `<svg viewBox="0 0 200 170" class="tree-svg" role="img" aria-label="${STAGE_NAMES[stage]}"><ellipse cx="100" cy="${gy + 4}" rx="80" ry="12" fill="#b9e3a5"/>`;
  if (stage === 0) {
    s += `<ellipse cx="100" cy="${gy - 1}" rx="18" ry="8" fill="#a9794f"/><ellipse cx="100" cy="${gy - 6}" rx="6" ry="4.5" fill="#7a5230"/>`;
  } else if (stage <= 2) {
    const h = stage === 1 ? 24 : 44;
    s += `<line x1="100" y1="${gy}" x2="100" y2="${gy - h}" stroke="#4c9a52" stroke-width="6" stroke-linecap="round"/>`;
    s += `<ellipse cx="88" cy="${gy - h - 4}" rx="14" ry="7" fill="#6cc77a" transform="rotate(-28 88 ${gy - h - 4})"/><ellipse cx="112" cy="${gy - h - 4}" rx="14" ry="7" fill="#4fb061" transform="rotate(28 112 ${gy - h - 4})"/>`;
    if (stage === 2) s += `<ellipse cx="86" cy="${gy - 20}" rx="13" ry="6" fill="#4fb061" transform="rotate(-20 86 ${gy - 20})"/><ellipse cx="114" cy="${gy - 26}" rx="13" ry="6" fill="#6cc77a" transform="rotate(20 114 ${gy - 26})"/>`;
  } else {
    const th = [0, 0, 0, 40, 52, 62, 70][stage], r = [0, 0, 0, 22, 30, 37, 42][stage], tw = [0, 0, 0, 8, 12, 16, 18][stage];
    const cy = gy - th - r * 0.55;
    s += `<rect x="${100 - tw / 2}" y="${gy - th}" width="${tw}" height="${th}" rx="3" fill="#9a6b43"/>`;
    s += `<circle cx="${100 - r * 0.72}" cy="${cy + r * 0.42}" r="${r * 0.68}" fill="#4fb061"/><circle cx="${100 + r * 0.72}" cy="${cy + r * 0.42}" r="${r * 0.68}" fill="#45a457"/><circle cx="100" cy="${cy}" r="${r}" fill="#5dbb6c"/>`;
    const spots = [[-.45, -.2], [.4, -.35], [0, .35], [-.85, .5], [.85, .45], [.1, -.65], [-.3, .15], [.55, .1], [-.6, -.55], [.3, .6]];
    spots.slice(0, Math.min(fruits, spots.length)).forEach(([dx, dy]) => { s += `<circle cx="${100 + dx * r}" cy="${cy + dy * r}" r="5.5" fill="#e5484d"/><circle cx="${100 + dx * r - 1.6}" cy="${cy + dy * r - 1.8}" r="1.5" fill="#fff" opacity=".7"/>`; });
    if (stage === 6) [[-.7, -.1], [.7, -.05], [-.15, -.4], [.2, .05], [-.5, .65], [.6, .7]].forEach(([dx, dy]) => { s += `<circle cx="${100 + dx * r}" cy="${cy + dy * r}" r="4" fill="#ffb3d1"/><circle cx="${100 + dx * r}" cy="${cy + dy * r}" r="1.6" fill="#ffe27a"/>`; });
  }
  return s + '</svg>';
}
function pulseTree() {
  const c = $('#treeCard'); if (!c) return;
  c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse');
}
function renderAlbum() {
  const list = state.stickers, slots = Math.max(12, Math.ceil((list.length + 1) / 6) * 6);
  $('#albumGrid').innerHTML = Array.from({ length: slots }, (_, i) => {
    const st = list[i];
    return st ? `<div class="stk ${st.gold ? 'gold' : ''} ${isShiny(st.e) ? 'shiny' : ''}"><span>${esc(plain(st.e))}</span><small>${esc((stickerName(st.e) || {}).name || '')} ${Number(st.d.slice(5, 7))}/${Number(st.d.slice(8))}</small></div>`
      : `<div class="stk empty"><span>?</span></div>`;
  }).join('');
  $('#albumNote').textContent = list.length ? `스티커 ${list.length}장을 모았어요. 모두 ${STICKERS.length}가지가 있어요. 금테는 시간 안에 다 한 날, 무지개 바탕은 반짝이 스티커예요.` : '준비를 다 하면 스티커가 한 장씩 붙어요.';
}

/* ───────── 음성·소리 ───────── */
// 기기 음성은 기계음이 나서 쓰지 않는다. tools/make_voice.py로 녹음해 둔 문장(voice.js)을 이어서 튼다.
// rate를 올리면 음높이와 음색이 함께 올라가 더 어린 목소리가 된다.
const VOICE_STYLES = {
  little: { label: '더 어린 여자아이', rate: 1.25 },
  girl:   { label: '여자아이', rate: 1.17 },
  big:    { label: '언니', rate: 1.06 }
};
const VOICE_SAMPLE = '안녕! 오늘도 같이 준비해 보자!';
const clipCache = {};        // 파일 이름 → 디코딩한 소리(Promise)
let playing = [], sayNo = 0;
// 녹음에 없는 문장(직접 추가한 할 일 이름 등)은 비슷한 뜻의 녹음으로 바꾼다.
function clipFor(s) {
  if (VOICE_CLIPS[s]) return VOICE_CLIPS[s];
  const alt = /^(이번에는|첫 번째는) /.test(s) ? '다음 할 일을 해 보자!' : /타이머 시작/.test(s) ? '타이머 시작!' : /스티커를 받았어요/.test(s) ? '스티커를 받았어요.' : /!$/.test(s) ? '이걸 해 보자!' : '';
  return VOICE_CLIPS[alt] || null;
}
function loadClip(name) {
  if (!clipCache[name]) {
    clipCache[name] = fetch(`voice/${name}.mp3`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, no) => audio().decodeAudioData(b, ok, no)))
      .then(buf => {          // 앞뒤 무음을 빼서 문장이 자연스럽게 이어지게 한다
        const d = buf.getChannelData(0); let i = 0, j = d.length - 1;
        while (i < j && Math.abs(d[i]) < 0.01) i++;
        while (j > i && Math.abs(d[j]) < 0.01) j--;
        const from = Math.max(0, i / buf.sampleRate - 0.03);
        return { buf, from, len: Math.min(buf.duration, j / buf.sampleRate + 0.08) - from };
      });
    clipCache[name].catch(() => { delete clipCache[name]; });
  }
  return clipCache[name];
}
async function say(text, force) {
  if (!state.settings.voice && !force) return;
  const no = ++sayNo;
  playing.forEach(p => { try { p.stop(); } catch (e) { /* 이미 끝남 */ } }); playing = [];
  try {
    const ctx = audio();
    const names = text.split(/(?<=[.!?])\s+/).map(clipFor).filter(Boolean);
    const clips = (await Promise.all(names.map(n => loadClip(n).catch(() => null)))).filter(Boolean);
    if (no !== sayNo) return;  // 그사이 다른 말을 시작했다
    const rate = (VOICE_STYLES[state.settings.voiceStyle] || VOICE_STYLES.girl).rate;
    let t = ctx.currentTime + 0.05;
    clips.forEach(c => {
      const src = ctx.createBufferSource();
      src.buffer = c.buf; src.playbackRate.value = rate; src.connect(ctx.destination);
      src.start(t, c.from, c.len); playing.push(src);
      t += c.len / rate + 0.12;
    });
  } catch (e) { /* 소리를 낼 수 없는 기기 */ }
}
// 자주 쓰는 문장은 미리 받아 바로 나오게 하고, 인터넷이 끊겨도 쓸 수 있게 한다.
async function preloadVoice() {
  const names = Object.keys(VOICE_CLIPS).filter(k => !/ 스티커를 받았어요/.test(k)).map(k => VOICE_CLIPS[k]);
  for (const n of names) { try { await fetch(`voice/${n}.mp3`); } catch (e) { return; } }
}
let actx = null;
function audio() {
  if (!actx) {
    // 아이패드 무음 모드에서도 안내가 들리게 한다(지원하는 기기만).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 지원하지 않는 기기 */ }
    actx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (actx.state !== 'running') actx.resume().catch(() => { /* 화면을 누르면 다시 켜진다 */ });
  return actx;
}
document.addEventListener('pointerup', () => { if (state.settings.voice) audio(); });
function chime(big) {
  try {
    audio();
    const notes = big ? [523, 659, 784, 1047] : [659, 880];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const t = actx.currentTime + i * 0.12;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.32);
    });
  } catch (e) { /* 소리 없이 진행 */ }
}

/* ───────── 색종이 ───────── */
const cv = $('#confetti'); const cx = cv.getContext('2d'); let bits = []; let raf = 0;
function celebrate(big) {
  chime(big);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const w = cv.width = innerWidth, h = cv.height = innerHeight;
  const colors = ['#ffc533', '#23a86d', '#2f7fd6', '#f07f2e', '#e85d9a'];
  const n = big ? 160 : 45;
  for (let i = 0; i < n; i++) bits.push({
    x: w / 2 + (Math.random() - 0.5) * (big ? w * 0.8 : 220), y: big ? -20 - Math.random() * h * 0.3 : h * 0.55,
    vx: (Math.random() - 0.5) * 7, vy: big ? 2 + Math.random() * 4 : -6 - Math.random() * 6,
    s: 6 + Math.random() * 8, r: Math.random() * 6, c: colors[i % colors.length], life: big ? 220 : 90
  });
  if (!raf) raf = requestAnimationFrame(stepConfetti);
}
function stepConfetti() {
  cx.clearRect(0, 0, cv.width, cv.height);
  bits = bits.filter(b => b.life-- > 0 && b.y < cv.height + 30);
  for (const b of bits) {
    b.vy += 0.18; b.x += b.vx; b.y += b.vy; b.r += 0.15;
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = b.c; cx.globalAlpha = Math.min(1, b.life / 30);
    cx.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66); cx.restore();
  }
  raf = bits.length ? requestAnimationFrame(stepConfetti) : (cx.clearRect(0, 0, cv.width, cv.height), 0);
}

/* ───────── 날씨 (Open-Meteo, 키 없음) ───────── */
const WKEY = 'deungwon.weather';
let wx = null;
try { wx = JSON.parse(localStorage.getItem(WKEY) || 'null'); } catch (e) { wx = null; }
function wxIcon(code) {
  if (code === 0) return ['☀️', '맑음'];
  if (code <= 2) return ['🌤️', '구름 조금'];
  if (code === 3) return ['☁️', '흐림'];
  if (code <= 48) return ['🌫️', '안개'];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['🌧️', '비'];
  if (code <= 77 || code === 85 || code === 86) return ['🌨️', '눈'];
  return ['⛈️', '천둥번개'];
}
function clothesFor(feel) {
  if (feel >= 28) return '반팔, 반바지, 모자';
  if (feel >= 23) return '반팔, 얇은 바지';
  if (feel >= 20) return '얇은 긴팔';
  if (feel >= 17) return '긴팔, 얇은 가디건';
  if (feel >= 12) return '맨투맨, 얇은 겉옷';
  if (feel >= 9) return '점퍼, 긴바지';
  if (feel >= 5) return '두꺼운 점퍼, 내복';
  return '패딩, 내복, 목도리와 장갑';
}
async function fetchWeather(force) {
  const loc = state.settings.loc;
  const fresh = wx && wx.day === today && wx.loc === `${loc.lat},${loc.lon}` && Date.now() - wx.at < 30 * 60000;
  if (fresh && !force) return;
  try {
    const q = `latitude=${loc.lat}&longitude=${loc.lon}&timezone=Asia%2FSeoul&forecast_days=1`;
    const [f, a] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,weather_code&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min`).then(r => r.json()),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10,pm2_5`).then(r => r.json()).catch(() => null)
    ]);
    const h = Math.min(23, Math.round(toMin(state.settings.depart) / 60));
    const rain = Math.max(...f.hourly.precipitation_probability.slice(7, 19).map(v => v || 0));
    wx = {
      at: Date.now(), day: today, loc: `${loc.lat},${loc.lon}`,
      now: Math.round(f.current.temperature_2m), code: f.current.weather_code,
      goTemp: Math.round(f.hourly.temperature_2m[h]), goFeel: Math.round(f.hourly.apparent_temperature[h]), goCode: f.hourly.weather_code[h],
      max: Math.round(f.daily.temperature_2m_max[0]), min: Math.round(f.daily.temperature_2m_min[0]), rain,
      pm10: a && a.current ? Math.round(a.current.pm10) : null, pm25: a && a.current ? Math.round(a.current.pm2_5) : null
    };
    try { localStorage.setItem(WKEY, JSON.stringify(wx)); } catch (e) { /* 캐시 없이 진행 */ }
  } catch (e) { /* 오프라인: 이전 값 유지 */ }
  renderWeather();
}
function renderWeather() {
  const chip = $('#weatherChip'), card = $('#clothesCard');
  const ok = wx && wx.day === today;
  if (!ok) {
    chip.innerHTML = `<span class="w-emoji">🌡️</span><small>날씨를 불러오지 못했어요</small>`;
    card.innerHTML = `<h3>오늘 옷차림</h3><div class="sub">인터넷에 연결되면 날씨에 맞는 옷을 알려 드려요.</div>`;
    return;
  }
  const [ico, label] = wxIcon(wx.code);
  chip.innerHTML = `<span class="w-emoji">${ico}</span><span class="w-temp">${wx.now}°</span><span>${label}<br><small>${esc(state.settings.loc.name)} · 최고 ${wx.max}° 최저 ${wx.min}°</small></span>`;
  const extra = [];
  const snow = wxIcon(wx.goCode)[1] === '눈';
  if (snow) extra.push('🧤 장갑과 방한화');
  else if (wx.rain >= 50) extra.push(`☔ 우산과 장화 (비 ${wx.rain}%)`);
  if ((wx.pm25 != null && wx.pm25 > 35) || (wx.pm10 != null && wx.pm10 > 80)) extra.push('😷 마스크 (미세먼지 나쁨)');
  card.innerHTML = `<h3>오늘 옷차림 · ${esc(state.settings.depart)} 체감 ${wx.goFeel}°</h3>
    <div class="big">${esc(clothesFor(wx.goFeel))}</div>
    ${extra.length ? `<div class="chips" style="margin-top:8px">${extra.map(x => `<span class="chip alert">${x}</span>`).join('')}</div>` : ''}`;
}

/* ───────── 아이 화면 ───────── */
function renderKid() {
  const now = new Date();
  const s = state.settings;
  $('#dateText').textContent = `${now.getMonth() + 1}월 ${now.getDate()}일 ${DOW[now.getDay()]}요일`;
  $('#helloText').textContent = s.name ? `${s.name}, 좋은 아침!` : '좋은 아침!';

  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  $('#weekStrip').innerHTML = [0, 1, 2, 3, 4].map(i => {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i), k = dateKey(d), wl = state.log[k] || {};
    const stk = state.stickers.find(x => x.d === k);
    const part = !wl.sticker && Object.keys(wl.done || {}).length > 0;
    return `<div class="wd ${k === today ? 'today' : ''} ${stk && stk.gold ? 'gold' : ''} ${wl.sticker ? 'got' : ''}" aria-label="${DOW[d.getDay()]}요일${wl.sticker ? ' 스티커 받음' : ''}">
      <b>${DOW[d.getDay()]}</b><span>${wl.sticker ? esc(plain(wl.sticker)) : part ? '🌱' : ''}</span></div>`;
  }).join('');

  const mb = $('#medBtn');
  mb.classList.toggle('on', !!s.med); mb.setAttribute('aria-pressed', String(!!s.med));
  mb.innerHTML = `<span>💊</span><small>${s.med ? '약 먹는 날' : '약 넣기'}</small>`;

  const cur = currentTask(), n = doneCount(), total = activeTasks().length;
  const hero = $('#hero');
  hero.classList.toggle('finished', allDone());
  if (!total) {
    hero.innerHTML = `<div class="hero-emoji">📝</div><h1>할 일이 없어요</h1><p>부모 화면의 설정에서 할 일을 넣어 주세요.</p>`;
  } else if (allDone()) {
    const l = dayLog();
    const gold = (state.stickers.find(x => x.d === today) || {}).gold;
    const sn = stickerName(l.sticker);
    hero.innerHTML = `<div class="hero-step">오늘의 스티커${sn ? ` · ${sn.kind} ${sn.name}` : ''}</div>
      <div class="prize ${gold ? 'gold' : ''} ${isShiny(l.sticker) ? 'shiny' : ''}"><span>${esc(plain(l.sticker) || '🎉')}</span></div><h1>준비 끝!</h1>
      <p>${esc(l.finishedAt || '')}에 다 했어요.${gold ? ' 시간 안에 해서 금테 스티커예요!' : ''}</p>
      ${state.cans > 0 ? '<button class="done-btn water-btn" data-act="water" type="button">💧 나무에 물 주기</button>' : ''}
      <div class="hero-actions"><button class="soft-btn" data-act="cheer" type="button">🔊 칭찬 듣기</button><button class="soft-btn" data-act="album" type="button">📒 스티커 책 보기</button></div>`;
  } else if (!started() && !isSchoolDay(now)) {
    const wk = now.getDay() === 0 || now.getDay() === 6;
    hero.innerHTML = `<div class="hero-emoji">🏡</div><h1>${wk ? '주말엔 쉬어요' : '오늘은 쉬는 날'}</h1>
      <p>유치원 가는 날 아침에 다시 만나요!</p>`;
  } else if (!started() && wakeClosed(now)) {
    hero.innerHTML = `<div class="hero-emoji">🌙</div><h1>오늘은 끝났어요</h1>
      <p>일어났어요는 ${esc(s.wakeLimit)}까지만 누를 수 있어요. 내일 아침에 다시 해요!</p>
      <button class="done-btn wake-btn" type="button" disabled aria-disabled="true">☀️ 일어났어요!</button>`;
  } else if (!started()) {
    hero.innerHTML = `<div class="hero-emoji sleepy">😴</div><h1>일어났나요?</h1>
      <p>일어났으면 해님 버튼을 눌러요 · ${esc(s.wakeLimit)}까지</p>
      <button class="done-btn wake-btn" data-act="wake" type="button">☀️ 일어났어요!</button>`;
  } else {
    const idx = activeTasks().indexOf(cur) + 1;
    const pack = packToday();
    const snack = cur.id === 'eat' ? snackOf(today) : null;
    const isBag = /가방/.test(cur.name) && pack.length;
    hero.innerHTML = `<div class="hero-step">${idx}번째 · ${n} / ${total} 했어요</div>
      <div class="hero-mid"><div class="hero-emoji bounce">${esc(cur.emoji)}</div>
        ${snack ? `<div class="snack"><b>오늘 어린이집 간식</b><div><i>아침 간식</i>${esc(snack[0])}</div><div><i>오후 간식</i>${esc(snack[1])}</div></div>` : ''}</div>
      <h1>${esc(cur.name)}</h1>
      ${isBag ? `<p>오늘은 ${esc(pack.join(', '))} 챙겨요</p>` : ''}
      <div class="hero-actions">
        <button class="soft-btn" data-act="say" type="button">🔊 다시 듣기</button>
        ${cur.timer > 0 ? `<button class="soft-btn" id="timerBtn" data-act="timer" type="button">⏱ ${cur.timer}분 타이머</button>` : ''}
      </div>
      <button class="done-btn" data-act="done" type="button">다 했어요!</button>`;
  }

  $('#tiles').innerHTML = activeTasks().map(t =>
    `<button type="button" class="tile ${isDone(t.id) ? 'done' : ''} ${cur && cur.id === t.id ? 'now' : ''}" data-id="${esc(t.id)}" aria-pressed="${isDone(t.id)}">
      <span class="t-emoji">${esc(t.emoji)}</span><span class="t-name">${esc(t.name)}</span></button>`).join('');
  const pct = allDone() ? 100 : total ? (n / total) * 100 : 0;
  $('#roadFill').style.width = pct + '%';
  $('#bus').style.left = pct + '%';

  const pack = packToday();
  $('#packCard').hidden = !pack.length;
  $('#packCard').innerHTML = `<h3>오늘 가방 준비물 · ${DOW[now.getDay()]}요일</h3>
    <div class="chips">${pack.map(p => `<span class="chip">${esc(p)}</span>`).join('')}</div>`;

  const stage = treeStage(state.water), nextAt = STAGES[stage + 1];
  const fruits = state.stickers.filter(x => x.gold).length;
  $('#treeCard').innerHTML = `<h3>내 나무 · ${STAGE_NAMES[stage]}</h3>
    <div class="tree-row">${treeSVG(stage, fruits)}
      <div><div class="big">💧 ${state.water}방울</div>
      <div class="sub">${nextAt ? `물을 ${Math.ceil((nextAt - state.water) / WATER_PER_CAN)}번 더 주면 쑥 자라요` : '다 자랐어요! 제시간에 하면 사과가 열려요'}</div>
      ${state.cans > 0 ? `<button class="soft-btn water-mini" data-act="water" type="button">💧 물 주기${state.cans > 1 ? ` ${state.cans}번` : ''}</button>` : `<div class="sub">${esc(s.depart)}까지 다 하면 물을 줄 수 있어요</div>`}</div>
    </div>`;

  const goal = Math.max(1, Number(s.rewardGoal) || 10);
  const have = Math.min(state.stars, goal);
  const recent = state.stickers.slice(-have || state.stickers.length).slice(-goal);
  $('#starCard').innerHTML = `<h3>스티커 ${state.stars}장 · 목표 ${goal}장</h3>
    <button type="button" class="stars" id="openAlbum" aria-label="스티커 책 열기">${Array.from({ length: goal }, (_, i) =>
      i < have ? `<span>${esc(plain((recent[i] || {}).e) || '⭐')}</span>` : `<span class="off">⭐</span>`).join('')}</button>
    ${state.stars >= goal ? `<div class="reward-ready">🎁 보상 도착! ${esc(s.rewardName)}</div>`
      : `<div class="sub">${goal - state.stars}장 더 모으면 ${esc(s.rewardName)}</div>`}`;

  renderWeather();
  tick();
}
function packToday() {
  return String(state.pack[new Date().getDay()] || '').split(',').map(x => x.trim()).filter(Boolean);
}

function tick() {
  const now = new Date();
  const key = dateKey(now);
  if (key !== today) { today = key; focusId = null; lastMark = 0; taskTimer = null; announced = {}; renderKid(); fetchWeather(true); return; }
  $('#clock').textContent = hm(now);
  // 마감 시각을 넘는 순간 화면을 바꾼다.
  const closedNow = !started() && (wakeClosed(now) || !isSchoolDay(now));
  if (closedNow !== tick.closed) { tick.closed = closedNow; renderKid(); return; }

  const s = state.settings, cd = $('#countdown');
  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const dp = toMin(s.depart), l = dayLog();
  const left = Math.ceil(dp - nowMin);
  const secs = Math.max(0, Math.round((dp - nowMin) * 60));
  const clockLeft = secs >= 3600 ? `${Math.floor(secs / 3600)}:${pad(Math.floor(secs % 3600 / 60))}:${pad(secs % 60)}` : `${Math.floor(secs / 60)}:${pad(secs % 60)}`;
  let label, sub = `${s.depart}까지 준비 끝내기`, stt = 'ok', pct = 0;
  if (allDone()) {
    const margin = toMin(l.depart || s.depart) - toMin(l.finishedAt || hm(now));
    label = margin >= 0 ? `준비 끝! ${margin}분 남기고 마쳤어요` : `준비 끝! ${s.depart}보다 ${-margin}분 늦었어요`;
    stt = 'done'; pct = 100;
  }
  else if (!started()) {
    if (!isSchoolDay(now)) { label = '오늘은 유치원 쉬는 날'; sub = ''; stt = 'rest'; }
    else if (wakeClosed(now)) { label = `${s.wakeLimit}이 지나 오늘은 시작할 수 없어요`; sub = `일어났어요는 ${s.wakeLimit}까지`; stt = 'late'; pct = 100; }
    else { label = `일어났어요를 누르면 ${s.depart}까지 타이머 시작!`; sub = `일어났어요는 ${s.wakeLimit}까지 · ${s.depart}까지 준비 끝내기`; }
  }
  else if (left > 0) {
    const from = l.wokeAt ? toMin(l.wokeAt) : toMin(s.start);
    label = `⏱ ${clockLeft} 남았어요`; sub = `${l.wokeAt ? l.wokeAt + ' 기상 · ' : ''}${s.depart}까지`;
    pct = ((nowMin - from) / Math.max(1, dp - from)) * 100;
    if (left <= 10) stt = 'warn';
    if (left === 10 && !announced.t10) { announced.t10 = 1; say('10분 남았어요.'); }
    if (left === 5 && !announced.t5) { announced.t5 = 1; say('5분 남았어요. 조금만 서둘러요.'); }
  }
  else {
    label = '시간이 다 됐어요!'; sub = `${s.depart}까지`; stt = 'late'; pct = 100;
    if (!announced.t0 && nowMin - dp < 1) { announced.t0 = 1; say('시간이 다 됐어요!'); }
  }
  cd.dataset.state = stt;
  $('#cdLabel').textContent = label;
  $('#cdSub').textContent = sub;
  $('#cdFill').style.width = Math.max(0, Math.min(100, pct)) + '%';

  const tb = $('#timerBtn');
  if (tb && taskTimer) {
    const rest = Math.ceil((taskTimer.end - Date.now()) / 1000);
    if (rest <= 0) { taskTimer = null; tb.classList.remove('running'); tb.textContent = '⏰ 시간 다 됐어요'; chime(true); say('시간 다 됐어요!'); }
    else { tb.classList.add('running'); tb.textContent = `⏱ ${Math.floor(rest / 60)}:${pad(rest % 60)} 남았어요`; }
  }
}

$('#hero').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const cur = currentTask();
  keepAwake();
  if (b.dataset.act === 'wake') wakeUp();
  else if (b.dataset.act === 'water') waterTree();
  else if (b.dataset.act === 'album') openAlbum();
  else if (b.dataset.act === 'done' && cur) markDone(cur.id);
  else if (b.dataset.act === 'say' && cur) say(`${cur.name}! 다 하면 초록 버튼을 눌러요.`);
  else if (b.dataset.act === 'cheer') { say('오늘도 정말 잘했어요! 유치원에서 재미있게 놀아요.'); celebrate(false); }
  else if (b.dataset.act === 'timer' && cur) {
    if (taskTimer && taskTimer.id === cur.id) { taskTimer = null; b.classList.remove('running'); b.textContent = `⏱ ${cur.timer}분 타이머`; }
    else { taskTimer = { id: cur.id, end: Date.now() + cur.timer * 60000 }; say(`${cur.timer}분 타이머 시작!`); tick(); }
  }
});
$('#treeCard').addEventListener('click', e => { if (e.target.closest('[data-act="water"]')) waterTree(); });
$('#medBtn').addEventListener('click', () => {
  if (dayLog().finishedAt) { toast('오늘 준비는 끝났어요. 내일 아침에 바꿔 주세요'); return; }
  const on = !state.settings.med;
  setMed(on); renderKid();
  toast(on ? '💊 약 먹기를 넣었어요. 다시 누르면 빠져요' : '약 먹기를 뺐어요');
  if (on) say('밥 먹고 약도 먹어요!');
});
$('#calBtn').addEventListener('click', () => openParent(true));
function openAlbum() { renderAlbum(); $('#album').hidden = false; }
$('#closeAlbum').addEventListener('click', () => { $('#album').hidden = true; });
$('#starCard').addEventListener('click', e => { if (e.target.closest('#openAlbum')) openAlbum(); });
$('#tiles').addEventListener('click', e => {
  const b = e.target.closest('.tile'); if (!b) return;
  const id = b.dataset.id, t = activeTasks().find(x => x.id === id); if (!t) return;
  keepAwake();
  if (!isSchoolDay(new Date())) { toast('오늘은 쉬는 날이에요'); return; }
  if (!started()) { toast('먼저 해님 버튼 "일어났어요!"를 눌러요'); say('먼저 일어났어요 버튼을 눌러요!'); return; }
  if (dayLog().finishedAt && !isDone(id)) { toast('오늘 준비는 벌써 끝났어요'); return; }
  if (isDone(id)) { undo(id); toast(`'${t.name}'을(를) 다시 할 일로 돌렸어요`); }
  else { focusId = id; taskTimer = null; renderKid(); say(`${t.name}!`); }
});

/* ───────── 화면 꺼짐 방지 ───────── */
let wake = null;
async function keepAwake() {
  if (!state.settings.awake || !('wakeLock' in navigator) || wake) return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch (e) { /* 지원하지 않는 기기 */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { keepAwake(); tick(); fetchWeather(false); } });

/* ───────── 알림 띠 ───────── */
let toastT = 0;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ───────── 부모 화면 열기: 톱니 길게 누르기 ───────── */
const gear = $('#gear'); let holdT = 0, holdStart = 0, holdRaf = 0;
function holdStep() {
  const p = Math.min(1, (Date.now() - holdStart) / 1200);
  gear.style.setProperty('--hold', (p * 100) + '%');
  if (p < 1) holdRaf = requestAnimationFrame(holdStep);
}
function holdEnd() { clearTimeout(holdT); cancelAnimationFrame(holdRaf); gear.classList.remove('holding'); gear.style.removeProperty('--hold'); }
gear.addEventListener('pointerdown', e => {
  e.preventDefault(); holdStart = Date.now(); gear.classList.add('holding'); holdStep();
  holdT = setTimeout(() => { holdEnd(); openParent(); }, 1200);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => gear.addEventListener(ev, holdEnd));
gear.addEventListener('contextmenu', e => e.preventDefault());
gear.addEventListener('keydown', e => { if (e.key === 'Enter') openParent(); });

// 아이 화면의 달력 버튼으로 열면 달력만 보이고, 톱니로 열면 기록·설정까지 보인다.
function openParent(calOnly) {
  calOnly = calOnly === true;
  $('.p-tabs').hidden = calOnly; $('#parentTitle').textContent = calOnly ? '우리 달력' : '부모 화면';
  calMonth = null; $('#parent').hidden = false; showTab('calendar');
}
$('#closeParent').addEventListener('click', () => { $('#parent').hidden = true; renderKid(); fetchWeather(false); });
document.querySelectorAll('.p-tab').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(tab) {
  document.querySelectorAll('.p-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#pCalendar').hidden = tab !== 'calendar'; $('#pRecords').hidden = tab !== 'records'; $('#pSettings').hidden = tab !== 'settings';
  if (tab === 'calendar') renderCalendar(); else if (tab === 'records') renderRecords(); else renderSettings();
}

/* ───────── 달력: 날마다 걸린 시간과 성공·실패 ───────── */
let calMonth = null;         // 보고 있는 달의 1일. null이면 이번 달
// 성공 = 준비를 끝낼 시각까지 모두 마침. 실패 = 늦게 마쳤거나 시작하고 다 못 함. 누르지 않은 날은 기록 없음.
function dayResult(key) {
  const l = state.log[key];
  if (!l || !(l.wokeAt || l.finishedAt || Object.keys(l.done || {}).length)) return null;
  const span = l.wokeAt && l.finishedAt ? Math.max(0, toMin(l.finishedAt) - toMin(l.wokeAt)) : null;
  const dep = l.depart || state.settings.depart;
  if (l.finishedAt) {
    const late = toMin(l.finishedAt) - toMin(dep);
    return { cls: late <= 0 ? 'ok' : 'late', label: late <= 0 ? '성공' : '실패', span, note: `${l.wokeAt ? l.wokeAt + ' → ' : ''}${l.finishedAt}`, why: late > 0 ? `${late}분 늦음` : '' };
  }
  const now = new Date(), cnt = Object.keys(l.done || {}).length;
  if (key === today && now.getHours() * 60 + now.getMinutes() <= toMin(dep)) return { cls: 'part', label: '하는 중', span, note: l.wokeAt ? `${l.wokeAt} 시작` : '', why: '' };
  return { cls: 'late', label: '실패', span, note: l.wokeAt ? `${l.wokeAt} 시작` : '', why: `${cnt}/${l.total || activeTasks().length}개만 함` };
}
function renderCalendar() {
  const now = new Date(), m = calMonth || new Date(now.getFullYear(), now.getMonth(), 1);
  const y = m.getFullYear(), mo = m.getMonth(), last = new Date(y, mo + 1, 0).getDate();
  const isNow = y === now.getFullYear() && mo === now.getMonth();
  let cells = '', first = true; const res = [];
  for (let i = 1; i <= last; i++) {
    const d = new Date(y, mo, i), w = d.getDay(); if (w === 0 || w === 6) continue;
    if (first) { cells += '<div class="mc blank"></div>'.repeat(w - 1); first = false; }
    const key = dateKey(d), r = dayResult(key); if (r) res.push(r);
    const body = r ? `<strong>${r.cls === 'ok' ? '⭕' : r.cls === 'late' ? '❌' : '⏳'} ${r.label}</strong>${r.span != null ? `<em>${r.span}분</em>` : ''}<small>${esc(r.note)}</small>${r.why ? `<small>${esc(r.why)}</small>` : ''}`
      : key < today && isSchoolDay(d) ? '<small>기록 없음</small>' : '';
    cells += `<div class="mc ${r ? r.cls : ''} ${key === today ? 'today' : ''} ${key > today ? 'future' : ''}"><b>${i}</b>${body}</div>`;
  }
  const ok = res.filter(r => r.cls === 'ok').length, bad = res.filter(r => r.cls === 'late').length;
  const spans = res.map(r => r.span).filter(v => v != null);
  const avg = spans.length ? Math.round(spans.reduce((p, c) => p + c, 0) / spans.length) : null;
  $('#pCalendar').innerHTML = `
    <div class="cal-nav"><button class="btn ghost" data-mv="-1" type="button" aria-label="지난달">◀</button><h3>${y}년 ${mo + 1}월</h3><button class="btn ghost" data-mv="1" type="button" aria-label="다음 달" ${isNow ? 'disabled' : ''}>▶</button></div>
    <div class="stat-row">
      <div class="stat"><div class="k">⭕ 성공</div><div class="v">${ok}<small>일</small></div></div>
      <div class="stat"><div class="k">❌ 실패</div><div class="v">${bad}<small>일</small></div></div>
      <div class="stat"><div class="k">평균 걸린 시간</div><div class="v">${avg == null ? '–' : avg}<small>${avg == null ? '' : '분'}</small></div></div>
      <div class="stat"><div class="k">가장 빨랐던 날</div><div class="v">${spans.length ? Math.min(...spans) : '–'}<small>${spans.length ? '분' : ''}</small></div></div>
    </div>
    <div class="panel"><div class="month">${['월', '화', '수', '목', '금'].map(x => `<div class="hd">${x}</div>`).join('')}${cells}</div>
      <p class="note" style="margin:12px 0 0">큰 숫자는 '일어났어요'를 누른 때부터 모두 마칠 때까지 걸린 시간입니다. 준비를 끝낼 시각(지금 ${esc(state.settings.depart)})까지 다 하면 성공, 늦거나 다 못 하면 실패입니다.</p></div>`;
}
$('#pCalendar').addEventListener('click', e => {
  const b = e.target.closest('[data-mv]'); if (!b) return;
  const now = new Date(), m = calMonth || new Date(now.getFullYear(), now.getMonth(), 1);
  calMonth = new Date(m.getFullYear(), m.getMonth() + Number(b.dataset.mv), 1);
  renderCalendar();
});

/* ───────── 기록(대시보드) ───────── */
function dayStatus(key, d) {
  const l = state.log[key];
  const total = l ? (l.total || activeTasks().length) : 0;
  const cnt = l ? Object.keys(l.done || {}).length : 0;
  if (l && l.finishedAt) {
    const margin = toMin(l.depart || state.settings.depart) - toMin(l.finishedAt);
    return { cls: margin >= 0 ? 'ok' : 'late', text: margin >= 0 ? `여유 ${margin}분` : `${-margin}분 늦음`, margin, at: l.finishedAt };
  }
  if (cnt > 0) return { cls: 'part', text: `${cnt}/${total}` };
  if (key > today) return { cls: 'future', text: '' };
  if (!isSchoolDay(d)) return { cls: 'off', text: '쉬는 날' };
  if (key === today) return { cls: '', text: '진행 전' };
  return { cls: 'miss', text: '기록 없음' };
}
function renderRecords() {
  const now = new Date();
  // 달력: 이번 주 월요일에서 4주 전까지 5주
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const cells = [];
  for (let i = -28; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    cells.push({ d, key: dateKey(d), st: dayStatus(dateKey(d), d) });
  }
  // 이번 주
  const week = cells.slice(28).filter(c => isSchoolDay(c.d) && c.key <= today);
  const weekOk = week.filter(c => c.st.margin != null).length;
  // 연속 완료
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    if (!isSchoolDay(d)) continue;
    const l = state.log[dateKey(d)];
    if (l && l.finishedAt) streak++;
    else if (i === 0) continue; else break;
  }
  // 완료 기록 최근 14회
  const finished = Object.keys(state.log).sort().filter(k => state.log[k].finishedAt)
    .map(k => ({ key: k, margin: toMin(state.log[k].depart || state.settings.depart) - toMin(state.log[k].finishedAt), at: state.log[k].finishedAt }));
  const recent = finished.slice(-14);
  const last10 = finished.slice(-10);
  const avg = last10.length ? Math.round(last10.reduce((a, b) => a + b.margin, 0) / last10.length) : null;
  const onTime = last10.filter(x => x.margin >= 0).length;
  const spans = Object.values(state.log).filter(l => l && l.wokeAt && l.finishedAt).map(l => toMin(l.finishedAt) - toMin(l.wokeAt)).filter(v => v >= 0).slice(-10);
  const avgSpan = spans.length ? Math.round(spans.reduce((a, b) => a + b, 0) / spans.length) : null;
  const tl = state.log[today] || {};

  // 할 일별
  const logs = Object.values(state.log).filter(l => l && Object.keys(l.done || {}).length);
  const rows = activeTasks().map(t => {
    const durs = logs.map(l => l.dur && l.dur[t.id]).filter(v => v > 0);
    const done = logs.filter(l => l.done[t.id]).length;
    return { t, avg: durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : null, n: durs.length, rate: logs.length ? Math.round(done / logs.length * 100) : null };
  });
  const maxAvg = Math.max(1, ...rows.map(r => r.avg || 0));
  const fmtDur = sec => sec == null ? '기록 없음' : sec >= 60 ? `${Math.floor(sec / 60)}분 ${Math.round(sec % 60)}초` : `${Math.round(sec)}초`;

  $('#pRecords').innerHTML = `
    <div class="stat-row">
      <div class="stat"><div class="k">이번 주 준비 완료</div><div class="v">${weekOk}<small> / ${week.length}일</small></div><div class="d">오늘까지의 등원일 기준</div></div>
      <div class="stat"><div class="k">연속 완료</div><div class="v">${streak}<small>일</small></div><div class="d">등원일만 셉니다</div></div>
      <div class="stat"><div class="k">평균 여유 시간</div><div class="v">${avg == null ? '–' : (avg >= 0 ? avg : `−${-avg}`)}<small>${avg == null ? '' : '분'}</small></div><div class="d">${last10.length ? `최근 ${last10.length}회 중 ${onTime}회 제시간` : '완료 기록이 쌓이면 보여요'}</div></div>
      <div class="stat"><div class="k">일어나서 준비 끝까지</div><div class="v">${avgSpan == null ? '–' : avgSpan}<small>${avgSpan == null ? '' : '분'}</small></div><div class="d">${tl.wokeAt ? `오늘 ${esc(tl.wokeAt)} 기상${tl.finishedAt ? ` · ${esc(tl.finishedAt)} 완료` : ''}` : '오늘은 아직 기상 버튼 전'}</div></div>
      <div class="stat"><div class="k">스티커</div><div class="v">${state.stars}<small> / ${esc(state.settings.rewardGoal)}장</small></div><div class="d">모두 ${state.stickers.length}장 · 나무 ${STAGE_NAMES[treeStage(state.water)]}</div></div>
    </div>

    <div class="panel"><h3>출발 시각 대비 여유</h3>
      <p class="note">준비를 모두 마친 시각이 출발 시각보다 몇 분 빨랐는지 보여 줍니다. 0 아래는 출발 시각을 넘긴 날입니다.</p>
      <div class="chart-box">${recent.length ? marginChart(recent) : '<div class="empty">아직 완료한 날이 없습니다. 아이가 모든 할 일을 마치면 여기에 쌓입니다.</div>'}</div>
    </div>

    <div class="panel"><h3>최근 5주</h3>
      <div class="cal">${['월', '화', '수', '목', '금'].map(x => `<div class="hd">${x}</div>`).join('')}
        ${cells.filter(c => c.d.getDay() >= 1 && c.d.getDay() <= 5).map(c => `<div class="cell ${c.st.cls} ${c.key === today ? 'today' : ''}"><b>${c.d.getMonth() + 1}/${c.d.getDate()}</b><span>${esc(c.st.text)}</span></div>`).join('')}
      </div>
      <div class="legend"><span><i style="background:var(--go-soft)"></i>제시간 완료</span><span><i style="background:var(--late-soft)"></i>출발 시각 넘김</span><span><i style="background:var(--warn-soft)"></i>일부만 완료</span><span><i style="background:#eceff4"></i>기록 없음</span></div>
    </div>

    <div class="panel"><h3>할 일별 소요 시간과 완료율</h3>
      <p class="note">소요 시간은 앞 할 일을 마친 뒤 이 할 일을 마칠 때까지 걸린 시간의 평균입니다. 첫 할 일은 '일어났어요' 버튼을 누른 때부터 잽니다.</p>
      <div class="table-scroll"><table class="t-table">
        <thead><tr><th>할 일</th><th>평균 소요</th><th style="width:40%"></th><th>완료율</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td>${esc(r.t.emoji)} ${esc(r.t.name)}</td><td class="num">${fmtDur(r.avg)}</td>
          <td>${r.avg ? `<div class="bar" style="width:${Math.max(2, r.avg / maxAvg * 100)}%"></div>` : ''}</td>
          <td class="num">${r.rate == null ? '–' : r.rate + '%'}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>`;
}
function marginChart(items) {
  const W = 760, H = 240, pl = 40, pr = 12, pt = 24, pb = 48;
  const top = Math.max(10, ...items.map(i => i.margin)), bot = Math.min(0, ...items.map(i => i.margin));
  const y = v => pt + (top - v) / (top - bot) * (H - pt - pb);
  const slot = (W - pl - pr) / items.length, bw = Math.min(34, slot * 0.6);
  const ticks = [top, Math.round(top / 2), 0].concat(bot < 0 ? [bot] : []);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="날짜별 출발 시각 대비 여유 시간(분)">`;
  ticks.forEach(t => { s += `<line x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}" stroke="${t === 0 ? '#5b6b85' : '#e6ebf2'}" stroke-width="1"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end" font-size="11" fill="#5b6b85">${t}분</text>`; });
  items.forEach((it, i) => {
    const xc = pl + slot * i + slot / 2, y0 = y(0), y1 = y(it.margin);
    const pos = it.margin >= 0;
    s += `<rect x="${xc - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(2, Math.abs(y1 - y0))}" rx="5" fill="${pos ? '#23a86d' : '#dc3f45'}"/>`;
    s += `<text x="${xc}" y="${pos ? y1 - 5 : y1 + 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#1f2f4a">${it.margin}</text>`;
    s += `<text x="${xc}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#5b6b85">${Number(it.key.slice(5, 7))}/${Number(it.key.slice(8))}</text>`;
  });
  return s + '</svg>';
}

/* ───────── 설정 ───────── */
function renderSettings() {
  const s = state.settings;
  const cityOpts = CITIES.map(c => `<option value="${c[0]}" ${s.loc.name === c[0] ? 'selected' : ''}>${c[0]}</option>`).join('') +
    (CITIES.some(c => c[0] === s.loc.name) ? '' : `<option value="${esc(s.loc.name)}" selected>${esc(s.loc.name)}</option>`);
  $('#pSettings').innerHTML = `
    <div class="panel"><h3>기본</h3>
      <p class="note">모든 내용은 이 기기 안에만 저장됩니다. 서버로 보내는 것은 날씨 조회에 쓰는 지역 좌표뿐입니다.</p>
      <div class="form-grid">
        <label class="field">아이 이름(부르는 말)<input id="setName" type="text" data-k="name" value="${esc(s.name)}" placeholder="예: 하늘아" autocomplete="off"></label>
        <label class="field">일어났어요 마감 (이후엔 못 누름)<input id="setWakeLimit" type="time" data-k="wakeLimit" value="${esc(s.wakeLimit)}"></label>
        <label class="field">준비를 끝낼 시각 (타이머가 끝나는 시각)<input id="setDepart" type="time" data-k="depart" value="${esc(s.depart)}"></label>
        <label class="field">날씨 지역<select id="setCity">${cityOpts}</select></label>
      </div>
      <div class="btn-row" style="margin-top:12px"><button class="btn ghost" id="useGeo" type="button">지금 위치로 날씨 보기</button></div>
      <div class="field" style="margin-top:16px">등원하는 요일
        <div class="days">${[1, 2, 3, 4, 5].map(d => `<label><input type="checkbox" data-day="${d}" id="day${d}" ${s.days.includes(d) ? 'checked' : ''}>${DOW[d]}</label>`).join('')}</div>
      </div>
      <div class="form-grid" style="margin-top:12px">
        <label class="switch"><input id="setVoice" type="checkbox" data-kb="voice" ${s.voice ? 'checked' : ''}>목소리로 안내하기</label>
        <label class="switch"><input id="setAwake" type="checkbox" data-kb="awake" ${s.awake ? 'checked' : ''}>화면이 꺼지지 않게 하기</label>
      </div>
    </div>

    <div class="panel"><h3>목소리</h3>
      <p class="note">미리 녹음해 둔 목소리라 모든 기기에서 똑같이 들립니다. 할 일 이름을 직접 바꾸거나 새로 넣으면 이름 대신 "다음 할 일을 해 보자!"라고 말합니다.</p>
      <div class="form-grid">
        <label class="field">목소리 나이<select id="setVoiceStyle">${Object.entries(VOICE_STYLES).map(([k, v]) => `<option value="${k}" ${s.voiceStyle === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      </div>
      <div class="btn-row" style="margin-top:12px"><button class="btn" id="testVoice" type="button">🔊 들어 보기</button></div>
    </div>

    <div class="panel"><h3>할 일</h3>
      <p class="note">위에서부터 순서대로 아이에게 보여 줍니다. 타이머는 분 단위이고 0이면 버튼이 나오지 않습니다.</p>
      <div class="col-head"><span>그림</span><span>이름</span><span>타이머(분)</span><span></span></div>
      <div id="taskList"></div>
      <div class="btn-row"><button class="btn" id="addTask" type="button">할 일 추가</button></div>
      <label class="switch" style="margin-top:12px"><input id="setMed" type="checkbox" data-kb="med" ${s.med ? 'checked' : ''}>💊 약 먹기 넣기 (켜면 '밥 먹기' 다음에 나옵니다. 아이 화면 위쪽의 💊 버튼과 같은 기능입니다)</label>
    </div>

    <div class="panel"><h3>요일별 가방 준비물</h3>
      <p class="note">쉼표로 나눠 적으면 그 요일 아이 화면에 표시됩니다. 예: 낮잠 이불, 체육복</p>
      ${[1, 2, 3, 4, 5].map(d => `<div class="pack-row"><span>${DOW[d]}</span><input type="text" id="pack${d}" data-pack="${d}" value="${esc(state.pack[d] || '')}" autocomplete="off"></div>`).join('')}
    </div>

    <div class="panel"><h3>스티커와 보상</h3>
      <p class="note">할 일을 모두 마친 날마다 스티커 1장을 받고, 출발 시각 전에 마치면 금테 스티커가 되어 나무에 사과가 열립니다. 나무 물 주기도 출발 시각 전에 모두 마친 날에만 한 번 할 수 있습니다. 지금 쓸 수 있는 스티커 ${state.stars}장.</p>
      <div class="form-grid">
        <label class="field">보상까지 필요한 스티커<input id="setGoal" type="number" min="1" max="30" data-k="rewardGoal" value="${esc(s.rewardGoal)}"></label>
        <label class="field">보상<input id="setReward" type="text" data-k="rewardName" value="${esc(s.rewardName)}" autocomplete="off"></label>
      </div>
      <div class="btn-row" style="margin-top:12px">
        <button class="btn" id="giveReward" type="button">보상 줬어요 (스티커 ${esc(s.rewardGoal)}장 쓰기)</button>
        <button class="btn ghost" id="starMinus" type="button">1장 빼기</button>
        <button class="btn ghost" id="starPlus" type="button">1장 더하기</button>
      </div>
    </div>

    <div class="panel"><h3>기록 관리</h3>
      <p class="note">아이패드를 바꾸거나 사파리 데이터를 지우기 전에 백업 파일을 받아 두세요.</p>
      <div class="btn-row">
        <button class="btn ghost" id="resetToday" type="button">오늘 진행 처음부터</button>
        <button class="btn ghost" id="exportData" type="button">백업 파일 받기</button>
        <label class="btn ghost" style="display:inline-flex;align-items:center">백업 파일 불러오기<input id="importData" type="file" accept="application/json,.json" hidden></label>
        <button class="btn danger" id="wipeAll" type="button">모든 기록과 설정 지우기</button>
      </div>
    </div>`;
  renderTaskList();
}
function renderTaskList() {
  $('#taskList').innerHTML = state.tasks.map((t, i) => `<div class="task-row" data-id="${esc(t.id)}">
    <input class="emoji-in" id="te${i}" data-f="emoji" value="${esc(t.emoji)}" maxlength="8" aria-label="그림">
    <input id="tn${i}" data-f="name" value="${esc(t.name)}" aria-label="할 일 이름" autocomplete="off">
    <input id="tt${i}" data-f="timer" type="number" min="0" max="60" value="${Number(t.timer) || 0}" aria-label="타이머(분)">
    <div class="row-btns"><button class="mini" data-mv="-1" type="button" aria-label="위로" ${i === 0 ? 'disabled' : ''}>↑</button><button class="mini" data-mv="1" type="button" aria-label="아래로" ${i === state.tasks.length - 1 ? 'disabled' : ''}>↓</button><button class="mini danger" data-del="1" type="button">삭제</button></div>
  </div>`).join('');
}

const ps = $('#pSettings');
ps.addEventListener('input', e => {
  const el = e.target, s = state.settings;
  if (el.dataset.k) s[el.dataset.k] = el.type === 'number' ? Math.max(1, Number(el.value) || 1) : el.value;
  else if (el.id === 'setMed') setMed(el.checked);
  else if (el.dataset.kb) s[el.dataset.kb] = el.checked;
  else if (el.dataset.day != null) {
    const d = Number(el.dataset.day);
    s.days = el.checked ? Array.from(new Set(s.days.concat(d))) : s.days.filter(x => x !== d);
  }
  else if (el.dataset.pack != null) state.pack[el.dataset.pack] = el.value;
  else if (el.dataset.f) {
    const t = state.tasks.find(x => x.id === el.closest('.task-row').dataset.id); if (!t) return;
    t[el.dataset.f] = el.dataset.f === 'timer' ? Math.max(0, Math.min(60, Number(el.value) || 0)) : el.value;
  }
  else if (el.id === 'setVoiceStyle') { state.settings.voiceStyle = el.value; save(); say(VOICE_SAMPLE, true); return; }
  else if (el.id === 'setCity') {
    const c = CITIES.find(x => x[0] === el.value); if (c) { s.loc = { name: c[0], lat: c[1], lon: c[2] }; fetchWeather(true); }
  }
  else return;
  save();
});
ps.addEventListener('change', e => { if (e.target.id === 'importData') importData(e.target); });
ps.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const row = b.closest('.task-row');
  if (row) {
    const i = state.tasks.findIndex(x => x.id === row.dataset.id); if (i < 0) return;
    if (b.dataset.del) { if (!confirm(`'${state.tasks[i].name}'을(를) 지울까요?`)) return; state.tasks.splice(i, 1); }
    else { const j = i + Number(b.dataset.mv); if (j < 0 || j >= state.tasks.length) return; [state.tasks[i], state.tasks[j]] = [state.tasks[j], state.tasks[i]]; }
    save(); renderTaskList(); return;
  }
  switch (b.id) {
    case 'testVoice': say(VOICE_SAMPLE, true); break;
    case 'addTask': state.tasks.push({ id: uid(), emoji: '⭐', name: '새 할 일', timer: 0 }); save(); renderTaskList(); break;
    case 'useGeo':
      if (!navigator.geolocation) { toast('이 기기에서는 위치를 쓸 수 없어요.'); break; }
      navigator.geolocation.getCurrentPosition(p => {
        state.settings.loc = { name: '지금 위치', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) };
        save(); fetchWeather(true); renderSettings(); toast('지금 위치의 날씨로 바꿨어요.');
      }, () => toast('위치를 가져오지 못했어요. 지역을 직접 골라 주세요.'));
      break;
    case 'giveReward': {
      const g = Math.max(1, Number(state.settings.rewardGoal) || 10);
      if (state.stars < g) { toast(`스티커가 ${g - state.stars}장 더 필요해요.`); break; }
      state.stars -= g; save(); renderSettings(); toast('보상을 줬어요. 스티커를 다시 모아요!'); break;
    }
    case 'starMinus': state.stars = Math.max(0, state.stars - 1); save(); renderSettings(); break;
    case 'starPlus': state.stars += 1; save(); renderSettings(); break;
    case 'resetToday':
      if (!confirm('오늘 진행을 처음부터 다시 할까요? 오늘 받은 스티커는 그대로 둡니다.')) break;
      { const l = state.log[today]; if (l) { l.done = {}; l.dur = {}; delete l.finishedAt; delete l.wokeAt; } }
      lastMark = 0; focusId = null; save(); toast('오늘 진행을 처음으로 돌렸어요.'); break;
    case 'exportData': {
      const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `등원대시보드_백업_${today}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); break;
    }
    case 'wipeAll':
      if (!confirm('모든 기록과 설정을 지울까요? 되돌릴 수 없습니다.')) break;
      state = defaults(); save(); renderSettings(); toast('모두 지웠어요.'); break;
  }
});
function importData(input) {
  const f = input.files && input.files[0]; if (!f) return;
  f.text().then(txt => {
    const d = JSON.parse(txt);
    if (!d || !Array.isArray(d.tasks) || !d.settings) throw new Error('형식');
    if (!confirm('지금 기록과 설정을 백업 파일 내용으로 바꿀까요?')) return;
    localStorage.setItem(KEY, JSON.stringify(d)); state = load(); save(); renderSettings(); toast('백업을 불러왔어요.');
  }).catch(() => toast('백업 파일을 읽지 못했어요. 이 앱에서 받은 파일인지 확인해 주세요.'));
  input.value = '';
}

/* ───────── 시작 ───────── */
renderKid();
setInterval(tick, 1000);
fetchWeather(false);
setTimeout(preloadVoice, 3000);
setInterval(() => fetchWeather(false), 10 * 60000);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* 오프라인 저장 없이 동작 */ });
}
