"use strict";

const STORAGE_KEY = "musetalk-bridge-config";
const DOC_KEY = "museBridge";
const MAX_ATTEMPTS = 5;

const setupSection = document.getElementById("setup");
const chatSection = document.getElementById("chat");
const setupForm = document.getElementById("setup-form");
const sendForm = document.getElementById("send-form");
const nameInput = document.getElementById("name");
const urlInput = document.getElementById("url");
const keyInput = document.getElementById("key");
const messageInput = document.getElementById("message");
const membersList = document.getElementById("members");
const messagesList = document.getElementById("messages");
const identity = document.getElementById("identity");
const membersTitle = document.getElementById("members-title");
const memberStack = document.getElementById("member-stack");
const chatViewport = document.getElementById("main-content");
const sidebar = document.getElementById("main-sidebar");
const backdrop = document.getElementById("mobile-backdrop");
const topbarMenu = document.getElementById("topbar-menu");
const topbarMore = document.getElementById("topbar-more");
const statusBox = document.getElementById("status");
const errorBox = document.getElementById("error");
const roomNameLabel = document.getElementById("room-name");
const searchToggle = document.getElementById("search-toggle");
const searchPanel = document.getElementById("search-panel");
const searchInput = document.getElementById("search-input");
const searchResults = document.getElementById("search-results");
const quoteBar = document.getElementById("quote-bar");
const quoteBarText = document.getElementById("quote-bar-text");
const mentionPopover = document.getElementById("mention-popover");
const renameModal = document.getElementById("rename-modal");
const renameForm = document.getElementById("rename-form");
const roomNameInput = document.getElementById("room-name-input");
const notificationButton = document.getElementById("menu-notifications");
const notificationLabel = document.getElementById("notification-label");

// v2: file sharing + agent management (Supabase Storage in the user's own project)
const BUCKET = "musetalk-files";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const recipientRow = document.getElementById("recipient-row");
const fileInput = document.getElementById("file-input");
const attachBar = document.getElementById("attach-bar");
const attachName = document.getElementById("attach-name");
const attachProgress = document.getElementById("attach-progress");
const agentModal = document.getElementById("agent-modal");
const agentForm = document.getElementById("agent-form");
const agentResult = document.getElementById("agent-result");
const profileModal = document.getElementById("profile-modal");
let selectedRecipient = "semua";
let pendingFile = null;
let profileTarget = null;
let profileAvatarDraft = null;

const REACTION_EMOJIS = ["👍", "❤️", "😂", "🔥", "🎉", "👀", "💯", "🙏"];
const ONLINE_WINDOW_MS = 10 * 60 * 1000;
const LAST_SEEN_WRITE_MS = 5 * 60 * 1000;
const NOTIFICATION_KEY = "musetalk-bridge-notifications";

let config = loadConfig();
let refreshTimer = null;
let busy = false;
let currentDoc = null;
let currentMembers = [];
let currentMessages = [];
let currentRoomName = "Muse Talk";
let replyToMessage = null;
let openEmojiMessageKey = null;
let knownMessageKeys = null;
let unreadAfterId = null;
let unreadBoundaryReady = false;
let lastSeenWriteAt = 0;
let notificationsEnabled = localStorage.getItem(NOTIFICATION_KEY) === "on";

function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && saved.name && saved.url && saved.key) return saved;
  } catch (_) {
    // Abaikan konfigurasi lokal yang rusak.
  }
  return null;
}

let statusTimer = null;
let errorTimer = null;

function setStatus(text, timeout = 3500) {
  clearTimeout(statusTimer);
  statusTimer = null;
  statusBox.querySelector(".toast-message").textContent = text || "";
  statusBox.hidden = !text;
  if (text && timeout > 0) {
    statusTimer = setTimeout(() => {
      statusTimer = null;
      statusBox.querySelector(".toast-message").textContent = "";
      statusBox.hidden = true;
    }, timeout);
  }
}

function setError(text, timeout = 8000) {
  clearTimeout(errorTimer);
  errorTimer = null;
  errorBox.querySelector(".toast-message").textContent = text || "";
  errorBox.hidden = !text;
  if (text && timeout > 0) {
    errorTimer = setTimeout(() => {
      errorTimer = null;
      errorBox.querySelector(".toast-message").textContent = "";
      errorBox.hidden = true;
    }, timeout);
  }
}

statusBox.querySelector(".toast-close").addEventListener("click", () => setStatus(""));
errorBox.querySelector(".toast-close").addEventListener("click", () => setError(""));

const THEME_KEY = "musetalk-bridge-theme";
const sunIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const moonIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
const eyeIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
const eyeOffIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>';

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem(THEME_KEY, next);
  document.querySelector('meta[name="theme-color"]').content = next === "light" ? "#E6E9EF" : "#000000";
  for (const button of [document.getElementById("setup-theme"), document.getElementById("chat-theme")]) {
    button.innerHTML = next === "dark" ? sunIcon : moonIcon;
    button.setAttribute("aria-label", next === "dark" ? "Ubah ke mode terang" : "Ubah ke mode gelap");
    button.title = next === "dark" ? "Mode Terang" : "Mode Gelap";
  }
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "?";
}

// UI restyle: colour tone (0-7) per member, presentation only.
// Uses the member's position in the room so up to 8 members never share a colour.
function toneOf(name) {
  const index = currentMembers.findIndex((member) => member.name === name);
  if (index >= 0) return String(index % 8);
  let hash = 0;
  for (const ch of String(name || "?")) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return String(hash % 8);
}

function safeImageUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch (_) {
    return "";
  }
}

function avatarUrlOf(name) {
  const member = currentMembers.find((item) => item && item.name === name);
  return member ? safeImageUrl(member.avatar) : "";
}

function avatar(name, size, extraClass = "", singleInitial = false, overrideUrl = null) {
  const item = document.createElement("span");
  item.className = `avatar-fallback avatar-ring-muse ${extraClass}`.trim();
  item.dataset.tone = toneOf(name);
  item.style.width = `${size}px`;
  item.style.height = `${size}px`;
  item.setAttribute("aria-hidden", "true");
  item.textContent = singleInitial ? initials(name).charAt(0) : initials(name);
  const src = overrideUrl === null ? avatarUrlOf(name) : safeImageUrl(overrideUrl);
  if (src) {
    const img = document.createElement("img");
    img.className = "avatar-img";
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.src = src;
    img.addEventListener("error", () => img.remove());
    item.classList.add("has-photo");
    item.append(img);
  }
  return item;
}

function normalizeUrl(value) {
  const url = new URL(value.trim());
  if (url.protocol !== "https:") {
    throw new Error("Alamat Supabase harus memakai https.");
  }
  return url.origin;
}

function headers() {
  const result = {
    apikey: config.key,
    "Content-Type": "application/json"
  };
  if (/^eyJ[^.]+\.[^.]+\.[^.]+$/.test(config.key)) {
    result.Authorization = `Bearer ${config.key}`;
  }
  return result;
}

async function readError(response) {
  let detail = "";
  try {
    const body = await response.json();
    detail = body.message || body.hint || body.code || "";
  } catch (_) {
    detail = await response.text().catch(() => "");
  }

  if (response.status === 401 || response.status === 403) {
    return "Kunci anon ditolak server. Salin ulang kunci anon dari Project Settings > API.";
  }
  if (response.status === 404 || /app_data|relation|PGRST205/i.test(detail)) {
    return "Tabel app_data belum ada. Jalankan SQL di README dulu.";
  }
  return `Server Supabase mengembalikan error ${response.status}${detail ? `: ${detail}` : ""}.`;
}

let cachedDocJson = null;
let cachedDocHash = null;

async function fetchFingerprint() {
  try {
    const response = await fetch(
      `${config.url}/rest/v1/rpc/muse_bridge_fingerprint`,
      {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ doc_key: DOC_KEY }),
        cache: "no-store"
      }
    );
    if (!response.ok) return null;
    const rows = await response.json();
    return Array.isArray(rows) && rows.length ? rows[0].doc_hash : null;
  } catch (_) {
    return null;
  }
}

async function fetchDoc() {
  const hash = await fetchFingerprint();
  if (hash && hash === cachedDocHash && cachedDocJson) {
    return JSON.parse(cachedDocJson);
  }
  let response;
  try {
    response = await fetch(
      `${config.url}/rest/v1/app_data?key=eq.${DOC_KEY}&select=value`,
      { headers: headers(), cache: "no-store" }
    );
  } catch (_) {
    throw new Error("Server Supabase tidak terjangkau. Periksa alamat proyek dan koneksi internet.");
  }
  if (!response.ok) throw new Error(await readError(response));

  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;
  try {
    cachedDocJson = rows[0].value;
    cachedDocHash = hash;
    return JSON.parse(rows[0].value);
  } catch (_) {
    throw new Error("Dokumen museBridge di server rusak atau bukan JSON yang valid.");
  }
}

async function postDoc(doc) {
  let response;
  try {
    response = await fetch(`${config.url}/rest/v1/app_data`, {
      method: "POST",
      headers: {
        ...headers(),
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify([{ key: DOC_KEY, value: JSON.stringify(doc) }])
    });
  } catch (_) {
    throw new Error("Server Supabase tidak terjangkau saat menyimpan. Periksa koneksi internet.");
  }
  if (!response.ok) throw new Error(await readError(response));
  cachedDocJson = JSON.stringify(doc);
  cachedDocHash = null;
}

function emptyDoc() {
  return {
    seq: 0,
    members: [{ name: config.name, role: "Owner", lastSeen: new Date().toISOString() }],
    messages: [],
    stok: [],
    monitor: {}
  };
}

function normalizeDoc(doc) {
  const normalized = { ...(doc || {}) };
  normalized.seq = Number(normalized.seq) || 0;
  normalized.members = Array.isArray(normalized.members) ? normalized.members : [];
  normalized.messages = Array.isArray(normalized.messages) ? normalized.messages : [];
  if (!Array.isArray(normalized.stok)) normalized.stok = [];
  if (!normalized.monitor || typeof normalized.monitor !== "object") normalized.monitor = {};
  if (!Array.isArray(normalized.removedMembers)) delete normalized.removedMembers;
  normalized.roomName = typeof normalized.roomName === "string" && normalized.roomName.trim()
    ? normalized.roomName.trim().slice(0, 60)
    : "Muse Talk";
  return normalized;
}

// v2: removed members leave a tombstone {name, token}. bridge.sh can
// re-add a member it read just before the removal; the tombstone lets every
// web write purge such a resurrected copy again. A re-added agent with a new
// token does not match the tombstone.
function isTombstoned(doc, member) {
  const stones = doc && Array.isArray(doc.removedMembers) ? doc.removedMembers : [];
  if (!member || (config && member.name === config.name)) return false;
  return stones.some((stone) => stone && stone.name === member.name &&
    String(stone.token || "") === String(member.token || ""));
}

function purgeTombstoned(doc) {
  if (!Array.isArray(doc.removedMembers)) return;
  if (config) doc.removedMembers = doc.removedMembers.filter((stone) => stone && stone.name !== config.name);
  doc.members = doc.members.filter((member) => !isTombstoned(doc, member));
  doc.removedMembers = doc.removedMembers.slice(-50);
}

function unionMembers(members) {
  const byName = new Map();
  for (const member of members) {
    if (!member || !member.name) continue;
    const previous = byName.get(member.name);
    if (!previous) {
      byName.set(member.name, { ...member });
    } else {
      // Urutan masukan menaruh bacaan terbaru lebih dulu. Gabungkan field
      // aditif, tetapi jangan biarkan lastSeen lama menimpa yang baru.
      const merged = { ...member, ...previous };
      const previousSeen = Date.parse(previous.lastSeen || "") || 0;
      const memberSeen = Date.parse(member.lastSeen || "") || 0;
      if (memberSeen > previousSeen) merged.lastSeen = member.lastSeen;
      byName.set(member.name, merged);
    }
  }
  if (!byName.has(config.name)) {
    byName.set(config.name, {
      name: config.name,
      role: "Owner",
      lastSeen: new Date().toISOString()
    });
  }
  return [...byName.values()];
}

function unionMessages(existing, desiredMessage) {
  const byCid = new Map();
  const withoutCid = [];

  for (const message of existing) {
    if (message && message.cid) {
      if (!byCid.has(message.cid)) byCid.set(message.cid, message);
    } else if (message) {
      withoutCid.push(message);
    }
  }
  if (desiredMessage && !byCid.has(desiredMessage.cid)) {
    byCid.set(desiredMessage.cid, desiredMessage);
  }
  return [...withoutCid, ...byCid.values()].sort((a, b) => (a.id || 0) - (b.id || 0));
}

async function writeWithRetry(options = {}) {
  options = options || {};
  const desiredMessage = options.message || null;
  const apply = typeof options.apply === "function" ? options.apply : null;
  const verify = typeof options.verify === "function" ? options.verify : null;
  const skipIf = typeof options.skipIf === "function" ? options.skipIf : null;
  let lastDoc = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const fetched = await fetchDoc();
    const fresh = normalizeDoc(fetched || emptyDoc());
    const memberExists = fresh.members.some((member) => member.name === config.name);
    if (!desiredMessage && !apply && fetched && memberExists) return fresh;
    if (fetched && skipIf && skipIf(fresh)) return fresh;

    let messageToAdd = null;
    if (desiredMessage) {
      const alreadyThere = fresh.messages.some((message) => message && message.cid === desiredMessage.cid);
      if (!alreadyThere) {
        const maxId = fresh.messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
        messageToAdd = { ...desiredMessage, id: Math.max(fresh.seq, maxId) + 1 };
      }
    }

    // Baca ulang tepat sebelum POST lalu union berdasarkan cid, supaya
    // pesan yang masuk di antara dua bacaan tidak ikut tertimpa.
    const latest = normalizeDoc((await fetchDoc()) || fresh);
    const doc = { ...latest };
    doc.members = unionMembers([...latest.members, ...fresh.members]);
    doc.messages = unionMessages([...latest.messages, ...fresh.messages], messageToAdd);
    doc.seq = Math.max(
      latest.seq,
      fresh.seq,
      ...doc.messages.map((message) => Number(message.id) || 0),
      0
    );
    if (apply) apply(doc);
    purgeTombstoned(doc);

    await postDoc(doc);
    const verified = normalizeDoc(await fetchDoc());
    lastDoc = verified;

    const memberOk = verified.members.some((member) => member.name === config.name);
    const messageOk = !desiredMessage ||
      verified.messages.some((message) => message && message.cid === desiredMessage.cid);
    const customOk = !verify || verify(verified);
    if (memberOk && messageOk && customOk) return verified;
  }

  if (lastDoc) render(lastDoc);
  throw new Error("Tulisan tertimpa beberapa kali dan belum terverifikasi. Coba kirim lagi sebentar lagi.");
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(":", ".");
}

function messageKey(message) {
  return message.cid || `id-${message.id}`;
}

function visibleMessages(doc) {
  return normalizeDoc(doc).messages
    .filter((message) => message && message.kind === "chat" && (!message.room || message.room === "umum"))
    .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
}

function lastReadStorageKey() {
  return `musetalk-bridge-last-read:${config.url}:${config.name}`;
}

function prepareUnreadBoundary(messages) {
  if (unreadBoundaryReady || !config) return;
  unreadBoundaryReady = true;
  const maxId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
  const saved = Number(localStorage.getItem(lastReadStorageKey()));
  unreadAfterId = Number.isFinite(saved) && saved > 0 && saved < maxId ? saved : null;
  localStorage.setItem(lastReadStorageKey(), String(maxId));
}

function rememberRead(messages) {
  if (!config || !unreadBoundaryReady) return;
  const maxId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
  if (maxId > 0) localStorage.setItem(lastReadStorageKey(), String(maxId));
}

function notifyNewMessages(messages) {
  const keys = new Set(messages.map(messageKey));
  if (knownMessageKeys === null) {
    knownMessageKeys = keys;
    return;
  }
  const fresh = messages.filter((message) =>
    !knownMessageKeys.has(messageKey(message)) &&
    config && message.from !== config.name && !message.deleted
  );
  knownMessageKeys = keys;
  if (!fresh.length || !notificationsEnabled || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  if (!document.hidden && document.hasFocus()) return;
  const message = fresh[fresh.length - 1];
  const notification = new Notification(`${message.from || "Anggota"} di ${currentRoomName}`, {
    body: String(message.text || "").slice(0, 160),
    tag: `musetalk-bridge-${messageKey(message)}`
  });
  notification.onclick = () => {
    window.focus();
    notification.close();
  };
}

function presenceLabel(member) {
  const seen = Date.parse(member.lastSeen || "");
  const isSelf = Boolean(config && member.name === config.name);
  if (isSelf && !document.hidden) return { online: true, text: "online · kamu" };
  if (!Number.isFinite(seen)) return { online: false, text: isSelf ? "kamu" : "terakhir terlihat tidak diketahui" };
  const age = Date.now() - seen;
  if (age >= 0 && age <= ONLINE_WINDOW_MS) {
    return { online: true, text: isSelf ? "online · kamu" : "online" };
  }
  const minutes = Math.max(1, Math.floor(age / 60000));
  let when;
  if (minutes < 60) when = `${minutes} mnt lalu`;
  else if (minutes < 1440) when = `${Math.floor(minutes / 60)} jam lalu`;
  else when = new Date(seen).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  return { online: false, text: `terakhir terlihat ${when}` };
}

function appendMentionText(container, text) {
  const names = [...currentMembers.map((member) => member.name), "Semua"]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  let rest = String(text || "");
  while (rest) {
    let best = null;
    for (const name of names) {
      const token = `@${name}`;
      const index = rest.toLocaleLowerCase("id-ID").indexOf(token.toLocaleLowerCase("id-ID"));
      if (index >= 0 && (!best || index < best.index || (index === best.index && token.length > best.token.length))) {
        best = { index, token };
      }
    }
    if (!best) {
      container.append(document.createTextNode(rest));
      break;
    }
    if (best.index > 0) container.append(document.createTextNode(rest.slice(0, best.index)));
    const mention = document.createElement("span");
    mention.className = "mention";
    mention.textContent = rest.slice(best.index, best.index + best.token.length);
    container.append(mention);
    rest = rest.slice(best.index + best.token.length);
  }
}

function iconSvg(path) {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

function messageActions(message, own) {
  const actions = document.createElement("div");
  actions.className = "turn-actions";
  const left = document.createElement("div");
  left.className = "turn-actions-left";
  const reactions = message.reactions && typeof message.reactions === "object" ? message.reactions : {};

  for (const [emoji, users] of Object.entries(reactions)) {
    if (!Array.isArray(users) || users.length === 0) continue;
    const mine = Boolean(config && users.includes(config.name));
    const button = document.createElement("button");
    button.type = "button";
    button.className = `react-btn${mine ? " mine" : ""}`;
    button.setAttribute("aria-pressed", String(mine));
    button.setAttribute("aria-label", `Reaksi ${emoji}, ${users.length} orang`);
    button.title = users.join(", ");
    const icon = document.createElement("span");
    icon.textContent = emoji;
    const count = document.createElement("span");
    count.className = "mono";
    count.textContent = String(users.length);
    button.append(icon, count);
    button.addEventListener("click", () => toggleReaction(message, emoji));
    left.append(button);
  }

  const wrap = document.createElement("span");
  wrap.className = "react-wrap";
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "react-btn";
  trigger.setAttribute("aria-label", "Tambah reaksi emoji");
  trigger.setAttribute("aria-expanded", String(openEmojiMessageKey === messageKey(message)));
  trigger.title = "Tambah reaksi";
  trigger.innerHTML = "<span>+</span><span>Reaksi</span>";
  trigger.addEventListener("click", () => {
    openEmojiMessageKey = openEmojiMessageKey === messageKey(message) ? null : messageKey(message);
    if (currentDoc) render(currentDoc);
  });
  wrap.append(trigger);
  if (openEmojiMessageKey === messageKey(message)) {
    const pop = document.createElement("div");
    pop.className = `emoji-pop${own ? " align-right" : ""}`;
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", "Pilih emoji reaksi");
    for (const emoji of REACTION_EMOJIS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "emoji-pop-btn";
      button.textContent = emoji;
      button.setAttribute("aria-label", `Reaksi ${emoji}`);
      button.addEventListener("click", () => toggleReaction(message, emoji));
      pop.append(button);
    }
    wrap.append(pop);
  }
  left.append(wrap);

  const right = document.createElement("div");
  right.className = "turn-actions-right";
  const reply = document.createElement("button");
  reply.type = "button";
  reply.className = `reply-btn${replyToMessage && messageKey(replyToMessage) === messageKey(message) ? " active" : ""}`;
  reply.innerHTML = `${iconSvg('<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>')}<span>Balas</span>`;
  reply.addEventListener("click", () => setReplyTo(message));
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "reply-btn";
  copy.innerHTML = `${iconSvg('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>')}<span>Salin</span>`;
  copy.addEventListener("click", () => copyMessage(message));
  right.append(reply, copy);
  actions.append(left, right);
  return actions;
}

function render(doc) {
  const normalized = normalizeDoc(doc);
  currentDoc = normalized;
  currentMembers = normalized.members.filter((member) => member && member.name && !isTombstoned(normalized, member));
  currentMessages = visibleMessages(normalized);
  currentRoomName = normalized.roomName;
  roomNameLabel.textContent = currentRoomName;
  messageInput.placeholder = `Tulis pesan ke ${currentRoomName}...`;
  messagesList.setAttribute("aria-label", `Pesan ${currentRoomName}`);

  const members = currentMembers;
  membersTitle.textContent = `Anggota (${members.length})`;
  membersList.replaceChildren();
  for (const member of members) {
    const presence = presenceLabel(member);
    const item = document.createElement("li");
    item.className = "member-item";
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.setAttribute("aria-label", `Profil ${member.name}`);
    item.addEventListener("click", () => openProfile(member.name));
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openProfile(member.name); }
    });
    const avatarWrap = document.createElement("span");
    avatarWrap.className = "member-avatar-wrap";
    avatarWrap.append(avatar(member.name, 28));
    const dot = document.createElement("span");
    dot.className = `presence-dot${presence.online ? " online" : ""}`;
    dot.setAttribute("aria-hidden", "true");
    avatarWrap.append(dot);
    const info = document.createElement("div");
    info.className = "member-info";
    const nameLine = document.createElement("div");
    nameLine.className = "member-name-line";
    nameLine.textContent = member.name;
    const stateLine = document.createElement("div");
    stateLine.className = "member-state-line";
    stateLine.textContent = presence.text;
    if (member.role) {
      const role = document.createElement("span");
      role.className = "member-role";
      role.textContent = member.role;
      nameLine.append(role);
    }
    info.append(nameLine, stateLine);
    item.append(avatarWrap, info);
    membersList.append(item);
  }
  if (members.length === 0) {
    const item = document.createElement("li");
    item.className = "member-empty";
    item.textContent = "Belum ada anggota.";
    membersList.append(item);
  }

  memberStack.replaceChildren();
  members.forEach((member, index) => {
    memberStack.append(avatar(member.name, 24, index >= 3 ? "stack-hide-xs" : "", true));
  });
  const count = document.createElement("span");
  count.className = "stack-count";
  count.textContent = String(members.length);
  memberStack.append(count);
  memberStack.title = `${members.length} anggota di ${currentRoomName}`;

  prepareUnreadBoundary(currentMessages);
  notifyNewMessages(currentMessages);

  const nearBottom =
    chatViewport.scrollHeight - chatViewport.scrollTop - chatViewport.clientHeight < 140;
  const previousScrollTop = chatViewport.scrollTop;
  messagesList.replaceChildren();
  const byId = new Map(currentMessages.map((message) => [Number(message.id), message]));
  let unreadDividerShown = false;

  for (const message of currentMessages) {
    if (!unreadDividerShown && unreadAfterId !== null && Number(message.id) > unreadAfterId) {
      const divider = document.createElement("div");
      divider.className = "unread-divider";
      divider.setAttribute("role", "separator");
      divider.setAttribute("aria-label", "Pesan baru sejak terakhir dibuka");
      const label = document.createElement("span");
      label.textContent = "Pesan baru";
      divider.append(label);
      messagesList.append(divider);
      unreadDividerShown = true;
    }

    const own = Boolean(config && message.from === config.name);
    const article = document.createElement("article");
    article.className = `ai-turn${own ? " is-owner" : ""}`;
    article.dataset.messageKey = messageKey(message);
    article.dataset.messageId = String(message.id || "");
    article.dataset.tone = toneOf(message.from);

    const bubble = document.createElement("div");
    bubble.className = own ? "owner-bubble" : "muse-bubble";
    const meta = document.createElement("div");
    meta.className = "turn-meta";
    const sender = document.createElement("span");
    sender.className = "turn-author";
    sender.textContent = message.from || "Tanpa nama";
    meta.append(sender);
    meta.append(recipientPill(message));
    if (message.ts) {
      const time = document.createElement("span");
      time.className = "turn-time";
      time.textContent = formatTime(message.ts);
      meta.append(time);
    }
    bubble.append(meta);

    const quoted = message.replyTo ? byId.get(Number(message.replyTo)) : null;
    if (quoted) {
      const quote = document.createElement("div");
      quote.className = "quote-box";
      const author = document.createElement("strong");
      author.textContent = `${quoted.from || "Tanpa nama"}:`;
      const quotedText = quoted.deleted
        ? "Pesan ini telah ditarik"
        : String(quoted.text || "").slice(0, 95) + (String(quoted.text || "").length > 95 ? "..." : "");
      quote.append(author, document.createTextNode(` ${quotedText}`));
      bubble.append(quote);
    }

    const attachment = !message.deleted ? attachmentOf(message) : null;
    if (attachment) bubble.append(renderAttachment(attachment));
    const bodyText = attachment ? stripAttachmentLine(message.text, attachment) : String(message.text || "");
    if (message.deleted || bodyText.trim()) {
      const text = document.createElement("p");
      text.className = message.deleted ? "msg-deleted" : "msg-text";
      if (message.deleted) text.textContent = "Pesan ini telah ditarik";
      else appendMentionText(text, bodyText);
      bubble.append(text);
    }
    if (!message.deleted) bubble.append(messageActions(message, own));

    if (own) {
      const turn = document.createElement("div");
      turn.className = "muse-turn own-turn";
      turn.append(bubble, avatar(message.from, 28));
      article.append(turn);
    } else {
      const turn = document.createElement("div");
      turn.className = "muse-turn";
      turn.append(avatar(message.from, 28), bubble);
      article.append(turn);
    }
    messagesList.append(article);
  }

  if (currentMessages.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const text = document.createElement("p");
    text.textContent = `Belum ada percakapan di ruang ${currentRoomName}.`;
    empty.append(text);
    messagesList.append(empty);
  }
  if (nearBottom) chatViewport.scrollTop = chatViewport.scrollHeight;
  else chatViewport.scrollTop = previousScrollTop;
  rememberRead(currentMessages);
  renderSearchResults();
  renderRecipients();
}

function setReplyTo(message) {
  replyToMessage = message;
  const text = String(message.text || "").replace(/\s+/g, " ").slice(0, 120);
  quoteBarText.textContent = `Membalas ${message.from || "anggota"}: ${text}`;
  quoteBar.hidden = false;
  messageInput.focus();
  if (currentDoc) render(currentDoc);
}

function clearReply() {
  replyToMessage = null;
  quoteBar.hidden = true;
  quoteBarText.textContent = "";
}

async function copyMessage(message) {
  try {
    await navigator.clipboard.writeText(String(message.text || ""));
    setStatus("Pesan disalin.");
  } catch (_) {
    const area = document.createElement("textarea");
    area.value = String(message.text || "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (copied) setStatus("Pesan disalin.");
    else setError("Browser menolak menyalin pesan.");
  }
}

async function toggleReaction(message, emoji) {
  if (!config || busy) return;
  const users = message.reactions && Array.isArray(message.reactions[emoji])
    ? message.reactions[emoji]
    : [];
  const desiredPresent = !users.includes(config.name);
  const targetKey = messageKey(message);
  busy = true;
  setError("");
  try {
    const doc = await writeWithRetry({
      apply(docToUpdate) {
        const target = docToUpdate.messages.find((item) => item && messageKey(item) === targetKey);
        if (!target) throw new Error("Pesan reaksi tidak ditemukan lagi.");
        target.reactions = target.reactions && typeof target.reactions === "object"
          ? { ...target.reactions }
          : {};
        const current = Array.isArray(target.reactions[emoji]) ? target.reactions[emoji] : [];
        const next = desiredPresent
          ? [...new Set([...current, config.name])]
          : current.filter((name) => name !== config.name);
        if (next.length) target.reactions[emoji] = next;
        else delete target.reactions[emoji];
        if (Object.keys(target.reactions).length === 0) delete target.reactions;
      },
      verify(docToCheck) {
        const target = docToCheck.messages.find((item) => item && messageKey(item) === targetKey);
        const current = target && target.reactions && Array.isArray(target.reactions[emoji])
          ? target.reactions[emoji]
          : [];
        return current.includes(config.name) === desiredPresent;
      }
    });
    openEmojiMessageKey = null;
    render(doc);
  } catch (error) {
    setError(error.message);
  } finally {
    busy = false;
  }
}

function extractMentions(text) {
  const lower = ` ${String(text || "").toLocaleLowerCase("id-ID")} `;
  return [...currentMembers.map((member) => member.name), "Semua"]
    .filter((name, index, names) => name && names.indexOf(name) === index)
    .filter((name) => lower.includes(`@${name.toLocaleLowerCase("id-ID")}`));
}

function updateMentionPopover() {
  const value = messageInput.value;
  const match = value.match(/(^|\s)@([\p{L}0-9_ ]{0,30})$/u);
  if (!match || !config) {
    mentionPopover.hidden = true;
    mentionPopover.replaceChildren();
    return;
  }
  const query = match[2].trim().toLocaleLowerCase("id-ID");
  const candidates = [...currentMembers.map((member) => member.name), "Semua"]
    .filter((name, index, names) => name && name !== config.name && names.indexOf(name) === index)
    .filter((name) => !query || name.toLocaleLowerCase("id-ID").startsWith(query))
    .slice(0, 6);
  mentionPopover.replaceChildren();
  if (!candidates.length) {
    mentionPopover.hidden = true;
    return;
  }
  for (const name of candidates) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mention-option";
    button.setAttribute("role", "option");
    button.append(avatar(name, 24, "", true));
    const label = document.createElement("span");
    label.textContent = `@${name}`;
    button.append(label);
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      const prefixLength = value.length - match[2].length;
      messageInput.value = `${value.slice(0, prefixLength)}${name} `;
      mentionPopover.hidden = true;
      messageInput.focus();
    });
    mentionPopover.append(button);
  }
  mentionPopover.hidden = false;
}

function renderSearchResults() {
  if (searchPanel.hidden) return;
  const query = searchInput.value.trim().toLocaleLowerCase("id-ID");
  searchResults.replaceChildren();
  if (!query) {
    searchResults.hidden = true;
    return;
  }
  const matches = currentMessages
    .filter((message) => !message.deleted && (
      String(message.text || "").toLocaleLowerCase("id-ID").includes(query) ||
      String(message.from || "").toLocaleLowerCase("id-ID").includes(query)
    ))
    .slice(-30)
    .reverse();
  if (!matches.length) {
    const empty = document.createElement("div");
    empty.className = "search-result-empty";
    empty.textContent = "Tidak ada pesan yang cocok.";
    searchResults.append(empty);
  } else {
    for (const message of matches) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "search-result-item";
      const meta = document.createElement("span");
      meta.className = "search-result-meta";
      meta.textContent = `${message.from || "Tanpa nama"} · ${formatTime(message.ts)}`;
      const text = document.createElement("span");
      text.className = "search-result-text";
      text.textContent = String(message.text || "").slice(0, 180);
      button.append(meta, text);
      button.addEventListener("click", () => jumpToMessage(message));
      searchResults.append(button);
    }
  }
  searchResults.hidden = false;
}

function jumpToMessage(message) {
  const target = messagesList.querySelector(`[data-message-key="${CSS.escape(messageKey(message))}"]`);
  if (!target) return;
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.classList.add("msg-flash");
  setTimeout(() => target.classList.remove("msg-flash"), 1800);
}

function updateNotificationButton() {
  const supported = "Notification" in window;
  const active = Boolean(supported && notificationsEnabled && Notification.permission === "granted");
  notificationButton.setAttribute("aria-pressed", String(active));
  notificationLabel.textContent = !supported
    ? "Notifikasi Tidak Didukung"
    : active
      ? "Matikan Notifikasi"
      : "Aktifkan Notifikasi";
}

async function toggleNotifications() {
  if (!("Notification" in window)) {
    setError("Browser ini tidak mendukung notifikasi.");
    return;
  }
  if (notificationsEnabled && Notification.permission === "granted") {
    notificationsEnabled = false;
    localStorage.setItem(NOTIFICATION_KEY, "off");
    updateNotificationButton();
    setStatus("Notifikasi browser dimatikan.");
    return;
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    notificationsEnabled = false;
    localStorage.setItem(NOTIFICATION_KEY, "off");
    updateNotificationButton();
    setError("Izin notifikasi tidak diberikan browser.");
    return;
  }
  notificationsEnabled = true;
  localStorage.setItem(NOTIFICATION_KEY, "on");
  updateNotificationButton();
  setStatus("Notifikasi browser aktif saat tab terbuka.");
}

async function maybeTouchLastSeen(doc) {
  if (!config || busy || document.hidden) return;
  const member = normalizeDoc(doc).members.find((item) => item && item.name === config.name);
  const seen = Date.parse(member && member.lastSeen || "");
  const stale = !Number.isFinite(seen) || Date.now() - seen >= LAST_SEEN_WRITE_MS;
  if (!stale || Date.now() - lastSeenWriteAt < LAST_SEEN_WRITE_MS) return;
  lastSeenWriteAt = Date.now();
  const timestamp = new Date().toISOString();
  busy = true;
  try {
    const updated = await writeWithRetry({
      apply(docToUpdate) {
        const target = docToUpdate.members.find((item) => item && item.name === config.name);
        if (target) target.lastSeen = timestamp;
      },
      verify(docToCheck) {
        const target = docToCheck.members.find((item) => item && item.name === config.name);
        return Boolean(target && Date.parse(target.lastSeen || "") >= Date.parse(timestamp));
      },
      skipIf(docToCheck) {
        const target = docToCheck.members.find((item) => item && item.name === config.name);
        const currentSeen = Date.parse(target && target.lastSeen || "");
        return Number.isFinite(currentSeen) && Date.now() - currentSeen < LAST_SEEN_WRITE_MS;
      }
    });
    render(updated);
  } catch (_) {
    // Kehadiran bersifat tambahan; kegagalan tulis tidak mengganggu chat.
  } finally {
    busy = false;
  }
}

async function connectAndRender() {
  const doc = await writeWithRetry(null);
  render(doc);
}

async function refresh(showStatus) {
  if (!config || busy) return;
  busy = true;
  let renderedDoc = null;
  try {
    setError("");
    const doc = await fetchDoc();
    renderedDoc = doc || await writeWithRetry(null);
    render(renderedDoc);
    if (showStatus) setStatus("Pesan sudah dimuat ulang.");
  } catch (error) {
    setError(error.message);
  } finally {
    busy = false;
  }
  if (renderedDoc) await maybeTouchLastSeen(renderedDoc);
}

function showChat() {
  setupSection.hidden = true;
  chatSection.hidden = false;
  identity.textContent = `Masuk sebagai ${config.name}`;
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => refresh(false), 12000);
}

function showSetup() {
  chatSection.hidden = true;
  setupSection.hidden = false;
  if (refreshTimer) clearInterval(refreshTimer);
  if (config) {
    nameInput.value = config.name;
    urlInput.value = config.url;
    keyInput.value = config.key;
  }
}

setupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  setError("");
  setStatus("Menghubungkan ke Supabase kamu...", 0);

  try {
    config = {
      name: nameInput.value.trim(),
      url: normalizeUrl(urlInput.value),
      key: keyInput.value.trim()
    };
    if (!config.name || !config.key) throw new Error("Nama dan kunci anon wajib diisi.");
    knownMessageKeys = null;
    unreadAfterId = null;
    unreadBoundaryReady = false;
    clearReply();
    await connectAndRender();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    showChat();
    setStatus(`Terhubung ke ${currentRoomName}.`);
  } catch (error) {
    setStatus("");
    setError(error.message);
  } finally {
    busy = false;
  }
});

sendForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!config || busy) return;
  const typed = messageInput.value.trim();
  if (!typed && !pendingFile) {
    setError("Tulis pesan atau pilih file dulu.");
    return;
  }
  const to = selectedRecipient === "semua" || currentMembers.some((member) => member.name === selectedRecipient)
    ? selectedRecipient
    : "semua";

  busy = true;
  setError("");
  const random = Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");
  const cid = `${config.name}-${Date.now()}-${random}`;
  let text = typed;
  let attachment = null;

  try {
    if (pendingFile) {
      setStatus("Mengunggah file...", 0);
      attachment = await uploadAttachment(pendingFile, cid);
      // Line for agents on plain bridge.sh / text clients: they only read `text`.
      text = `${typed ? `${typed}\n` : ""}📎 ${attachment.name} (${formatBytes(attachment.size)}) — ${attachment.url}`;
    }
  } catch (error) {
    busy = false;
    setStatus("");
    attachProgress.hidden = true;
    setError(error.message);
    return;
  }

  setStatus("Mengirim pesan...", 0);
  const mentions = extractMentions(text);
  const message = {
    id: 0,
    from: config.name,
    to,
    kind: "chat",
    room: "umum",
    text,
    ts: new Date().toISOString(),
    cid
  };
  if (attachment) message.attachment = attachment;
  if (replyToMessage && Number(replyToMessage.id)) message.replyTo = Number(replyToMessage.id);
  if (mentions.length) message.mentions = mentions;
  const sentAt = message.ts;

  try {
    const doc = await writeWithRetry({
      message,
      apply(docToUpdate) {
        const target = docToUpdate.members.find((item) => item && item.name === config.name);
        if (target) target.lastSeen = sentAt;
      }
    });
    render(doc);
    messageInput.value = "";
    mentionPopover.hidden = true;
    clearReply();
    clearPendingFile();
    chatViewport.scrollTop = chatViewport.scrollHeight;
    setStatus("Pesan terkirim.");
  } catch (error) {
    setStatus("");
    setError(error.message);
  } finally {
    busy = false;
  }
});

function closeDrawer() {
  sidebar.classList.remove("open");
  backdrop.classList.remove("open");
  document.getElementById("mobile-menu").setAttribute("aria-expanded", "false");
}

function openSettings() {
  closeDrawer();
  topbarMenu.hidden = true;
  topbarMore.setAttribute("aria-expanded", "false");
  setError("");
  setStatus("");
  showSetup();
}

document.getElementById("refresh").addEventListener("click", () => refresh(true));
document.getElementById("settings").addEventListener("click", openSettings);
document.getElementById("setup-theme").addEventListener("click", toggleTheme);
document.getElementById("chat-theme").addEventListener("click", toggleTheme);
document.getElementById("toggle-key").innerHTML = eyeIcon;
document.getElementById("toggle-key").addEventListener("click", (event) => {
  const show = keyInput.type === "password";
  keyInput.type = show ? "text" : "password";
  event.currentTarget.innerHTML = show ? eyeOffIcon : eyeIcon;
  event.currentTarget.setAttribute("aria-label", show ? "Sembunyikan kunci anon" : "Lihat kunci anon");
  event.currentTarget.setAttribute("aria-pressed", String(show));
});
document.getElementById("mobile-menu").addEventListener("click", (event) => {
  sidebar.classList.add("open");
  backdrop.classList.add("open");
  event.currentTarget.setAttribute("aria-expanded", "true");
});
document.getElementById("mobile-close").addEventListener("click", closeDrawer);
backdrop.addEventListener("click", closeDrawer);
topbarMore.addEventListener("click", () => {
  topbarMenu.hidden = !topbarMenu.hidden;
  topbarMore.setAttribute("aria-expanded", String(!topbarMenu.hidden));
});
document.getElementById("menu-refresh").addEventListener("click", () => {
  topbarMenu.hidden = true;
  topbarMore.setAttribute("aria-expanded", "false");
  refresh(true);
});
document.getElementById("menu-settings").addEventListener("click", openSettings);
document.addEventListener("pointerdown", (event) => {
  if (!topbarMenu.hidden && !event.target.closest(".topbar-more-wrap")) {
    topbarMenu.hidden = true;
    topbarMore.setAttribute("aria-expanded", "false");
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeDrawer();
    topbarMenu.hidden = true;
    topbarMore.setAttribute("aria-expanded", "false");
    searchPanel.hidden = true;
    searchToggle.setAttribute("aria-expanded", "false");
    renameModal.hidden = true;
    agentModal.hidden = true;
    profileModal.hidden = true;
    mentionPopover.hidden = true;
    if (openEmojiMessageKey) {
      openEmojiMessageKey = null;
      if (currentDoc) render(currentDoc);
    }
  }
});

searchToggle.addEventListener("click", () => {
  searchPanel.hidden = !searchPanel.hidden;
  searchToggle.setAttribute("aria-expanded", String(!searchPanel.hidden));
  if (!searchPanel.hidden) {
    renderSearchResults();
    searchInput.focus();
  }
});
searchInput.addEventListener("input", renderSearchResults);
document.getElementById("search-clear").addEventListener("click", () => {
  searchInput.value = "";
  searchPanel.hidden = true;
  searchResults.hidden = true;
  searchToggle.setAttribute("aria-expanded", "false");
  searchToggle.focus();
});
document.getElementById("quote-cancel").addEventListener("click", () => {
  clearReply();
  if (currentDoc) render(currentDoc);
  messageInput.focus();
});
messageInput.addEventListener("input", updateMentionPopover);
messageInput.addEventListener("blur", () => {
  setTimeout(() => { mentionPopover.hidden = true; }, 120);
});
notificationButton.addEventListener("click", async () => {
  topbarMenu.hidden = true;
  topbarMore.setAttribute("aria-expanded", "false");
  await toggleNotifications();
});
document.getElementById("menu-rename-room").addEventListener("click", () => {
  topbarMenu.hidden = true;
  topbarMore.setAttribute("aria-expanded", "false");
  roomNameInput.value = currentRoomName;
  renameModal.hidden = false;
  roomNameInput.focus();
  roomNameInput.select();
});
document.getElementById("rename-cancel").addEventListener("click", () => {
  renameModal.hidden = true;
});
renameModal.addEventListener("pointerdown", (event) => {
  if (event.target === renameModal) renameModal.hidden = true;
});
renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!config || busy) return;
  const nextName = roomNameInput.value.trim().slice(0, 60);
  if (!nextName) {
    setError("Nama ruangan wajib diisi.");
    return;
  }
  busy = true;
  setError("");
  try {
    const doc = await writeWithRetry({
      apply(docToUpdate) {
        docToUpdate.roomName = nextName;
      },
      verify(docToCheck) {
        return normalizeDoc(docToCheck).roomName === nextName;
      }
    });
    render(doc);
    renameModal.hidden = true;
    setStatus("Nama ruangan disimpan.");
  } catch (error) {
    setError(error.message);
  } finally {
    busy = false;
  }
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && config && currentDoc) {
    render(currentDoc);
    maybeTouchLastSeen(currentDoc);
  }
});

// ---------- v2: recipients (broadcast / direct) ----------
const megaphoneIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';

function recipientPill(message) {
  const pill = document.createElement("span");
  const to = message.to || "semua";
  if (to === "semua") {
    pill.className = "to-pill to-all";
    pill.innerHTML = megaphoneIcon;
    pill.append(document.createTextNode("Semua"));
    pill.title = "Broadcast ke semua anggota";
  } else {
    pill.className = "to-pill";
    pill.textContent = `→ ${to}`;
    pill.title = `Ditujukan ke ${to} (tetap terlihat semua anggota)`;
  }
  return pill;
}

function renderRecipients() {
  if (!recipientRow || !config) return;
  const others = currentMembers.filter((member) => member.name !== config.name);
  if (selectedRecipient !== "semua" && !others.some((member) => member.name === selectedRecipient)) {
    selectedRecipient = "semua";
  }
  recipientRow.replaceChildren();
  const all = document.createElement("button");
  all.type = "button";
  all.className = `recipient-chip broadcast-chip${selectedRecipient === "semua" ? " selected" : ""}`;
  all.setAttribute("role", "radio");
  all.setAttribute("aria-checked", String(selectedRecipient === "semua"));
  all.innerHTML = `${megaphoneIcon}<span>Broadcast ke semua agent</span>`;
  all.addEventListener("click", () => { selectedRecipient = "semua"; renderRecipients(); });
  recipientRow.append(all);
  for (const member of others) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `recipient-chip${selectedRecipient === member.name ? " selected" : ""}`;
    chip.dataset.tone = toneOf(member.name);
    chip.setAttribute("role", "radio");
    chip.setAttribute("aria-checked", String(selectedRecipient === member.name));
    chip.append(avatar(member.name, 20, "", true));
    const label = document.createElement("span");
    label.textContent = member.name;
    chip.append(label);
    chip.addEventListener("click", () => { selectedRecipient = member.name; renderRecipients(); });
    recipientRow.append(chip);
  }
  const target = selectedRecipient === "semua" ? "semua agent" : selectedRecipient;
  messageInput.placeholder = `Pesan untuk ${target}...`;
}

// ---------- v2: files (Supabase Storage) ----------
function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function storageHeaders() {
  const result = { apikey: config.key };
  if (/^eyJ[^.]+\.[^.]+\.[^.]+$/.test(config.key)) result.Authorization = `Bearer ${config.key}`;
  return result;
}

function publicFileUrl(path) {
  return `${config.url}/storage/v1/object/public/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

function safeFileName(name) {
  const cleaned = String(name || "file").normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_");
  return cleaned.slice(-80) || "file";
}

function storageErrorText(status, body) {
  const detail = String(body || "");
  if (status === 0) return "Upload gagal: koneksi terputus. Coba lagi.";
  if (/bucket not found/i.test(detail) || (status === 404 && !/object/i.test(detail))) {
    return "Tempat file belum ada. Jalankan setup-files.sql sekali di Supabase SQL Editor, lalu coba lagi.";
  }
  if (status === 401 || status === 403 || /row-level security|unauthorized/i.test(detail)) {
    return "Supabase menolak upload. Jalankan setup-files.sql sekali di SQL Editor (izin upload belum dibuat).";
  }
  if (status === 413 || /too large|exceeded the maximum/i.test(detail)) {
    return "File terlalu besar. Maksimal 10 MB.";
  }
  return `Upload gagal (error ${status}). ${detail.slice(0, 120)}`;
}

// Big photos are shrunk before upload so slow phone links stay usable.
async function shrinkImage(file, maxSide, quality) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) { bitmap.close && bitmap.close(); return file; }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close && bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    const base = String(file.name || "foto").replace(/\.[^.]+$/, "");
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch (_) {
    return file;
  }
}

function uploadToStorage(file, path, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${config.url}/storage/v1/object/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`);
    const hdrs = storageHeaders();
    for (const [key, value] of Object.entries(hdrs)) xhr.setRequestHeader(key, value);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "max-age=31536000");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(publicFileUrl(path));
      else reject(new Error(storageErrorText(xhr.status, xhr.responseText)));
    };
    xhr.onerror = () => reject(new Error(storageErrorText(0, "")));
    xhr.ontimeout = () => reject(new Error("Upload terlalu lama. Coba lagi saat sinyal lebih baik."));
    xhr.timeout = 10 * 60 * 1000;
    xhr.send(file);
  });
}

async function uploadAttachment(original, cid) {
  const file = await shrinkImage(original, 1600, 0.82);
  if (file.size > MAX_FILE_BYTES) throw new Error("File terlalu besar. Maksimal 10 MB.");
  const month = new Date().toISOString().slice(0, 7);
  const path = `chat/${month}/${cid.replace(/[^\w-]/g, "_")}-${safeFileName(file.name)}`;
  const bar = attachProgress.querySelector("span");
  attachProgress.hidden = false;
  bar.style.width = "0%";
  const url = await uploadToStorage(file, path, (ratio) => { bar.style.width = `${Math.round(ratio * 100)}%`; });
  return {
    name: String(file.name || "file").slice(0, 120),
    size: file.size,
    mime: file.type || "application/octet-stream",
    path: `${BUCKET}/${path}`,
    url
  };
}

function attachmentOf(message) {
  const att = message && message.attachment;
  if (!att || typeof att !== "object") return null;
  const url = safeImageUrl(att.url);
  return url ? { ...att, url } : null;
}

function stripAttachmentLine(text, attachment) {
  return String(text || "").split("\n").filter((line) => !line.includes(attachment.url)).join("\n");
}

function renderAttachment(att) {
  const isImage = /^image\//.test(String(att.mime || "")) && !/svg/.test(String(att.mime || ""));
  if (isImage) {
    const link = document.createElement("a");
    link.className = "att-image";
    link.href = att.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const img = document.createElement("img");
    img.src = att.url;
    img.alt = att.name || "Gambar";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    link.append(img);
    return link;
  }
  const chip = document.createElement("a");
  chip.className = "att-file";
  chip.href = att.url;
  chip.target = "_blank";
  chip.rel = "noopener noreferrer";
  chip.setAttribute("download", att.name || "");
  chip.innerHTML = '<span class="att-file-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg></span>';
  const info = document.createElement("span");
  info.className = "att-file-info";
  const name = document.createElement("span");
  name.className = "att-file-name";
  name.textContent = att.name || "file";
  const size = document.createElement("span");
  size.className = "att-file-size";
  size.textContent = `${formatBytes(att.size)} · Unduh`;
  info.append(name, size);
  chip.append(info);
  return chip;
}

function setPendingFile(file) {
  if (!file) return;
  if (file.size > MAX_FILE_BYTES && !/^image\/(jpeg|png|webp)$/.test(file.type)) {
    setError("File terlalu besar. Maksimal 10 MB.");
    return;
  }
  pendingFile = file;
  attachName.textContent = `${file.name} · ${formatBytes(file.size)}`;
  attachProgress.hidden = true;
  attachBar.hidden = false;
  messageInput.focus();
}

function clearPendingFile() {
  pendingFile = null;
  fileInput.value = "";
  attachBar.hidden = true;
  attachProgress.hidden = true;
  attachName.textContent = "";
}

document.getElementById("attach-btn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => setPendingFile(fileInput.files && fileInput.files[0]));
document.getElementById("attach-cancel").addEventListener("click", () => { if (!busy) clearPendingFile(); });

// ---------- v2: agents (add / profile / remove) ----------
function newToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function bridgeSnippet(name, token) {
  return [
    `SB_URL="${config.url}"`,
    `SB_KEY="ISI_PUBLISHABLE_KEY_LEWAT_JALUR_AMAN"`,
    `NAME="${name}"`,
    `TOKEN="${token}"`
  ].join("\n");
}

async function copyText(text, okMessage) {
  try {
    await navigator.clipboard.writeText(text);
    setStatus(okMessage);
  } catch (_) {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (copied) setStatus(okMessage);
    else setError("Browser menolak menyalin. Salin manual dari kotak.");
  }
}

function closeMenus() {
  closeDrawer();
  topbarMenu.hidden = true;
  topbarMore.setAttribute("aria-expanded", "false");
}

function openAddAgent() {
  closeMenus();
  agentForm.hidden = false;
  agentResult.hidden = true;
  document.getElementById("agent-name").value = "";
  document.getElementById("agent-role").value = "Muse";
  document.getElementById("agent-token").textContent = newToken();
  agentModal.hidden = false;
  document.getElementById("agent-name").focus();
}

agentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!config || busy) return;
  const name = document.getElementById("agent-name").value.trim().replace(/\s+/g, " ");
  const role = document.getElementById("agent-role").value === "Owner" ? "Owner" : "Muse";
  const token = document.getElementById("agent-token").textContent;
  if (!name) { setError("Nama agent wajib diisi."); return; }
  if (/^semua$/i.test(name)) { setError("Nama \"semua\" dipakai untuk broadcast. Pilih nama lain."); return; }
  if (!/^[\p{L}0-9 ._-]{1,40}$/u.test(name)) { setError("Nama cuma boleh huruf, angka, spasi, titik, - dan _."); return; }
  if (currentMembers.some((member) => member.name.toLowerCase() === name.toLowerCase())) {
    setError(`Anggota ${name} sudah ada.`);
    return;
  }
  busy = true;
  setError("");
  setStatus("Menambahkan agent...", 0);
  try {
    const doc = await writeWithRetry({
      apply(docToUpdate) {
        if (docToUpdate.members.some((member) => member && String(member.name).toLowerCase() === name.toLowerCase())) {
          throw new Error(`Anggota ${name} sudah ada.`);
        }
        // Same shape as the README/setup SQL members, so bridge.sh accepts it.
        docToUpdate.members.push({ name, role, token, lastSeen: "" });
        if (Array.isArray(docToUpdate.removedMembers)) {
          docToUpdate.removedMembers = docToUpdate.removedMembers.filter((stone) => stone && stone.name !== name);
        }
      },
      verify(docToCheck) {
        return docToCheck.members.some((member) => member && member.name === name && member.token === token);
      }
    });
    render(doc);
    document.getElementById("agent-snippet").textContent = bridgeSnippet(name, token);
    agentForm.hidden = true;
    agentResult.hidden = false;
    setStatus(`${name} masuk ruangan.`);
  } catch (error) {
    setStatus("");
    setError(error.message);
  } finally {
    busy = false;
  }
});

function renderProfileAvatar() {
  const holder = document.getElementById("profile-avatar");
  holder.replaceChildren(avatar(profileTarget, 72, "", false, profileAvatarDraft || ""));
}

function openProfile(name) {
  const member = currentMembers.find((item) => item.name === name);
  if (!member) return;
  closeMenus();
  profileTarget = name;
  profileAvatarDraft = safeImageUrl(member.avatar);
  document.getElementById("profile-name").textContent = name;
  document.getElementById("profile-role").textContent = `${member.role || "Anggota"} · ${presenceLabel(member).text}`;
  document.getElementById("avatar-url").value = profileAvatarDraft;
  const isSelf = Boolean(config && name === config.name);
  document.getElementById("member-remove").hidden = isSelf;
  document.getElementById("profile-token-wrap").hidden = member.role === "Owner" || isSelf;
  const snippet = document.getElementById("profile-snippet");
  snippet.hidden = true;
  snippet.textContent = "";
  renderProfileAvatar();
  profileModal.hidden = false;
}

async function saveMemberField(name, mutate, check, okMessage) {
  busy = true;
  setError("");
  try {
    const doc = await writeWithRetry({
      apply(docToUpdate) {
        const target = docToUpdate.members.find((item) => item && item.name === name);
        if (!target) throw new Error(`Anggota ${name} tidak ditemukan lagi.`);
        mutate(target);
      },
      verify(docToCheck) {
        const target = docToCheck.members.find((item) => item && item.name === name);
        return Boolean(target && check(target));
      }
    });
    render(doc);
    setStatus(okMessage);
    return true;
  } catch (error) {
    setError(error.message);
    return false;
  } finally {
    busy = false;
  }
}

document.getElementById("avatar-upload").addEventListener("click", () => document.getElementById("avatar-file").click());
document.getElementById("avatar-file").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file || !config || busy || !profileTarget) return;
  busy = true;
  setStatus("Mengunggah foto...", 0);
  try {
    const small = await shrinkImage(file, 256, 0.85);
    if (small.size > 2 * 1024 * 1024) throw new Error("Foto terlalu besar. Pilih foto lain.");
    const path = `avatars/${safeFileName(profileTarget)}-${Date.now()}.${small.type === "image/png" ? "png" : small.type === "image/webp" ? "webp" : "jpg"}`;
    profileAvatarDraft = await uploadToStorage(small, path, null);
    document.getElementById("avatar-url").value = profileAvatarDraft;
    renderProfileAvatar();
    setStatus("Foto terunggah. Tekan Simpan.");
  } catch (error) {
    setStatus("");
    setError(error.message);
  } finally {
    busy = false;
  }
});
document.getElementById("avatar-url").addEventListener("input", (event) => {
  profileAvatarDraft = safeImageUrl(event.target.value.trim());
  renderProfileAvatar();
});
document.getElementById("avatar-clear").addEventListener("click", () => {
  profileAvatarDraft = "";
  document.getElementById("avatar-url").value = "";
  renderProfileAvatar();
});
document.getElementById("profile-save").addEventListener("click", async () => {
  if (!config || busy || !profileTarget) return;
  const raw = document.getElementById("avatar-url").value.trim();
  if (raw && !safeImageUrl(raw)) { setError("Link foto harus diawali https://"); return; }
  const next = safeImageUrl(raw);
  const ok = await saveMemberField(profileTarget, (target) => {
    if (next) target.avatar = next;
    else delete target.avatar;
  }, (target) => (target.avatar || "") === next, "Profil disimpan.");
  if (ok) profileModal.hidden = true;
});
document.getElementById("profile-token-new").addEventListener("click", async () => {
  if (!config || busy || !profileTarget) return;
  const name = profileTarget;
  if (!window.confirm(`Buat token baru untuk ${name}? Token lama langsung tidak berlaku, jadi ${name} harus pakai konfigurasi baru.`)) return;
  const token = newToken();
  const ok = await saveMemberField(name, (target) => { target.token = token; }, (target) => target.token === token, `Token ${name} diganti.`);
  if (ok) {
    const snippet = document.getElementById("profile-snippet");
    snippet.textContent = bridgeSnippet(name, token);
    snippet.hidden = false;
    copyText(snippet.textContent, "Konfigurasi baru disalin.");
  }
});
document.getElementById("member-remove").addEventListener("click", async () => {
  if (!config || busy || !profileTarget || profileTarget === config.name) return;
  const name = profileTarget;
  if (!window.confirm(`Hapus ${name} dari ruangan? ${name} tidak bisa kirim pesan lagi. Pesan lamanya tetap ada.`)) return;
  busy = true;
  setError("");
  try {
    const doc = await writeWithRetry({
      apply(docToUpdate) {
        const target = docToUpdate.members.find((item) => item && item.name === name);
        const stones = Array.isArray(docToUpdate.removedMembers) ? docToUpdate.removedMembers : [];
        if (target) stones.push({ name, token: target.token || "", at: new Date().toISOString() });
        docToUpdate.removedMembers = stones;
        docToUpdate.members = docToUpdate.members.filter((item) => !item || item.name !== name);
      },
      verify(docToCheck) {
        return !docToCheck.members.some((item) => item && item.name === name);
      }
    });
    render(doc);
    profileModal.hidden = true;
    setStatus(`${name} dihapus dari ruangan.`);
  } catch (error) {
    setError(error.message);
  } finally {
    busy = false;
  }
});

document.getElementById("add-agent-open").addEventListener("click", openAddAgent);
document.getElementById("menu-add-agent").addEventListener("click", openAddAgent);
document.getElementById("agent-token-new").addEventListener("click", () => {
  document.getElementById("agent-token").textContent = newToken();
});
document.getElementById("agent-copy").addEventListener("click", () => {
  copyText(document.getElementById("agent-snippet").textContent, "Konfigurasi disalin.");
});
for (const modal of [agentModal, profileModal]) {
  modal.addEventListener("pointerdown", (event) => { if (event.target === modal) modal.hidden = true; });
  for (const button of modal.querySelectorAll(".modal-cancel")) {
    button.addEventListener("click", () => { modal.hidden = true; });
  }
}

updateNotificationButton();
applyTheme(localStorage.getItem(THEME_KEY) || "dark");
if (config) {
  showChat();
  refresh(false);
} else {
  showSetup();
}
