/* Mini Productivity | Pomodoro + Görevler
   - Çalışma / kısa / uzun süreli zamanlayıcı
   - Başlat / Duraklat / Sıfırla
   - Çalışma döngülerini sayar
   - Görevler localStorage içinde saklanır (ekle/sil/tamamla)
*/

const $ = sel => document.querySelector(sel);
const qs = sel => Array.from(document.querySelectorAll(sel));

// Elemanlar
const timeEl = $('#time');
const labelEl = $('#timerLabel');
const startBtn = $('#startBtn');
const pauseBtn = $('#pauseBtn');
const resetBtn = $('#resetBtn');
const workInput = $('#workInput');
const shortInput = $('#shortInput');
const longInput = $('#longInput');
const cycleCountEl = $('#cycleCount');
const autoStartToggle = $('#autoStart');

const taskForm = $('#taskForm');
const taskInput = $('#taskInput');
const taskListEl = $('#taskList');
const clearCompleted = $('#clearCompleted');
const clearAll = $('#clearAll');

// Durum
let state = {
  running: false,
  paused: false,
  timerMs: 25 * 60 * 1000,
  endTime: null,
  mode: 'work', // 'work', 'short', 'long' mod tipleri
  cycles: 0
};

// localStorage anahtarları
const LS = {
  TASKS: 'mp_tasks',
  SETTINGS: 'mp_settings'
};

const LIMITS = {
  work: { min: 1, max: 120, def: 25 },
  short: { min: 1, max: 30, def: 5 },
  long: { min: 1, max: 60, def: 15 }
};

function secToTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function renderTime(ms) {
  const sec = Math.ceil(ms / 1000);
  timeEl.textContent = secToTime(sec);
}

function loadSettings() {
  // Ayarlar (süre değerleri) tema bağımsız olarak yüklenir
  const raw = localStorage.getItem(LS.SETTINGS);
  if (raw) {
    try {
      const s = JSON.parse(raw);
      if (s.work) workInput.value = s.work;
      if (s.short) shortInput.value = s.short;
      if (s.long) longInput.value = s.long;
      if (typeof s.autoStart === 'boolean') autoStartToggle.checked = s.autoStart;
    } catch (e) { /* yoksay */ }
  }
}

function clampValue(input, key) {
  const cfg = LIMITS[key];
  let v = parseInt(input.value, 10);
  if (!Number.isFinite(v)) v = cfg.def;
  v = Math.min(cfg.max, Math.max(cfg.min, v));
  input.value = v;
  return v;
}

function clampInputs() {
  return {
    work: clampValue(workInput, 'work'),
    short: clampValue(shortInput, 'short'),
    long: clampValue(longInput, 'long')
  };
}

function saveSettings() {
  const s = { ...clampInputs(), autoStart: !!autoStartToggle.checked };
  localStorage.setItem(LS.SETTINGS, JSON.stringify(s));
}

function resetTimerFromInputs() {
  const mins = clampInputs().work;
  state.mode = 'work';
  state.timerMs = mins * 60 * 1000;
  renderTime(state.timerMs);
  labelEl.textContent = 'Çalışma';
}

function updateCurrentModeFromInputs() {
  const d = clampInputs();
  if (state.running) return;
  if (state.mode === 'work') {
    state.timerMs = d.work * 60 * 1000;
    labelEl.textContent = 'Çalışma';
  } else if (state.mode === 'short') {
    state.timerMs = d.short * 60 * 1000;
    labelEl.textContent = 'Kısa mola';
  } else {
    state.timerMs = d.long * 60 * 1000;
    labelEl.textContent = 'Uzun mola';
  }
  renderTime(state.timerMs);
}

function notifyComplete() {
  // Bildirim iste, izin verildiyse masaüstü bildirimi göster
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Zamanlayıcı', { body: `Mod: ${state.mode} - devam!`, silent: true });
    } else if ('Notification' in window) {
      Notification.requestPermission();
    }
  } catch (e) { }

  // Kısa beep sesi
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.08;
    o.connect(g); g.connect(ctx.destination); o.start();
    setTimeout(() => { o.stop(); ctx.close(); }, 220);
  } catch (e) { }
}

/* --------------- Sesli geri bildirim (WebAudio) --------------- */
let __audioCtx = null;
function getAudioCtx() {
  if (!__audioCtx) {
    __audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return __audioCtx;
}

function playTone({ freq = 440, type = 'sine', duration = 120, gain = 0.08, attack = 0.01, release = 0.08 } = {}) {
  try {
    const ctx = getAudioCtx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.value = 0; // sesi sıfırdan başlat ve yukarı doğru aç
    o.connect(g); g.connect(ctx.destination);
    const now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    o.start(now);
    // sesi kısma zamanlaması
    g.gain.linearRampToValueAtTime(0, now + attack + duration / 1000 - release);
    // kaynakları boşaltmak için osilatörü biraz sonra durdur
    setTimeout(() => { try { o.stop(); } catch (e) { } }, duration + 60);
  } catch (e) { /* ses hatalarını yoksay */ }
}

// Gürültü tabanlı yardımcı kaldırıldı; sadece ton tabanlı sese dönüldü

function playSound(kind) {
  // türler: 'start', 'pause', 'resume', 'reset', 'add', 'delete', 'complete', 'uncomplete', 'clearCompleted', 'clearAll'
  if (!window || (!window.AudioContext && !window.webkitAudioContext)) return;
  if (kind === 'start') {
    // iki kısa yükselen tonda uyarı
    playTone({ freq: 660, type: 'sine', duration: 70, gain: 0.06, attack: 0.008, release: 0.06 });
    setTimeout(() => playTone({ freq: 880, type: 'sine', duration: 80, gain: 0.08, attack: 0.006, release: 0.07 }), 90);
  } else if (kind === 'resume') {
    // tek neşeli ton
    playTone({ freq: 880, type: 'sine', duration: 110, gain: 0.08, attack: 0.01, release: 0.06 });
  } else if (kind === 'pause') {
    // kısa klik
    playTone({ freq: 1200, type: 'square', duration: 40, gain: 0.04, attack: 0.002, release: 0.02 });
  } else if (kind === 'reset') {
    // güçlü alçalan tok ses
    playTone({ freq: 240, type: 'sine', duration: 260, gain: 0.28, attack: 0.008, release: 0.12 });
    setTimeout(() => playTone({ freq: 180, type: 'sine', duration: 160, gain: 0.16, attack: 0.008, release: 0.08 }), 140);
    setTimeout(() => playTone({ freq: 1400, type: 'square', duration: 36, gain: 0.06, attack: 0.002, release: 0.03 }), 40);
  }
  else if (kind === 'add') {
    // görev ekle: hoş kısa çift ton
    playTone({ freq: 740, type: 'sine', duration: 80, gain: 0.06, attack: 0.005, release: 0.06 });
    setTimeout(() => playTone({ freq: 980, type: 'sine', duration: 80, gain: 0.06, attack: 0.005, release: 0.06 }), 90);
  }
  else if (kind === 'delete') {
    // sil: belirgin tok ses
    playTone({ freq: 240, type: 'sine', duration: 120, gain: 0.12, attack: 0.003, release: 0.08 });
  }
  else if (kind === 'complete') {
    // tamamla: kısa parlak tık
    playTone({ freq: 1200, type: 'triangle', duration: 60, gain: 0.06, attack: 0.002, release: 0.05 });
  }
  else if (kind === 'uncomplete') {
    // tamamlamayı geri al: yumuşak ton
    playTone({ freq: 720, type: 'sine', duration: 60, gain: 0.04, attack: 0.005, release: 0.05 });
  }
  else if (kind === 'clearCompleted') {
    // tamamlananları sil: belirgin perkusif tok ses
    playTone({ freq: 260, type: 'sine', duration: 180, gain: 0.18, attack: 0.006, release: 0.1 });
  }
  else if (kind === 'clearAll') {
    // tümünü sil: daha güçlü perkusif
    playTone({ freq: 200, type: 'sine', duration: 220, gain: 0.24, attack: 0.006, release: 0.12 });
  }
}

// Duraklat düğmesi için gösterilecek eylemi güncelle
function setPauseButtonLabel(paused) {
  try {
    pauseBtn.textContent = paused ? 'Devam' : 'Duraklat';
    // duraklatıldığında Başlat düğmesini kırmızıya geçir ve 'Duraklatıldı' göster
    if (paused) {
      try {
        startBtn.textContent = 'Duraklatıldı';
        startBtn.classList.remove('started');
        startBtn.classList.add('paused');
        pauseBtn.classList.add('resume');
      } catch (e) { }
    } else {
      // devam edildi -> yeşil görünüme dön
      try {
        startBtn.classList.remove('paused');
        pauseBtn.classList.remove('resume');
        setStartButtonState(true);
      } catch (e) { }
    }
  } catch (e) { }
}

// Başlat düğmesinin etiketini ve görünümünü güncelle
function setStartButtonState(started) {
  try {
    if (started) {
      startBtn.textContent = 'Başladı';
      startBtn.classList.add('started');
    } else {
      startBtn.textContent = 'Başlat';
      startBtn.classList.remove('started');
    }
  } catch (e) { }
}

// Klavye kısayolları: Space = başlat/duraklat, R = sıfırla, N = yeni görev odak
document.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    e.preventDefault();
    if (!state.running) {
      const started = startTimer();
      if (started) { playSound('start'); setPauseButtonLabel(false); setStartButtonState(true); }
    } else {
      const paused = pauseTimer();
      if (paused === true) playSound('pause');
      else if (paused === false) playSound('resume');
      // toggle sonrası duraklat düğmesi etiketini güncelle
      if (paused !== null) setPauseButtonLabel(paused);
    }
  }
  if (e.key.toLowerCase() === 'r') { resetTimer(); playSound('reset'); setStartButtonState(false); }
  if (e.key.toLowerCase() === 'n') { taskInput.focus(); }
});

let tickId = null;

function startTimer() {
  if (state.running) return false;
  const durs = clampInputs();
  if (state.mode === 'work') state.timerMs = durs.work * 60 * 1000;
  state.running = true; state.paused = false;
  const now = Date.now();
  state.endTime = now + state.timerMs;
  tick();
  tickId = setInterval(tick, 500);
  return true;
}

function pauseTimer() {
  if (!state.running) return null;
  state.paused = !state.paused;
  if (state.paused) {
    clearInterval(tickId);
    // kalan süreyi hesapla
    state.timerMs = state.endTime - Date.now();
  } else {
    state.endTime = Date.now() + state.timerMs;
    tickId = setInterval(tick, 500);
  }
  return state.paused;
}

function resetTimer() {
  clearInterval(tickId);
  state.running = false; state.paused = false; state.cycles = 0; cycleCountEl.textContent = '0';
  resetTimerFromInputs();
}

function tick() {
  const now = Date.now();
  const remaining = state.endTime - now;
  if (remaining <= 0) {
    // modu değiştir
    clearInterval(tickId);
    state.running = false;
    onTimerComplete();
    return;
  }
  renderTime(remaining);
}

function onTimerComplete() {
  // moda göre davran
  const durs = clampInputs();
  if (state.mode === 'work') {
    state.cycles++;
    cycleCountEl.textContent = String(state.cycles);
    // mola uzunluğunu seç
    if (state.cycles % 4 === 0) {
      state.mode = 'long'; state.timerMs = durs.long * 60 * 1000; labelEl.textContent = 'Uzun mola';
    } else {
      state.mode = 'short'; state.timerMs = durs.short * 60 * 1000; labelEl.textContent = 'Kısa mola';
    }
  } else {
    // moladan sonra çalışma moduna dön
    state.mode = 'work'; state.timerMs = durs.work * 60 * 1000; labelEl.textContent = 'Çalışma';
  }
  notifyComplete();
  // otomatik olarak bir sonrakini başlat (isteğe bağlı)
  if (autoStartToggle.checked) {
    const s = startTimer();
    if (s) setStartButtonState(true);
  } else {
    renderTime(state.timerMs);
    setStartButtonState(false);
    setPauseButtonLabel(false);
  }
}

// Görevler
let tasks = [];
function loadTasks() {
  try {
    const raw = localStorage.getItem(LS.TASKS);
    tasks = raw ? JSON.parse(raw) : [];
  } catch (e) { tasks = []; }

  // Eğer görev yoksa örnek görevler ekle
  if (Array.isArray(tasks) && tasks.length === 0) {
    tasks = [
      { text: 'Hedefi belirle: 1 büyük iş', done: false },
      { text: 'Öncelikli e-postaları kontrol et', done: false },
      { text: 'Kısa bir araştırma yap', done: false }
    ];
    saveTasks();
  }
}

function saveTasks() { localStorage.setItem(LS.TASKS, JSON.stringify(tasks)); }

function renderTasks() {
  taskListEl.innerHTML = '';
  tasks.forEach((t, idx) => {
    const li = document.createElement('li'); li.className = 'task-item'; if (t.done) li.classList.add('completed');
    li.innerHTML = `
      <input type="checkbox" data-i="${idx}" ${t.done ? 'checked' : ''} aria-label="görev tamamla">
      <div class="task-text">${escapeHtml(t.text)}</div>
      <div style="margin-left:auto;display:flex;gap:8px">
        <button data-del="${idx}" class="btn">Sil</button>
      </div>
    `;
    taskListEl.appendChild(li);
  });
}

function addTask(text) { tasks.unshift({ text, done: false }); saveTasks(); renderTasks(); playSound('add'); }

function escapeHtml(str) { return (str + '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Arayüz olayları
startBtn.addEventListener('click', () => {
  const started = startTimer();
  if (started) { playSound('start'); setPauseButtonLabel(false); setStartButtonState(true); }
});
pauseBtn.addEventListener('click', () => {
  const paused = pauseTimer();
  // paused === null => zamanlayıcı çalışmıyordu
  if (paused === true) playSound('pause');
  else if (paused === false) playSound('resume');
  if (paused !== null) setPauseButtonLabel(paused);
});
resetBtn.addEventListener('click', () => { resetTimer(); playSound('reset'); setPauseButtonLabel(false); setStartButtonState(false); resetBtn.blur(); });

workInput.addEventListener('change', () => { updateCurrentModeFromInputs(); saveSettings(); });
shortInput.addEventListener('change', () => { updateCurrentModeFromInputs(); saveSettings(); });
longInput.addEventListener('change', () => { updateCurrentModeFromInputs(); saveSettings(); });
autoStartToggle.addEventListener('change', saveSettings);

taskForm.addEventListener('submit', e => {
  e.preventDefault();
  const v = taskInput.value.trim();
  if (!v) return;
  addTask(v);
  if (e.submitter && typeof e.submitter.blur === 'function') e.submitter.blur();
  taskInput.value = '';
});

taskListEl.addEventListener('click', e => {
  const del = e.target.getAttribute('data-del');
  const idxAttr = e.target.getAttribute('data-i');
  if (del !== null) { tasks.splice(+del, 1); saveTasks(); renderTasks(); playSound('delete'); if (typeof e.target.blur === 'function') e.target.blur(); }
  if (idxAttr !== null) { const i = +idxAttr; tasks[i].done = !tasks[i].done; saveTasks(); renderTasks(); playSound(tasks[i].done ? 'complete' : 'uncomplete'); if (typeof e.target.blur === 'function') e.target.blur(); }
});

clearCompleted.addEventListener('click', (e) => { tasks = tasks.filter(t => !t.done); saveTasks(); renderTasks(); playSound('clearCompleted'); if (typeof e.target.blur === 'function') e.target.blur(); });
clearAll.addEventListener('click', (e) => { tasks = []; saveTasks(); renderTasks(); playSound('clearAll'); if (typeof e.target.blur === 'function') e.target.blur(); });

// Başlatma
function init() {
  loadSettings();
  loadTasks();
  renderTasks();
  resetTimerFromInputs();
  // açılışta buton etiketlerini doğru konuma getir
  setPauseButtonLabel(false);
  setStartButtonState(false);
}

init();