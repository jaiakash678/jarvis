const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT) || 3456;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

let prevCpuInfo = os.cpus();

/**
 * Compute per-core and aggregate CPU utilization since the previous sample.
 */
function sampleCpuUsage() {
  const currCpuInfo = os.cpus();
  const cores = currCpuInfo.map((core, idx) => {
    const prev = prevCpuInfo[idx] || core;
    const prevTimes = prev.times;
    const currTimes = core.times;
    const prevTotal = Object.values(prevTimes).reduce((a, b) => a + b, 0);
    const currTotal = Object.values(currTimes).reduce((a, b) => a + b, 0);
    const totalDiff = Math.max(1, currTotal - prevTotal);
    const idleDiff = Math.max(0, currTimes.idle - prevTimes.idle);
    const usage = Math.min(100, Math.max(0, ((totalDiff - idleDiff) / totalDiff) * 100));
    return {
      model: core.model.trim(),
      speedMHz: core.speed,
      usage: Number(usage.toFixed(1))
    };
  });
  prevCpuInfo = currCpuInfo;
  const avg = cores.reduce((sum, c) => sum + c.usage, 0) / Math.max(1, cores.length);
  return {
    average: Number(avg.toFixed(1)),
    coreCount: cores.length,
    model: cores[0] ? cores[0].model : 'Neural Processor',
    cores: cores.slice(0, 8)
  };
}

/**
 * Gather live host system metrics using Node's built-in os module.
 */
function getSystemTelemetry() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const interfaces = os.networkInterfaces();
  let activeIp = '127.0.0.1';
  let activeIface = 'loopback';

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        activeIp = addr.address;
        activeIface = name;
        break;
      }
    }
    if (activeIp !== '127.0.0.1') break;
  }

  return {
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    uptimeSeconds: Math.floor(os.uptime()),
    cpu: sampleCpuUsage(),
    memory: {
      totalGB: Number((totalMem / 1024 ** 3).toFixed(2)),
      usedGB: Number((usedMem / 1024 ** 3).toFixed(2)),
      freeGB: Number((freeMem / 1024 ** 3).toFixed(2)),
      percent: Number(((usedMem / totalMem) * 100).toFixed(1))
    },
    network: {
      interface: activeIface,
      ip: activeIp
    },
    timestamp: Date.now()
  };
}

/**
 * Perform a simple HTTPS GET returning parsed JSON with a short timeout.
 */
function fetchJson(url, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: timeoutMs }, (res) => {
      if (res.statusCode && res.statusCode >= 400) {
        reject(new Error(`HTTP ${res.statusCode}`));
        res.resume();
        return;
      }
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });
    req.on('error', reject);
  });
}

const WMO_LABELS = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime Fog',
  51: 'Light Drizzle',
  53: 'Drizzle',
  61: 'Light Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  71: 'Light Snow',
  80: 'Rain Showers',
  95: 'Thunderstorm'
};

/**
 * Query Open-Meteo for live weather, falling back to realistic local data if offline.
 */
async function getWeather(city = 'Malibu') {
  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
    const geo = await fetchJson(geoUrl);
    if (!geo.results || geo.results.length === 0) {
      throw new Error('Location not found');
    }
    const loc = geo.results[0];
    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,surface_pressure,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&hourly=temperature_2m&forecast_days=3&timezone=auto`;
    const wx = await fetchJson(wxUrl);
    const cur = wx.current;
    return {
      live: true,
      location: `${loc.name}${loc.country ? ', ' + loc.country : ''}`,
      timezone: wx.timezone_abbreviation || 'LOCAL',
      temperatureC: Math.round(cur.temperature_2m),
      feelsLikeC: Math.round(cur.apparent_temperature),
      condition: WMO_LABELS[cur.weather_code] || 'Fair',
      humidity: Math.round(cur.relative_humidity_2m),
      windKmh: Math.round(cur.wind_speed_10m),
      pressureMb: Math.round(cur.surface_pressure),
      precipitation: cur.precipitation,
      hourlyTemps: (wx.hourly?.temperature_2m || []).slice(0, 12).map((t) => Math.round(t)),
      daily: (wx.daily?.time || []).map((date, idx) => ({
        date,
        maxC: Math.round(wx.daily.temperature_2m_max[idx]),
        minC: Math.round(wx.daily.temperature_2m_min[idx]),
        condition: WMO_LABELS[wx.daily.weather_code[idx]] || 'Clear'
      }))
    };
  } catch {
    return {
      live: false,
      location: city || 'Malibu, CA',
      timezone: 'LOCAL',
      temperatureC: 24,
      feelsLikeC: 25,
      condition: 'Clear & Fair',
      humidity: 42,
      windKmh: 12,
      pressureMb: 1015,
      precipitation: 0,
      hourlyTemps: [21, 22, 23, 24, 25, 26, 26, 25, 24, 22, 21, 20],
      daily: [
        { date: 'Today', maxC: 26, minC: 18, condition: 'Clear' },
        { date: 'Tomorrow', maxC: 27, minC: 19, condition: 'Partly Cloudy' },
        { date: 'Day +2', maxC: 25, minC: 17, condition: 'Fair' }
      ]
    };
  }
}

function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/api/system') {
    return sendJson(res, 200, getSystemTelemetry());
  }

  if (pathname === '/api/weather') {
    const city = reqUrl.searchParams.get('city') || 'Malibu';
    const data = await getWeather(city);
    return sendJson(res, 200, data);
  }

  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500);
      return res.end(err.code === 'ENOENT' ? 'Not Found' : 'Server Error');
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`J.A.R.V.I.S. server online at http://127.0.0.1:${PORT}`);
});
