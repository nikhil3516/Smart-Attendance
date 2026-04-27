// attendance.js — live face recognition + attendance marking (FIXED camera)

let stream     = null;
let running    = false;
let frameTimer = null;
const INTERVAL = 900; // ms between recognition requests

async function startAttendance() {
  const startBtn = document.getElementById("startBtn");
  const stopBtn  = document.getElementById("stopBtn");
  startBtn.disabled = true;
  document.getElementById("attendMsg").textContent = "Accessing camera...";

  try {
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
    }

    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }
    });

    const vid    = document.getElementById("attendVideo");
    const canvas = document.getElementById("attendCanvas");

    vid.style.display = "block";
    vid.srcObject = stream;

    try {
      await vid.play();
    } catch (playErr) {
      console.warn("Video play interrupted:", playErr);
    }

    canvas.width  = vid.videoWidth  || 640;
    canvas.height = vid.videoHeight || 480;
    canvas.style.display = "block";
    
    document.getElementById("attendPlaceholder").style.display = "none";
    running = true;
    stopBtn.disabled = false;
    document.getElementById("liveIndicator").classList.add("active");
    document.getElementById("attendMsg").textContent = "Camera active — scanning…";

    frameTimer = setInterval(recogniseFrame, INTERVAL);
    loadTodayLog();
  } catch (e) {
    console.error("Attendance Camera Error:", e);
    document.getElementById("attendMsg").textContent = "Camera error: " + (e.name === "NotAllowedError" ? "Permission Denied" : e.message);
    startBtn.disabled = false;
  }
}

function stopAttendance() {
  running = false;
  clearInterval(frameTimer);
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }

  const vid    = document.getElementById("attendVideo");
  const canvas = document.getElementById("attendCanvas");
  const ctx    = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  vid.srcObject = null;
  vid.style.display    = "none";
  canvas.style.display = "none";
  document.getElementById("attendPlaceholder").style.display = "flex";
  document.getElementById("liveIndicator").classList.remove("active");
  document.getElementById("startBtn").disabled = false;
  document.getElementById("stopBtn").disabled  = true;
  document.getElementById("attendMsg").textContent = "";
}

async function recogniseFrame() {
  if (!running) return;
  const vid = document.getElementById("attendVideo");
  if (!vid.videoWidth || vid.paused || vid.ended) return;

  // Snapshot into a temp canvas
  const snap = document.createElement("canvas");
  snap.width  = vid.videoWidth;
  snap.height = vid.videoHeight;
  snap.getContext("2d").drawImage(vid, 0, 0);
  const dataUrl = snap.toDataURL("image/jpeg", 0.82);

  // Update FPS display
  document.getElementById("fpsLabel").textContent = `Rate: ~${Math.round(1000/INTERVAL)}/s`;

  try {
    const res = await apiFetch("/api/recognize", {
      method: "POST",
      body: JSON.stringify({ image: dataUrl })
    });

    if (!res.success) {
      document.getElementById("attendMsg").textContent = res.message || "Recognition error";
      return;
    }

    // Draw boxes on the overlay canvas
    const canvas = document.getElementById("attendCanvas");
    // Keep canvas in sync with video size
    if (canvas.width !== vid.videoWidth || canvas.height !== vid.videoHeight) {
      canvas.width  = vid.videoWidth;
      canvas.height = vid.videoHeight;
    }
    drawBoxes(canvas, res.faces);

    const newMarks = (res.faces || []).filter(f => f.marked);
    if (newMarks.length > 0) {
      const names = newMarks.map(f => f.name).join(", ");
      document.getElementById("attendMsg").textContent = `✓ Marked: ${names}`;
      loadTodayLog();
    } else if (res.faces && res.faces.length > 0) {
      const f = res.faces[0];
      if (f.name === "Unknown") {
        document.getElementById("attendMsg").textContent = "Face detected — not recognised";
      } else {
        document.getElementById("attendMsg").textContent = `Recognised: ${f.name} (already marked)`;
      }
    } else {
      document.getElementById("attendMsg").textContent = "No face detected — centre your face";
    }
  } catch(e) { /* silent */ }
}

function drawBoxes(canvas, faces) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const face of (faces || [])) {
    let [x1, y1, x2, y2] = face.box;
    const w = x2 - x1, h = y2 - y1;
    const isKnown = face.name !== "Unknown" && face.name !== "Not You";
    const color   = isKnown ? "#00e5ff" : "#ff3b5c";

    // Glow box
    ctx.shadowColor = color;
    ctx.shadowBlur  = 14;
    ctx.strokeStyle = color;
    ctx.lineWidth   = 2;
    ctx.strokeRect(x1, y1, w, h);
    ctx.shadowBlur  = 0;

    // Corner brackets
    const cs = 16;
    ctx.lineWidth   = 3;
    ctx.strokeStyle = color;
    const corners = [
      [[x1, y1+cs],[x1, y1],[x1+cs, y1]],
      [[x2-cs, y1],[x2, y1],[x2, y1+cs]],
      [[x1, y2-cs],[x1, y2],[x1+cs, y2]],
      [[x2-cs, y2],[x2, y2],[x2, y2-cs]]
    ];
    corners.forEach(pts => {
      ctx.beginPath();
      ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.lineTo(...pts[2]);
      ctx.stroke();
    });

    // Label
    const label = isKnown ? `${face.name}  ${face.confidence}%` : face.name;
    ctx.font = "bold 12px 'Space Mono', monospace";
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = color;
    ctx.fillRect(x1 - 1, y1 - 24, tw, 22);
    ctx.fillStyle = "#000";
    ctx.fillText(label, x1 + 6, y1 - 7);
  }
}

async function loadTodayLog() {
  const today = new Date().toISOString().split("T")[0];
  document.getElementById("todayDate").textContent = today;
  try {
    const rows = await apiFetch(`/api/attendance?date=${today}`);
    const log  = document.getElementById("attendLog");
    if (!rows.length) {
      log.innerHTML = '<div class="log-empty">No entries yet</div>';
      document.getElementById("totalMarked").textContent = "0";
      return;
    }
    log.innerHTML = rows.map(r => `
      <div class="log-entry-item">
        <span class="le-name">${r.name}</span>
        <span class="le-conf">${r.confidence ? r.confidence + "%" : ""}</span>
        <span class="le-time">${r.time}</span>
      </div>`).join("");
    document.getElementById("totalMarked").textContent = rows.length;
  } catch(e) {}
}

loadTodayLog();
