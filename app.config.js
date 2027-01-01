const fs = require('fs');
const path = require('path');
const appJson = require('./app.json');

function readLocalDotEnv() {
  const envPath = path.join(__dirname, '.env');
  const map = {};
  try {
    if (!fs.existsSync(envPath)) return map;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx > 0) {
        const k = trimmed.slice(0, idx).trim();
        const v = trimmed.slice(idx + 1).trim();
        map[k] = v;
      }
    }
  } catch {
    // ignore if .env is unreadable
  }
  return map;
}

module.exports = () => {
  const fileEnv = readLocalDotEnv();
  const pick = (...keys) => {
    for (const k of keys) {
      if (process.env[k] && String(process.env[k]).trim()) {
        return String(process.env[k]).trim();
      }
      if (fileEnv[k] && String(fileEnv[k]).trim()) {
        return String(fileEnv[k]).trim();
      }
    }
    return '';
  };

  return {
    ...appJson.expo,
    extra: {
      ...(appJson.expo.extra || {}),
      envDefaults: {
        groqKey: pick('EXPO_PUBLIC_GROQ_API_KEY', 'GROQ_API_KEY'),
        geminiKey: pick('EXPO_PUBLIC_GEMINI_API_KEY', 'GEMINI_API_KEY'),
        openrouterKey: pick('EXPO_PUBLIC_OPEN_ROUTER_API_KEY', 'OPEN_ROUTER_API_KEY'),
        serperKey: pick('EXPO_PUBLIC_SERPER_API_KEY', 'SERPER_API_KEY'),
      },
    },
  };
};
