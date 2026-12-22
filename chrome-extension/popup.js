const serverUrlEl = document.getElementById("serverUrl");
const languageEl = document.getElementById("languageHint");
const meetingTitleEl = document.getElementById("meetingTitle");
const transcriptEl = document.getElementById("transcriptBox");
const demoModeChk = document.getElementById("demoModeChk");
const liveSyncChk = document.getElementById("liveSyncChk");
const mediaFileEl = document.getElementById("mediaFile");
const rolesHintEl = document.getElementById("rolesHint");
const platformBadgeEl = document.getElementById("platformBadge");
const statusBox = document.getElementById("statusBox");
const resultsBox = document.getElementById("resultsBox");

const grabCaptionsBtn = document.getElementById("grabCaptionsBtn");
const recordTabBtn = document.getElementById("recordTabBtn");
const ingestTextBtn = document.getElementById("ingestTextBtn");
const uploadMediaBtn = document.getElementById("uploadMediaBtn");
const openBoardBtn = document.getElementById("openBoardBtn");

let mediaRecorder = null;
let capturedChunks = [];
let tabStream = null;
let liveSyncTimer = null;

function todayIst() {
  const now = new Date();
  const istOffsetMs = 330 * 60 * 1000;
  return new Date(now.getTime() + istOffsetMs).toISOString().slice(0, 10);
}

function getBaseUrl() {
  return (serverUrlEl.value || "http://localhost:3000").replace(/\/+$/, "");
}

function showStatus(ok, msg) {
  statusBox.textContent = msg;
  statusBox.className = `status ${ok ? "ok" : "err"}`;
}

function renderResults(data) {
  const tasks = data?.state?.tasks || [];
  const people = data?.state?.people || [];
  const openClar = (data?.state?.clarifications || []).filter((c) => !c.resolved);

  resultsBox.innerHTML = "";
  const rolesHeader = document.createElement("div");
  rolesHeader.className = "result-item";
  rolesHeader.innerHTML = `<strong>Assigned Employee Roles:</strong> ${people
    .map((p) => `${p.name} (${p.role})`)
    .join(", ")}`;
  resultsBox.appendChild(rolesHeader);

  tasks.slice(-5).forEach((t) => {
    const div = document.createElement("div");
    div.className = "result-item";
    div.innerHTML = `<strong>${t.id}</strong> [${t.state}] · ${
      t.owner || "Unassigned"
    } · Due ${t.deadline_ist || "TBD"}<br/><span>${t.text}</span>`;
    resultsBox.appendChild(div);
  });

  if (openClar.length > 0) {
    const clarDiv = document.createElement("div");
    clarDiv.className = "result-item";
    clarDiv.textContent = `${openClar.length} ambiguous item(s) waiting in Clarification Queue on the 3D Board.`;
    resultsBox.appendChild(clarDiv);
  }

  resultsBox.classList.remove("hidden");
}

async function uploadMediaBlob(blob, fileName) {
  const form = new FormData();
  form.append("file", blob, fileName);
  form.append("meetingTitle", meetingTitleEl.value.trim() || fileName);
  form.append("meetingDateIst", todayIst());
  form.append("languageHint", languageEl.value);
  form.append("speakerRolesHint", rolesHintEl.value.trim());
  form.append("demoMode", String(demoModeChk.checked));

  const res = await fetch(`${getBaseUrl()}/api/meetings/upload`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) {
    showStatus(false, data.error || `Upload failed (HTTP ${res.status})`);
    return;
  }
  if (data.transcript) {
    transcriptEl.value = data.transcript;
  }
  showStatus(true, `Transcribed whole meeting & assigned roles via ${data.modelUsed}!`);
  renderResults(data);
}

chrome.storage.local.get(["aftermeetUrl", "aftermeetLang"], (res) => {
  if (res.aftermeetUrl) serverUrlEl.value = res.aftermeetUrl;
  if (res.aftermeetLang) languageEl.value = res.aftermeetLang;
});

serverUrlEl.addEventListener("change", () => {
  chrome.storage.local.set({ aftermeetUrl: getBaseUrl() });
});
languageEl.addEventListener("change", () => {
  chrome.storage.local.set({ aftermeetLang: languageEl.value });
});

openBoardBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: getBaseUrl() });
});

function pullCaptionsFromActiveTab(silent = false) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    if (!activeTab?.id) {
      if (!silent) showStatus(false, "No active tab found.");
      return;
    }
    chrome.tabs.sendMessage(
      activeTab.id,
      { type: "GET_MEETING_CAPTIONS" },
      (resp) => {
        if (chrome.runtime.lastError || !resp) {
          if (!silent) {
            showStatus(
              false,
              "Open Google Meet, Cisco Webex, Zoom, Teams, Jitsi, or Zoho tab — or use 'Record Tab Audio' directly."
            );
          }
          return;
        }
        if (resp.platform) {
          platformBadgeEl.textContent = `Connected: ${resp.platform}`;
        }
        if (resp.title) meetingTitleEl.value = resp.title;
        if (Array.isArray(resp.participants) && resp.participants.length > 0 && !rolesHintEl.value.trim()) {
          rolesHintEl.value = resp.participants.join(", ");
        }
        if (resp.transcript) {
          transcriptEl.value = resp.transcript;
          if (!silent) {
            showStatus(
              true,
              `Captured ${resp.lineCount} live caption line(s) from ${resp.platform}.`
            );
          }
        } else if (!silent) {
          showStatus(
            false,
            `Connected to ${resp.platform}. Turn on CC (Captions) or click 'Record Tab Audio'.`
          );
        }
      }
    );
  });
}

grabCaptionsBtn.addEventListener("click", () => pullCaptionsFromActiveTab(false));

liveSyncChk.addEventListener("change", () => {
  if (liveSyncChk.checked) {
    pullCaptionsFromActiveTab(true);
    liveSyncTimer = setInterval(() => pullCaptionsFromActiveTab(true), 15000);
    showStatus(true, "Live 15s caption sync active while popup is open.");
  } else if (liveSyncTimer) {
    clearInterval(liveSyncTimer);
    liveSyncTimer = null;
  }
});

recordTabBtn.addEventListener("click", () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    recordTabBtn.textContent = "Record Tab Audio";
    return;
  }

  chrome.tabCapture.capture({ audio: true, video: false }, (stream) => {
    if (chrome.runtime.lastError || !stream) {
      showStatus(
        false,
        `Tab audio capture unavailable: ${chrome.runtime.lastError?.message || "Start inside an active meeting tab."}`
      );
      return;
    }

    tabStream = stream;
    capturedChunks = [];
    mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) capturedChunks.push(ev.data);
    };
    mediaRecorder.onstop = async () => {
      tabStream?.getTracks().forEach((t) => t.stop());
      const blob = new Blob(capturedChunks, { type: "audio/webm" });
      showStatus(true, "Processing captured meeting audio...");
      await uploadMediaBlob(blob, "live-tab-recording.webm");
    };
    mediaRecorder.start(1000);
    recordTabBtn.textContent = "Stop & Transcribe";
    showStatus(true, "Recording live meeting tab audio... Click 'Stop & Transcribe' when ready.");
  });
});

ingestTextBtn.addEventListener("click", async () => {
  const transcript = transcriptEl.value.trim();
  if (!transcript) {
    showStatus(false, "Transcript is empty.");
    return;
  }
  ingestTextBtn.disabled = true;
  try {
    const res = await fetch(`${getBaseUrl()}/api/meetings/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcript,
        meetingTitle: meetingTitleEl.value.trim() || "Chrome Extension Sync",
        meetingDateIst: todayIst(),
        demoMode: demoModeChk.checked,
        languageHint: languageEl.value,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showStatus(false, data.error || `Error HTTP ${res.status}`);
      return;
    }
    showStatus(true, `Extracted & assigned roles via ${data.modelUsed || "AfterMeet"}!`);
    renderResults(data);
  } catch (err) {
    showStatus(false, `Connection error: ${err.message}`);
  } finally {
    ingestTextBtn.disabled = false;
  }
});

uploadMediaBtn.addEventListener("click", async () => {
  const file = mediaFileEl.files?.[0];
  if (!file) {
    showStatus(false, "Choose an MP4, WebM, MP3, WAV, or M4A recording first.");
    return;
  }
  uploadMediaBtn.disabled = true;
  showStatus(true, "Uploading & transcribing whole recording...");
  try {
    await uploadMediaBlob(file, file.name);
  } catch (err) {
    showStatus(false, `Upload error: ${err.message}`);
  } finally {
    uploadMediaBtn.disabled = false;
  }
});
