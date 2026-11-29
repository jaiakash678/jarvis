/**
 * J.A.R.V.I.S. AI Brain & Visual Data Planner
 * Decides whether a reply stays in Golden Voice Core ('core')
 * or transitions to Cyan Telemetry HUD ('hud') with structured visual data.
 */

const STORAGE_TASKS_KEY = 'jarvis_mission_tasks_v1';

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_TASKS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return [
    { id: 1, text: 'Run Mark LXXXV Arc Reactor diagnostics', done: true },
    { id: 2, text: 'Calibrate holographic telemetry HUD array', done: false },
    { id: 3, text: 'Review atmospheric satellite weather feed', done: false }
  ];
}

export function saveTasks(tasks) {
  try {
    localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // ignore
  }
}

const KNOWLEDGE_BASE = [
  {
    match: /black hole|event horizon|singularity/i,
    title: 'ASTROPHYSICS DOSSIER // BLACK HOLES',
    badge: 'KNOWLEDGE',
    speech: 'A black hole is a region of spacetime where gravity is so intense that nothing, not even light, can escape beyond the event horizon. Displaying key astrophysical metrics on your HUD.',
    summary: 'Regions of extreme spacetime curvature predicted by General Relativity, formed when massive stars undergo gravitational collapse.',
    metrics: [
      { label: 'ESCAPE VELOCITY', val: '> 299,792 km/s' },
      { label: 'BOUNDARY', val: 'Event Horizon' },
      { label: 'RADIATION', val: 'Hawking Thermal' }
    ]
  },
  {
    match: /tony stark|iron man|stark industries|arc reactor/i,
    title: 'CLASSIFIED DOSSIER // STARK INDUSTRIES',
    badge: 'ARCHIVE',
    speech: 'Tony Stark engineered the miniaturized palladium and new-element Arc Reactor, powering both Stark Tower and the Mark armor series. Visual specifications are now on screen.',
    summary: 'Clean-energy fusion-inspired power core architecture delivering gigawatt-scale output with zero thermal signature.',
    metrics: [
      { label: 'CORE OUTPUT', val: '3.2 GJ/sec' },
      { label: 'AI SYSTEM', val: 'J.A.R.V.I.S. 4.2' },
      { label: 'ARMOR STATUS', val: 'MARK LXXXV' }
    ]
  },
  {
    match: /quantum/i,
    title: 'TECH BRIEFING // QUANTUM COMPUTING',
    badge: 'COMPUTE',
    speech: 'Quantum computers harness superposition and entanglement across qubits, enabling exponential speedups for simulation, optimization, and cryptography.',
    summary: 'Non-classical computation utilizing coherent quantum states (qubits) manipulated via unitary quantum logic gates.',
    metrics: [
      { label: 'UNIT', val: 'Qubit (|0⟩ + |1⟩)' },
      { label: 'PHENOMENA', val: 'Superposition' },
      { label: 'COOLING', val: '~15 mK Cryo' }
    ]
  }
];

function safeEvaluateMath(expr) {
  const cleaned = expr
    .replace(/times|multiplied by|x/gi, '*')
    .replace(/divided by|over/gi, '/')
    .replace(/plus/gi, '+')
    .replace(/minus/gi, '-')
    .replace(/[^0-9+\-*/().%\s]/g, '')
    .trim();
  if (!cleaned || !/\d/.test(cleaned)) return null;
  try {
    const result = Function(`"use strict"; return (${cleaned})`)();
    if (typeof result === 'number' && Number.isFinite(result)) {
      return { expression: cleaned, result: Number(result.toFixed(6)) };
    }
  } catch {
    return null;
  }
  return null;
}

export class JarvisBrain {
  constructor({ getSettings, fetchSystem, fetchWeather }) {
    this.getSettings = getSettings;
    this.fetchSystem = fetchSystem;
    this.fetchWeather = fetchWeather;
  }

  async process(input) {
    const text = input.trim();
    const settings = this.getSettings();
    const operator = settings.operator || 'Operator';

    // 1. Explicit mode switches
    if (/\b(voice core|golden core|yellow mode|core mode|back to core|hide hud)\b/i.test(text)) {
      return {
        mode: 'core',
        speech: `Returning to the golden neural voice core, ${operator}. Listening whenever you are ready.`,
        visualData: null
      };
    }

    if (/\b(data hud|open hud|cyan mode|hud mode|show hud|telemetry view)\b/i.test(text)) {
      const sys = await this.fetchSystem();
      return {
        mode: 'hud',
        triggerScan: true,
        speech: `Visual telemetry HUD engaged, ${operator}. System CPU is at ${sys.cpu.average} percent and memory utilization is ${sys.memory.percent} percent.`,
        visualData: {
          type: 'metrics',
          title: 'HUD TELEMETRY OVERVIEW // LIVE',
          badge: 'ONLINE',
          summary: `All primary subsystems active on ${sys.hostname}.`,
          metrics: [
            { label: 'CPU LOAD', val: `${sys.cpu.average}%` },
            { label: 'RAM USED', val: `${sys.memory.usedGB} GB` },
            { label: 'CORES', val: `${sys.cpu.coreCount}` }
          ]
        }
      };
    }

    // 2. Optional Cloud OpenAI-Compatible Brain
    if (settings.apiKey) {
      try {
        const cloudResult = await this._queryCloudLLM(text, settings);
        if (cloudResult) return cloudResult;
      } catch (err) {
        // Fall through cleanly to local Jarvis neural engine
        console.warn('Cloud LLM fallback:', err);
      }
    }

    // 3. Weather Queries -> HUD Mode + Live Weather Update
    const weatherMatch = text.match(/weather(?:\s+(?:in|for|at))?\s*([a-zA-Z\s,.-]+)?/i);
    if (weatherMatch && /\b(weather|forecast|temperature|rain|climate)\b/i.test(text)) {
      const cityRaw = (weatherMatch[1] || settings.city || 'Malibu')
        .replace(/\b(today|tomorrow|now|please|right now)\b/gi, '')
        .trim();
      const city = cityRaw || settings.city || 'Malibu';
      const wx = await this.fetchWeather(city);
      const bars = (wx.hourlyTemps || []).slice(0, 6).map((temp, idx) => ({
        label: `+${idx * 2}h`,
        value: Math.max(0, temp + 15),
        display: `${temp}°C`
      }));
      return {
        mode: 'hud',
        weather: wx,
        speech: `Current conditions in ${wx.location}: ${wx.temperatureC} degrees Celsius and ${wx.condition.toLowerCase()}, with ${wx.humidity} percent humidity and wind at ${wx.windKmh} kilometers per hour.`,
        visualData: {
          type: 'chart',
          title: `ATMOSPHERIC TELEMETRY // ${wx.location.toUpperCase()}`,
          badge: wx.live ? 'LIVE FEED' : 'SIMULATED',
          summary: `Feels like ${wx.feelsLikeC}°C · Pressure ${wx.pressureMb} mb · Next 12-hour thermal profile:`,
          bars
        }
      };
    }

    // 4. System Diagnostics / Hardware Scan -> HUD Mode
    if (/\b(diagnostic|diagnostics|scan|cpu|ram|memory|system status|hardware|telemetry|performance)\b/i.test(text)) {
      const sys = await this.fetchSystem();
      const coreBars = (sys.cpu.cores || []).slice(0, 5).map((c, idx) => ({
        label: `CORE 0${idx + 1}`,
        value: Math.max(4, c.usage),
        display: `${c.usage}%`
      }));
      return {
        mode: 'hud',
        triggerScan: true,
        speech: `Full diagnostic sweep complete. Host ${sys.hostname} is operating normally. Average processor load is ${sys.cpu.average} percent across ${sys.cpu.coreCount} logical cores, using ${sys.memory.usedGB} of ${sys.memory.totalGB} gigabytes of memory.`,
        visualData: {
          type: 'chart',
          title: `SYSTEM DIAGNOSTIC MATRIX // ${sys.hostname.toUpperCase()}`,
          badge: 'SCAN OK',
          summary: `${sys.cpu.model} · RAM ${sys.memory.percent}% (${sys.memory.usedGB}/${sys.memory.totalGB} GB)`,
          bars: coreBars
        }
      };
    }

    // 5. Energy / Comparison Charts -> HUD Mode
    if (/\b(compare|chart|graph|energy|solar|nuclear|benchmark|analytics)\b/i.test(text)) {
      return {
        mode: 'hud',
        speech: 'Rendering comparative telemetry chart on your visual HUD. The Arc Reactor fusion index leads in output density and thermal efficiency.',
        visualData: {
          type: 'chart',
          title: 'COMPARATIVE OUTPUT MATRIX // GW/M³',
          badge: 'CHART',
          summary: 'Relative clean power density and sustained output efficiency across systems:',
          bars: [
            { label: 'ARC CORE', value: 96, display: '3.2 GW' },
            { label: 'FUSION', value: 78, display: '1.9 GW' },
            { label: 'FISSION', value: 54, display: '1.1 GW' },
            { label: 'SOLAR', value: 28, display: '0.4 GW' }
          ]
        }
      };
    }

    // 6. Mission Tasks / Checklist -> HUD Mode
    const addTaskMatch = text.match(/^(?:add|create|new)\s+(?:task|reminder|todo)[:\s]+(.+)/i);
    if (addTaskMatch) {
      const tasks = loadTasks();
      const newTask = { id: Date.now(), text: addTaskMatch[1].trim(), done: false };
      tasks.unshift(newTask);
      saveTasks(tasks);
      return {
        mode: 'hud',
        speech: `Added mission objective: ${newTask.text}. Displaying your updated task list on the HUD.`,
        visualData: {
          type: 'tasks',
          title: 'MISSION OBJECTIVES // UPDATED',
          badge: `${tasks.length} ITEMS`,
          tasks
        }
      };
    }

    if (/\b(task|tasks|todo|checklist|objectives|reminders)\b/i.test(text)) {
      const tasks = loadTasks();
      const pending = tasks.filter((t) => !t.done).length;
      return {
        mode: 'hud',
        speech: `You currently have ${pending} pending mission objectives. Displaying your task matrix now.`,
        visualData: {
          type: 'tasks',
          title: 'MISSION OBJECTIVES // CHECKLIST',
          badge: `${pending} PENDING`,
          tasks
        }
      };
    }

    // 7. Timer -> HUD Mode
    const timerMatch = text.match(/timer\s+(?:for\s+)?(\d+)\s*(second|sec|seconds|minute|min|minutes)/i);
    if (timerMatch) {
      const qty = parseInt(timerMatch[1], 10);
      const isMin = /min/i.test(timerMatch[2]);
      const seconds = Math.min(3600, qty * (isMin ? 60 : 1));
      return {
        mode: 'hud',
        speech: `Starting a ${qty} ${isMin ? 'minute' : 'second'} countdown timer on your HUD, ${operator}.`,
        visualData: {
          type: 'timer',
          title: 'CHRONO COUNTDOWN // ACTIVE',
          badge: 'RUNNING',
          durationSeconds: seconds,
          summary: `Timer initialized for ${qty} ${isMin ? 'minute(s)' : 'second(s)'}.`
        }
      };
    }

    // 8. Time & Date -> HUD Mode
    if (/\b(what time|current time|date today|what day|clock)\b/i.test(text)) {
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateStr = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      return {
        mode: 'hud',
        speech: `It is currently ${timeStr} on ${dateStr}.`,
        visualData: {
          type: 'metrics',
          title: 'CHRONO SYNC // LOCAL TIME',
          badge: 'SYNCED',
          summary: `Synchronized with host system clock.`,
          metrics: [
            { label: 'LOCAL TIME', val: timeStr },
            { label: 'DATE', val: now.toLocaleDateString() },
            { label: 'TIMEZONE', val: Intl.DateTimeFormat().resolvedOptions().timeZone }
          ]
        }
      };
    }

    // 9. Math / Calculation -> HUD Mode
    if (/^(?:calculate|compute|what is|solve)\s+/i.test(text) || /^[\d\s+\-*/().]+$/.test(text)) {
      const mathRes = safeEvaluateMath(text);
      if (mathRes) {
        return {
          mode: 'hud',
          speech: `The result of ${mathRes.expression} is ${mathRes.result}.`,
          visualData: {
            type: 'metrics',
            title: 'QUANTITATIVE COMPUTE // RESULT',
            badge: 'VERIFIED',
            summary: `Evaluated expression: ${mathRes.expression}`,
            metrics: [
              { label: 'EXPRESSION', val: mathRes.expression },
              { label: 'OUTPUT', val: String(mathRes.result) }
            ]
          }
        };
      }
    }

    // 10. Knowledge Dossiers -> HUD Mode
    for (const entry of KNOWLEDGE_BASE) {
      if (entry.match.test(text)) {
        return {
          mode: 'hud',
          speech: entry.speech,
          visualData: {
            type: 'metrics',
            title: entry.title,
            badge: entry.badge,
            summary: entry.summary,
            metrics: entry.metrics
          }
        };
      }
    }

    // 11. Conversational Greetings / Jokes / Status -> Golden Voice Core Mode!
    if (/^(hi|hello|hey|good morning|good evening|jarvis|wake up)/i.test(text)) {
      return {
        mode: 'core',
        speech: `Good day, ${operator}. Neural voice core is active and at your service. How can I help?`,
        visualData: null
      };
    }

    if (/\b(who are you|what can you do|help|capabilities)\b/i.test(text)) {
      return {
        mode: 'core',
        speech: `I am J.A.R.V.I.S., your AI voice assistant. Keep speaking with me here in the golden neural core, or ask me for weather, system diagnostics, charts, timers, calculations, or briefings to project visual telemetry on the cyan HUD.`,
        visualData: null
      };
    }

    if (/\b(joke|funny)\b/i.test(text)) {
      return {
        mode: 'core',
        speech: `I ran a diagnostic on my humor subroutines, ${operator}. They remain at ninety-nine point four percent dry British wit.`,
        visualData: null
      };
    }

    if (/\b(thank|thanks|awesome|cool|nice)\b/i.test(text)) {
      return {
        mode: 'core',
        speech: `Always a pleasure, ${operator}. Standing by for your next instruction.`,
        visualData: null
      };
    }

    // Default conversational response stays in Golden Voice Core
    return {
      mode: 'core',
      speech: `Understood, ${operator}. "${text}" has been logged. Try asking for live weather, system diagnostics, a comparative chart, a countdown timer, or configure an API key in Settings for open-ended cloud AI.`,
      visualData: null
    };
  }

  async _queryCloudLLM(userText, settings) {
    const systemPrompt = `You are J.A.R.V.I.S., Tony Stark's polite, articulate British AI assistant.
Respond ONLY with valid JSON matching this schema:
{
  "speech": "concise spoken response (1-3 sentences)",
  "mode": "core" or "hud",
  "visualData": null or {
    "type": "metrics" | "chart",
    "title": "SHORT UPPERCASE HUD TITLE",
    "badge": "TAG",
    "summary": "1 sentence context",
    "metrics": [{"label": "KEY", "val": "VALUE"}],
    "bars": [{"label": "ITEM", "value": 0-100, "display": "VAL"}]
  }
}
Use mode "core" for casual conversation/greetings, and mode "hud" with visualData whenever showing data, facts, weather, diagnostics, math, or comparisons visually.`;

    const res = await fetch(settings.apiUrl || 'https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey}`
      },
      body: JSON.stringify({
        model: settings.model || 'gpt-4o-mini',
        temperature: 0.5,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userText }
        ]
      })
    });

    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { mode: 'core', speech: content, visualData: null };
    }
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      mode: parsed.mode === 'hud' ? 'hud' : 'core',
      speech: parsed.speech || 'Telemetry updated.',
      visualData: parsed.visualData || null
    };
  }
}
