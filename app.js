import { GoldenCoreRenderer } from './core-canvas.js';
import { HudCoreRenderer } from './hud-canvas.js';
import { VoiceController } from './voice.js';
import { JarvisBrain, saveTasks } from './brain.js';

const SETTINGS_KEY = 'jarvis_settings_v1';

const defaultSettings = {
  operator: 'Operator',
  city: 'Malibu',
  voiceURI: '',
  apiKey: '',
  apiUrl: 'https://api.openai.com/v1/chat/completions',
  model: 'gpt-4o-mini'
};

function loadSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...defaultSettings };
  }
}

let settings = loadSettings();
let currentMode = 'core'; // 'core' (yellow neural voice) | 'hud' (cyan visual data)
let timerInterval = null;

// DOM Elements
const body = document.body;
const modeSubtitle = document.getElementById('modeSubtitle');
const statePill = document.getElementById('statePill');
const btnModeCore = document.getElementById('btnModeCore');
const btnModeHud = document.getElementById('btnModeHud');
const coreView = document.getElementById('coreView');
const hudView = document.getElementById('hudView');

const userTranscriptText = document.getElementById('userTranscriptText');
const jarvisResponseText = document.getElementById('jarvisResponseText');
const coreVoiceLink = document.getElementById('coreVoiceLink');
const coreSynapseRate = document.getElementById('coreSynapseRate');

const micButton = document.getElementById('micButton');
const commandForm = document.getElementById('commandForm');
const commandInput = document.getElementById('commandInput');
const wakeToggle = document.getElementById('wakeToggle');
const btnSound = document.getElementById('btnSound');

// HUD DOM Elements
const hudOperatorName = document.getElementById('hudOperatorName');
const hudVoiceState = document.getElementById('hudVoiceState');
const cpuAvgBadge = document.getElementById('cpuAvgBadge');
const cpuSummaryText = document.getElementById('cpuSummaryText');
const cpuProgressBar = document.getElementById('cpuProgressBar');
const ramSummaryText = document.getElementById('ramSummaryText');
const ramProgressBar = document.getElementById('ramProgressBar');
const netIpBadge = document.getElementById('netIpBadge');
const uptimeText = document.getElementById('uptimeText');
const ifaceText = document.getElementById('ifaceText');
const hostNameText = document.getElementById('hostNameText');
const osText = document.getElementById('osText');
const archText = document.getElementById('archText');
const aiEngineText = document.getElementById('aiEngineText');
const hudClock = document.getElementById('hudClock');
const hudDate = document.getElementById('hudDate');
const hudChatLog = document.getElementById('hudChatLog');

const wxLocation = document.getElementById('wxLocation');
const wxSourceBadge = document.getElementById('wxSourceBadge');
const wxTemp = document.getElementById('wxTemp');
const wxCond = document.getElementById('wxCond');
const wxDetails = document.getElementById('wxDetails');
const wxForecast = document.getElementById('wxForecast');

const visualDataTitle = document.getElementById('visualDataTitle');
const visualDataType = document.getElementById('visualDataType');
const visualDataBody = document.getElementById('visualDataBody');

// Settings Modal Elements
const btnSettings = document.getElementById('btnSettings');
const settingsModal = document.getElementById('settingsModal');
const closeSettings = document.getElementById('closeSettings');
const saveSettingsBtn = document.getElementById('saveSettings');
const settingOperator = document.getElementById('settingOperator');
const settingCity = document.getElementById('settingCity');
const settingVoice = document.getElementById('settingVoice');
const settingApiKey = document.getElementById('settingApiKey');
const settingApiUrl = document.getElementById('settingApiUrl');
const settingModel = document.getElementById('settingModel');

// Canvases
const coreRenderer = new GoldenCoreRenderer(document.getElementById('coreCanvas'));
const hudRenderer = new HudCoreRenderer(document.getElementById('hudCoreCanvas'));
coreRenderer.start();

// Sparkline history buffers
const cpuHistory = Array(32).fill(18);
const netUpHistory = Array(32).fill(14);
const netDownHistory = Array(32).fill(28);
const audioWaveCanvas = document.getElementById('audioWaveCanvas');
const cpuWaveCanvas = document.getElementById('cpuWaveCanvas');
const netWaveCanvas = document.getElementById('netWaveCanvas');
let currentAudioLevel = 0;

function drawSparkline(canvas, seriesA, colorA, seriesB = null, colorB = null) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.clientWidth || 260;
  const h = canvas.height || 64;
  if (canvas.width !== w) canvas.width = w;

  ctx.clearRect(0, 0, w, h);

  // Subtle horizontal grid
  ctx.strokeStyle = 'rgba(39, 217, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let y = 16; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const renderLine = (arr, color, fill) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    arr.forEach((val, idx) => {
      const x = (idx / (arr.length - 1)) * w;
      const y = h - 6 - (Math.min(100, Math.max(0, val)) / 100) * (h - 12);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    if (fill) {
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
  };

  renderLine(seriesA, colorA, 'rgba(39, 217, 255, 0.14)');
  if (seriesB) renderLine(seriesB, colorB, null);
}

function drawAudioSpectrum(t) {
  if (!audioWaveCanvas || currentMode !== 'hud') return;
  const ctx = audioWaveCanvas.getContext('2d');
  const w = audioWaveCanvas.clientWidth || 260;
  const h = audioWaveCanvas.height || 64;
  if (audioWaveCanvas.width !== w) audioWaveCanvas.width = w;
  ctx.clearRect(0, 0, w, h);

  const bars = 28;
  const gap = 3;
  const barW = (w - gap * (bars - 1)) / bars;
  const energy = body.dataset.state === 'speaking'
    ? 0.55 + currentAudioLevel * 0.45
    : body.dataset.state === 'listening'
      ? 0.35 + currentAudioLevel * 0.65
      : 0.12;

  for (let i = 0; i < bars; i++) {
    const wave = 0.3 + 0.7 * Math.abs(Math.sin(t * 0.006 + i * 0.45) * Math.cos(t * 0.003 - i * 0.22));
    const bh = Math.max(4, wave * energy * (h - 10));
    const x = i * (barW + gap);
    const y = h - bh - 4;
    ctx.fillStyle = i % 3 === 0 ? '#9ef8ff' : '#1fc8ff';
    ctx.fillRect(x, y, barW, bh);
  }
}

function animateHudWaves(ts) {
  drawAudioSpectrum(ts);
  requestAnimationFrame(animateHudWaves);
}
requestAnimationFrame(animateHudWaves);

// Mode & State Management
function setMode(mode) {
  currentMode = mode;
  body.dataset.mode = mode;

  const isCore = mode === 'core';
  coreView.classList.toggle('active', isCore);
  coreView.setAttribute('aria-hidden', String(!isCore));
  hudView.classList.toggle('active', !isCore);
  hudView.setAttribute('aria-hidden', String(isCore));

  btnModeCore.classList.toggle('active', isCore);
  btnModeCore.setAttribute('aria-selected', String(isCore));
  btnModeHud.classList.toggle('active', !isCore);
  btnModeHud.setAttribute('aria-selected', String(!isCore));

  coreRenderer.setActive(isCore);
  hudRenderer.setActive(!isCore);
  if (!isCore) {
    hudRenderer.resize();
    drawSparkline(cpuWaveCanvas, cpuHistory, '#3de8ff');
    drawSparkline(netWaveCanvas, netDownHistory, '#3de8ff', netUpHistory, '#ffd97d');
  } else {
    coreRenderer.resize();
  }

  updateHeaderSubtitle();
}

function setAssistantState(state) {
  body.dataset.state = state;
  statePill.textContent = state.toUpperCase();
  hudVoiceState.textContent = state.toUpperCase();
  micButton.classList.toggle('listening', state === 'listening');
  coreRenderer.setState(state);
  hudRenderer.setState(state);
  coreSynapseRate.textContent =
    state === 'processing' ? '99.9% COMPUTE BURST' :
    state === 'speaking' ? '99.6% VOCAL SYNTH' :
    state === 'listening' ? '99.2% ACOUSTIC LOCK' : '98.4% COHERENCE';
  updateHeaderSubtitle();
}

function updateHeaderSubtitle() {
  const modeLabel = currentMode === 'core' ? 'NEURAL VOICE CORE' : 'VISUAL TELEMETRY HUD';
  modeSubtitle.textContent = `${modeLabel} // ${(body.dataset.state || 'standby').toUpperCase()}`;
}

// Live Telemetry Polling
async function fetchSystem() {
  try {
    const res = await fetch('/api/system');
    if (!res.ok) throw new Error('System endpoint error');
    const sys = await res.json();

    cpuHistory.push(sys.cpu.average);
    if (cpuHistory.length > 32) cpuHistory.shift();

    const up = 8 + Math.round((sys.cpu.average * 0.4 + Math.random() * 18));
    const down = 14 + Math.round((sys.memory.percent * 0.35 + Math.random() * 24));
    netUpHistory.push(up);
    netDownHistory.push(down);
    if (netUpHistory.length > 32) netUpHistory.shift();
    if (netDownHistory.length > 32) netDownHistory.shift();

    cpuAvgBadge.textContent = `${sys.cpu.average}%`;
    cpuSummaryText.textContent = `${sys.cpu.average}% // ${sys.cpu.coreCount} CORES`;
    cpuProgressBar.style.width = `${Math.max(4, sys.cpu.average)}%`;

    ramSummaryText.textContent = `${sys.memory.usedGB} / ${sys.memory.totalGB} GB (${sys.memory.percent}%)`;
    ramProgressBar.style.width = `${sys.memory.percent}%`;

    netIpBadge.textContent = sys.network.ip;
    ifaceText.textContent = sys.network.interface.slice(0, 12).toUpperCase();
    hostNameText.textContent = sys.hostname;
    osText.textContent = sys.platform;
    archText.textContent = sys.arch.toUpperCase();
    uptimeText.textContent = formatUptime(sys.uptimeSeconds);
    hudRenderer.setCoreMetric(`${Math.round(100 - sys.cpu.average * 0.2)}%`);

    if (currentMode === 'hud') {
      drawSparkline(cpuWaveCanvas, cpuHistory, '#3de8ff');
      drawSparkline(netWaveCanvas, netDownHistory, '#3de8ff', netUpHistory, '#ffd97d');
    }
    return sys;
  } catch {
    return {
      hostname: 'STARK-LOCAL',
      platform: navigator.platform || 'Web Client',
      arch: 'x64',
      uptimeSeconds: Math.floor(performance.now() / 1000),
      cpu: { average: 22, coreCount: navigator.hardwareConcurrency || 8, model: 'Browser Virtual Core', cores: [] },
      memory: { totalGB: 16, usedGB: 6.4, percent: 40 },
      network: { interface: 'NET0', ip: '127.0.0.1' }
    };
  }
}

async function fetchWeather(city = settings.city) {
  try {
    const res = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
    if (!res.ok) throw new Error('Weather API failed');
    const wx = await res.json();
    renderWeatherPanel(wx);
    return wx;
  } catch {
    const fallback = {
      live: false,
      location: city,
      temperatureC: 24,
      feelsLikeC: 25,
      condition: 'Clear & Fair',
      humidity: 42,
      windKmh: 12,
      pressureMb: 1015,
      hourlyTemps: [22, 23, 24, 25, 24, 22],
      daily: [
        { date: 'Today', maxC: 26, minC: 18, condition: 'Clear' },
        { date: 'Tomorrow', maxC: 27, minC: 19, condition: 'Fair' },
        { date: 'Day +2', maxC: 25, minC: 17, condition: 'Clear' }
      ]
    };
    renderWeatherPanel(fallback);
    return fallback;
  }
}

function renderWeatherPanel(wx) {
  wxLocation.textContent = wx.location.toUpperCase();
  wxSourceBadge.textContent = wx.live ? 'LIVE' : 'LOCAL';
  wxTemp.textContent = `${wx.temperatureC}°C`;
  wxCond.textContent = wx.condition;
  wxDetails.innerHTML = `
    <span>Humidity: ${wx.humidity}%</span>
    <span>Feels Like: ${wx.feelsLikeC}°</span>
    <span>Wind: ${wx.windKmh} km/h</span>
    <span>Pressure: ${wx.pressureMb} mb</span>
  `;
  wxForecast.innerHTML = (wx.daily || []).slice(0, 3).map((d, idx) => `
    <div class="wx-day">
      <div>${idx === 0 ? 'TODAY' : idx === 1 ? 'TOMORROW' : d.date.slice(5)}</div>
      <div>${d.maxC}° / ${d.minC}°</div>
    </div>
  `).join('');
}

function formatUptime(secs) {
  const h = String(Math.floor(secs / 3600)).padStart(2, '0');
  const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
  const s = String(secs % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function updateClock() {
  const now = new Date();
  hudClock.textContent = now.toLocaleTimeString([], { hour12: false });
  hudDate.textContent = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
}

// Render Contextual Visual Data in Mode 2 (Image 2)
function renderVisualData(data) {
  if (!data) return;
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }

  visualDataTitle.textContent = data.title || 'CONTEXTUAL VISUAL OUTPUT';
  visualDataType.textContent = (data.badge || data.type || 'DATA').toUpperCase();
  visualDataBody.innerHTML = '';

  if (data.summary) {
    const p = document.createElement('p');
    p.className = 'visual-summary';
    p.textContent = data.summary;
    visualDataBody.appendChild(p);
  }

  if (data.type === 'metrics' && Array.isArray(data.metrics)) {
    const grid = document.createElement('div');
    grid.className = 'visual-metrics-grid';
    data.metrics.forEach((m) => {
      const tile = document.createElement('div');
      tile.className = 'visual-metric-tile';
      tile.innerHTML = `<div class="label"></div><div class="val"></div>`;
      tile.querySelector('.label').textContent = m.label;
      tile.querySelector('.val').textContent = m.val;
      grid.appendChild(tile);
    });
    visualDataBody.appendChild(grid);
  } else if (data.type === 'chart' && Array.isArray(data.bars)) {
    const wrap = document.createElement('div');
    wrap.className = 'hud-chart-wrap';
    const maxVal = Math.max(100, ...data.bars.map((b) => Number(b.value) || 0));
    data.bars.forEach((b) => {
      const pct = Math.min(100, Math.max(4, ((Number(b.value) || 0) / maxVal) * 100));
      const row = document.createElement('div');
      row.className = 'hud-bar-row';
      row.innerHTML = `<span class="lbl"></span><div class="hud-bar-track"><div class="hud-bar-fill"></div></div><span class="val"></span>`;
      row.querySelector('.lbl').textContent = b.label;
      row.querySelector('.hud-bar-fill').style.width = `${pct}%`;
      row.querySelector('.val').textContent = b.display ?? b.value;
      wrap.appendChild(row);
    });
    visualDataBody.appendChild(wrap);
  } else if (data.type === 'tasks' && Array.isArray(data.tasks)) {
    const list = document.createElement('div');
    list.className = 'task-list';
    data.tasks.forEach((task) => {
      const item = document.createElement('div');
      item.className = `task-item ${task.done ? 'done' : ''}`;
      item.innerHTML = `<span></span><small>${task.done ? 'DONE' : 'ACTIVE'}</small>`;
      item.querySelector('span').textContent = task.text;
      item.addEventListener('click', () => {
        task.done = !task.done;
        saveTasks(data.tasks);
        renderVisualData(data);
      });
      list.appendChild(item);
    });
    visualDataBody.appendChild(list);
  } else if (data.type === 'timer') {
    let remaining = data.durationSeconds || 60;
    const tile = document.createElement('div');
    tile.className = 'visual-metric-tile';
    tile.innerHTML = `<div class="label">TIME REMAINING</div><div class="val" id="liveTimerVal"></div>`;
    visualDataBody.appendChild(tile);
    const valEl = tile.querySelector('#liveTimerVal');
    const updateTimer = () => {
      const m = String(Math.floor(remaining / 60)).padStart(2, '0');
      const s = String(remaining % 60).padStart(2, '0');
      valEl.textContent = `${m}:${s}`;
    };
    updateTimer();
    timerInterval = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timerInterval);
        timerInterval = null;
        valEl.textContent = '00:00 // COMPLETE';
        voice.playChime('alert');
        voice.speak('Countdown complete.');
      } else {
        updateTimer();
      }
    }, 1000);
  }
}

function appendHudLog(sender, text, isUser = false) {
  const entry = document.createElement('div');
  entry.className = `log-entry ${isUser ? 'user' : 'jarvis'}`;
  const strong = document.createElement('strong');
  strong.textContent = isUser ? 'YOU:' : 'J.A.R.V.I.S.:';
  const span = document.createElement('span');
  span.textContent = text;
  entry.appendChild(strong);
  entry.appendChild(span);
  hudChatLog.prepend(entry);
  while (hudChatLog.children.length > 20) {
    hudChatLog.removeChild(hudChatLog.lastChild);
  }
}

// Voice + Brain Integration
const voice = new VoiceController({
  onStateChange: (state) => {
    setAssistantState(state);
    if (state === 'listening' && currentMode === 'hud') {
      // Optionally keep user aware voice started; conversational turns bring back golden core
    }
  },
  onInterim: (text) => {
    userTranscriptText.textContent = text;
  },
  onFinal: (text) => {
    handleUserQuery(text);
  },
  onAudioLevel: (lvl) => {
    currentAudioLevel = lvl;
    coreRenderer.setAudioLevel(lvl);
    hudRenderer.setAudioLevel(lvl);
  },
  onVoiceSupport: (_supported, msg) => {
    coreVoiceLink.textContent = msg;
  }
});

const brain = new JarvisBrain({
  getSettings: () => settings,
  fetchSystem,
  fetchWeather
});

async function handleUserQuery(rawText) {
  const text = rawText.trim();
  if (!text) return;

  userTranscriptText.textContent = text;
  appendHudLog('YOU', text, true);
  setAssistantState('processing');

  const response = await brain.process(text);

  if (response.mode === 'hud') {
    if (currentMode !== 'hud') {
      voice.playChime('hud');
    }
    setMode('hud');
    if (response.triggerScan) hudRenderer.triggerScan();
    if (response.visualData) renderVisualData(response.visualData);
  } else {
    setMode('core');
  }

  jarvisResponseText.textContent = response.speech;
  appendHudLog('J.A.R.V.I.S.', response.speech, false);
  voice.speak(response.speech);
}

// UI Event Bindings
btnModeCore.addEventListener('click', () => {
  voice.playChime('activate');
  setMode('core');
});

btnModeHud.addEventListener('click', () => {
  voice.playChime('hud');
  setMode('hud');
  fetchSystem();
});

// Clicking the Golden Core orb starts a voice conversation
document.getElementById('coreCanvas').addEventListener('click', () => {
  setMode('core');
  voice.toggleListening();
});

micButton.addEventListener('click', () => {
  if (!voice.isListening && currentMode === 'hud') {
    // When starting a new voice conversation, transition to the yellow neural core (Image 1)
    setMode('core');
  }
  voice.toggleListening();
});

commandForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = commandInput.value.trim();
  if (!val) return;
  commandInput.value = '';
  handleUserQuery(val);
});

document.querySelectorAll('[data-prompt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    handleUserQuery(btn.dataset.prompt);
  });
});

wakeToggle.addEventListener('click', () => {
  const next = !voice.wakeEnabled;
  voice.setWakeMode(next);
  wakeToggle.classList.toggle('active', next);
  wakeToggle.textContent = next ? 'WAKE: ON' : 'WAKE: OFF';
});

btnSound.addEventListener('click', () => {
  voice.muted = !voice.muted;
  btnSound.classList.toggle('muted', voice.muted);
  if (voice.muted) window.speechSynthesis?.cancel();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT') {
    e.preventDefault();
    if (!voice.isListening) setMode('core');
    voice.toggleListening();
  }
});

window.addEventListener('resize', () => {
  coreRenderer.resize();
  hudRenderer.resize();
});

// Settings Modal
function populateVoiceOptions() {
  const voices = voice.getVoices();
  settingVoice.innerHTML = '<option value="">Auto (Preferred British Male)</option>';
  voices.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    if (v.voiceURI === settings.voiceURI) opt.selected = true;
    settingVoice.appendChild(opt);
  });
}

function applySettingsToUI() {
  hudOperatorName.textContent = `User: ${settings.operator || 'Operator'}`;
  aiEngineText.textContent = settings.apiKey ? 'CLOUD + LOCAL' : 'LOCAL NEURAL';
  voice.selectedVoiceURI = settings.voiceURI || '';
}

btnSettings.addEventListener('click', () => {
  settingOperator.value = settings.operator;
  settingCity.value = settings.city;
  settingApiKey.value = settings.apiKey;
  settingApiUrl.value = settings.apiUrl;
  settingModel.value = settings.model;
  populateVoiceOptions();
  settingsModal.hidden = false;
});

closeSettings.addEventListener('click', () => {
  settingsModal.hidden = true;
});

saveSettingsBtn.addEventListener('click', () => {
  settings = {
    operator: settingOperator.value.trim() || 'Operator',
    city: settingCity.value.trim() || 'Malibu',
    voiceURI: settingVoice.value,
    apiKey: settingApiKey.value.trim(),
    apiUrl: settingApiUrl.value.trim() || defaultSettings.apiUrl,
    model: settingModel.value.trim() || defaultSettings.model
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  applySettingsToUI();
  fetchWeather(settings.city);
  settingsModal.hidden = true;
});

if (window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = populateVoiceOptions;
}

// Boot Sequence
applySettingsToUI();
updateClock();
setInterval(updateClock, 1000);
fetchSystem();
setInterval(fetchSystem, 2500);
fetchWeather(settings.city);
setMode('core');
appendHudLog('J.A.R.V.I.S.', 'All neural systems online. How may I assist you today?', false);
