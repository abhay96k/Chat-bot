const input = document.getElementById("input"),
  messages = document.getElementById("messages"),
  statusEl = document.getElementById("status"),
  send = document.getElementById("send"),
  fileInput = document.getElementById("fileInput"),
  cameraInput = document.getElementById("cameraInput"),
  attachBtn = document.getElementById("attachBtn"),
  cameraBtn = document.getElementById("cameraBtn"),
  previewStrip = document.getElementById("previewStrip"),
  dropZone = document.getElementById("dropZone"),
  cameraModal = document.getElementById("cameraModal"),
  cameraVideo = document.getElementById("cameraVideo"),
  captureBtn = document.getElementById("captureBtn"),
  closeCameraBtn = document.getElementById("closeCameraBtn"),
  switchCameraBtn = document.getElementById("switchCameraBtn"),
  sessionList = document.getElementById("sessionList"),
  sidebar = document.getElementById("sidebar"),
  menuBtn = document.getElementById("menuBtn"),
  closeDrawerBtn = document.getElementById("closeDrawerBtn"),
  drawerBackdrop = document.getElementById("drawerBackdrop"),
  mobileNewBtn = document.getElementById("mobileNewBtn");

function openDrawer() {
  sidebar.classList.add("open");
  drawerBackdrop.hidden = false;
}
function closeDrawer() {
  sidebar.classList.remove("open");
  drawerBackdrop.hidden = true;
}
function resizeInput() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 96) + "px";
}

let session = localStorage.getItem("farmerSession") || ("farmer-" + crypto.randomUUID());
localStorage.setItem("farmerSession", session);
let pendingFiles = [];
let cameraStream = null;
let facingMode = "environment";

function createSvg(paths) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.innerHTML = paths;
  return svg;
}

const LEAF_SVG = '<path d="M12 20V10"/><path d="M12 14c-4.5 0-7-2.8-7-6.5C8.8 7.5 12 9.8 12 14Z"/><path d="M12 11c0-4.2 3.2-6.5 7-6.5 0 3.7-2.5 6.5-7 6.5Z"/>';
const USER_SVG = '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>';
const FILE_SVG = '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>';
const CHAT_SVG = '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>';
const TRASH_SVG = '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>';

function renderFormattedText(container, text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  parts.forEach(part => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const strong = document.createElement("strong");
      strong.textContent = part.slice(2, -2);
      container.append(strong);
    } else if (part) {
      container.append(document.createTextNode(part));
    }
  });
}

function add(role, text, attachments = []) {
  const row = document.createElement("div");
  row.className = "msg " + role;
  const avatar = document.createElement("span");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.append(createSvg(role === "user" ? USER_SVG : LEAF_SVG));

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  if (attachments && attachments.length) {
    const box = document.createElement("div");
    box.className = "msg-attachments";
    attachments.forEach(att => {
      if (att.mime && att.mime.startsWith("image/")) {
        const link = document.createElement("a");
        link.href = att.url;
        link.target = "_blank";
        link.rel = "noopener";
        const img = document.createElement("img");
        img.src = att.url;
        img.alt = att.name || "Uploaded image";
        img.className = "msg-img";
        link.append(img);
        box.append(link);
      } else {
        const link = document.createElement("a");
        link.href = att.url;
        link.target = "_blank";
        link.rel = "noopener";
        link.className = "msg-file";
        const label = document.createElement("span");
        label.textContent = att.name || "File";
        link.append(createSvg(FILE_SVG), label);
        box.append(link);
      }
    });
    bubble.append(box);
  }

  if (text) {
    const textWrap = document.createElement("div");
    renderFormattedText(textWrap, text);
    bubble.append(textWrap);
  }

  row.append(avatar, bubble);
  messages.append(row);
  messages.scrollTop = messages.scrollHeight;
}

function welcome() {
  messages.innerHTML = "";
  add("assistant", "Namaste! ನಮಸ್ಕಾರ! I'm your AI Farmer Assistant. Tell me what crop you grow, or share a crop photo or file for guidance.");
}

function renderPreviews() {
  previewStrip.innerHTML = "";
  if (!pendingFiles.length) {
    previewStrip.hidden = true;
    return;
  }
  previewStrip.hidden = false;
  pendingFiles.forEach((entry, idx) => {
    const item = document.createElement("div");
    item.className = "preview-item";
    if (entry.previewUrl) {
      const img = document.createElement("img");
      img.src = entry.previewUrl;
      img.alt = entry.file.name;
      item.append(img);
    } else {
      item.append(createSvg(FILE_SVG));
    }
    const name = document.createElement("span");
    name.className = "preview-name";
    name.textContent = entry.file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "preview-remove";
    remove.textContent = "×";
    remove.title = "Remove";
    remove.addEventListener("click", () => {
      if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      pendingFiles.splice(idx, 1);
      renderPreviews();
    });
    item.append(name, remove);
    previewStrip.append(item);
  });
}

function compressImageIfNeeded(file) {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size <= 900 * 1024) {
    return Promise.resolve(file);
  }
  return new Promise(resolve => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => {
        if (!blob || blob.size >= file.size) {
          resolve(file);
          return;
        }
        const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
        resolve(new File([blob], baseName + ".jpg", { type: "image/jpeg" }));
      }, "image/jpeg", 0.84);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

async function addFiles(fileList) {
  const incoming = Array.from(fileList || []);
  for (const rawFile of incoming) {
    if (pendingFiles.length >= 4) {
      statusEl.textContent = "You can attach up to 4 files per message.";
      break;
    }
    const file = await compressImageIfNeeded(rawFile);
    if (file.size > 4 * 1024 * 1024) {
      statusEl.textContent = file.name + " exceeds 4 MB limit.";
      continue;
    }
    const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    pendingFiles.push({ file, previewUrl });
  }
  renderPreviews();
}

function clearPendingFiles(revoke = true) {
  if (revoke) {
    pendingFiles.forEach(e => { if (e.previewUrl) URL.revokeObjectURL(e.previewUrl); });
  }
  pendingFiles = [];
  renderPreviews();
}

async function loadSessions() {
  try {
    const r = await fetch("/api/sessions");
    const items = await r.json();
    sessionList.innerHTML = "";
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "session-empty";
      empty.textContent = "No saved chats yet";
      sessionList.append(empty);
      return;
    }
    items.forEach(item => {
      const row = document.createElement("div");
      row.className = "session-row" + (item.session_key === session ? " active" : "");

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "session-open";
      openBtn.title = item.title;
      const titleSpan = document.createElement("span");
      titleSpan.className = "session-title";
      titleSpan.textContent = item.title;
      openBtn.append(createSvg(CHAT_SVG), titleSpan);
      openBtn.addEventListener("click", async () => {
        session = item.session_key;
        localStorage.setItem("farmerSession", session);
        clearPendingFiles();
        statusEl.textContent = "";
        closeDrawer();
        await history();
        await loadSessions();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "session-del";
      delBtn.title = "Delete conversation";
      delBtn.setAttribute("aria-label", "Delete conversation");
      delBtn.append(createSvg(TRASH_SVG));
      delBtn.addEventListener("click", async e => {
        e.stopPropagation();
        await fetch("/api/clear", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session: item.session_key }) });
        if (item.session_key === session) {
          session = "farmer-" + crypto.randomUUID();
          localStorage.setItem("farmerSession", session);
          clearPendingFiles();
          welcome();
        }
        await loadSessions();
      });

      row.append(openBtn, delBtn);
      sessionList.append(row);
    });
  } catch (e) {
    console.warn(e);
  }
}

async function history() {
  try {
    const r = await fetch("/api/history?session=" + encodeURIComponent(session));
    const rows = await r.json();
    if (rows.length) {
      messages.innerHTML = "";
      rows.forEach(x => add(x.role, x.content, x.attachments || []));
    } else {
      welcome();
    }
  } catch (e) {
    console.warn(e);
  }
}

async function ask(text) {
  text = (text || "").trim();
  const filesSnapshot = pendingFiles.slice();
  if (!text && !filesSnapshot.length) return;

  const localAttachments = filesSnapshot.map(e => ({
    name: e.file.name,
    url: e.previewUrl || "#",
    mime: e.file.type || "application/octet-stream"
  }));
  add("user", text, localAttachments);
  input.value = "";
  resizeInput();
  statusEl.textContent = filesSnapshot.length ? "Analyzing your image/file and preparing guidance..." : "Preparing agricultural guidance...";
  send.disabled = true;

  try {
    let r;
    if (filesSnapshot.length) {
      const fd = new FormData();
      fd.append("message", text);
      fd.append("session", session);
      filesSnapshot.forEach(e => fd.append("files", e.file, e.file.name));
      clearPendingFiles(false);
      r = await fetch("/api/chat", { method: "POST", body: fd });
    } else {
      r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, session })
      });
    }
    const raw = await r.text();
    let data = {};
    try { data = JSON.parse(raw); } catch {}
    if (!r.ok) throw Error(data.error || ("Request failed (" + r.status + ")"));
    add("assistant", data.answer);
    statusEl.textContent = "";
    loadSessions();
  } catch (e) {
    add("assistant", "Error: " + e.message);
    statusEl.textContent = "Check the server and API configuration.";
  } finally {
    send.disabled = false;
    input.focus();
  }
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  cameraVideo.srcObject = null;
  cameraModal.hidden = true;
}

async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraInput.click();
    return;
  }
  try {
    if (cameraStream) cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facingMode } },
      audio: false
    });
    cameraVideo.srcObject = cameraStream;
    cameraModal.hidden = false;
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cams = devices.filter(d => d.kind === "videoinput");
    switchCameraBtn.hidden = cams.length < 2;
  } catch (err) {
    statusEl.textContent = "Live camera unavailable; opening photo picker instead.";
    cameraInput.click();
  }
}

attachBtn.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  addFiles(fileInput.files);
  fileInput.value = "";
});

cameraBtn.addEventListener("click", openCamera);
cameraInput.addEventListener("change", () => {
  addFiles(cameraInput.files);
  cameraInput.value = "";
});
closeCameraBtn.addEventListener("click", stopCamera);
switchCameraBtn.addEventListener("click", () => {
  facingMode = facingMode === "environment" ? "user" : "environment";
  openCamera();
});
captureBtn.addEventListener("click", () => {
  if (!cameraVideo.videoWidth) return;
  const canvas = document.createElement("canvas");
  canvas.width = cameraVideo.videoWidth;
  canvas.height = cameraVideo.videoHeight;
  canvas.getContext("2d").drawImage(cameraVideo, 0, 0);
  canvas.toBlob(blob => {
    if (!blob) return;
    const file = new File([blob], "camera-photo-" + Date.now() + ".jpg", { type: "image/jpeg" });
    addFiles([file]);
    stopCamera();
    statusEl.textContent = "Photo captured. Add a question or click Send.";
  }, "image/jpeg", 0.9);
});

input.addEventListener("paste", e => {
  const files = Array.from(e.clipboardData?.files || []);
  if (files.length) {
    e.preventDefault();
    addFiles(files);
  }
});

dropZone.addEventListener("dragover", e => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
dropZone.addEventListener("drop", e => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
});

document.getElementById("form").addEventListener("submit", e => {
  e.preventDefault();
  ask(input.value);
});
input.addEventListener("input", resizeInput);
input.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    document.getElementById("form").requestSubmit();
  }
});
document.querySelectorAll(".suggest").forEach(b => b.addEventListener("click", () => {
  closeDrawer();
  ask(b.dataset.q);
}));
document.getElementById("clear").addEventListener("click", async () => {
  await fetch("/api/clear", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session }) });
  clearPendingFiles();
  welcome();
  loadSessions();
  statusEl.textContent = "Conversation cleared.";
});
function startNewChat() {
  session = "farmer-" + crypto.randomUUID();
  localStorage.setItem("farmerSession", session);
  clearPendingFiles();
  closeDrawer();
  welcome();
  loadSessions();
}
document.getElementById("newChat").addEventListener("click", startNewChat);
mobileNewBtn.addEventListener("click", startNewChat);
menuBtn.addEventListener("click", openDrawer);
closeDrawerBtn.addEventListener("click", closeDrawer);
drawerBackdrop.addEventListener("click", closeDrawer);
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    closeDrawer();
    if (!cameraModal.hidden) stopCamera();
  }
});

const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = document.getElementById("mic");
if (!SR) {
  mic.disabled = true;
  mic.title = "Speech recognition not supported in this browser";
}
mic.addEventListener("click", () => {
  if (!SR) return;
  const rec = new SR();
  rec.lang = "kn-IN";
  rec.interimResults = false;
  statusEl.textContent = "Listening in Kannada...";
  rec.onresult = e => {
    input.value = e.results[0][0].transcript;
    statusEl.textContent = "Voice captured. Press Send.";
    input.focus();
  };
  rec.onerror = () => statusEl.textContent = "Voice input unavailable; type your question.";
  rec.start();
});

loadSessions();

history();
