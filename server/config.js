import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", ".data");
const configPath = path.join(dataDir, "config.json");

const DEFAULTS = {
  bananaBaseUrl: "https://api.147ai.cn",
  bananaApiKey: "",
  jimengAccessKey: "",
  jimengSecretKey: "",
  chatModel: "gpt-4o-mini",
  imageModel: "gemini-2.5-flash-image-preview",
  videoModel: "Seedance-2.0-fast-480p",
};

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

export function getConfig() {
  ensureDataDir();
  if (!fs.existsSync(configPath)) {
    return { ...DEFAULTS };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
    return { ...DEFAULTS, ...raw };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveConfig(partial = {}) {
  ensureDataDir();
  const current = getConfig();
  const next = { ...current };

  for (const key of Object.keys(DEFAULTS)) {
    if (partial[key] === undefined || partial[key] === null) continue;
    const value = String(partial[key]).trim();
    if (
      (key === "bananaApiKey" ||
        key === "jimengAccessKey" ||
        key === "jimengSecretKey") &&
      (value === "" || value.includes("•") || value.includes("*"))
    ) {
      continue;
    }
    next[key] = value;
  }

  fs.writeFileSync(configPath, JSON.stringify(next, null, 2), "utf8");
  return next;
}

export function hasBananaKey(config = getConfig()) {
  return Boolean(config.bananaApiKey && config.bananaApiKey.startsWith("sk-"));
}

export function hasJimengKeys(config = getConfig()) {
  return Boolean(config.jimengAccessKey && config.jimengSecretKey);
}

export function maskSecret(value = "") {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}${"•".repeat(Math.min(value.length - 8, 16))}${value.slice(-4)}`;
}

export function capabilityStatus(config = getConfig()) {
  const banana = hasBananaKey(config);
  const jimeng = hasJimengKeys(config);
  return {
    chat: banana,
    image: banana,
    video: banana || jimeng,
    bananaReady: banana,
    jimengReady: jimeng,
  };
}
