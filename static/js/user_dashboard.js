// user_dashboard.js — personal attendance dashboard (FIXED camera)

let udStream = null;

async function loadUserDashboard() {
  try {
    const data = await fetch("/api/user/attendance").then(r => r.json());
    const rows = data.records || [];
    const totalSystemDays = data.total_days || 0;
    
    const today = new Date().toISOString().split("T")[0];
    const todayRecord = rows.find(r => r.date === today);

    // Today status
    const todayEl = document.getElementById("ud_today");
    const banner  = document.getElementById("todayBanner");
    if (todayRecord) {
      todayEl.textContent = "Present";
      todayEl.style.color = "var(--green)";
      banner.style.display = "flex";
      document.getElementById("todayTime").textContent = "Marked at " + todayRecord.time;
    } else {
      todayEl.textContent = "Absent";
      todayEl.style.color = "var(--red)";
      banner.style.display = "none";
    }

    // Stats
    const presentCount = rows.length;
    document.getElementById("ud_present").textContent = presentCount;
    document.getElementById("ud_total").textContent   = totalSystemDays;
    
    const pct = totalSystemDays > 0 ? Math.round((presentCount / totalSystemDays) * 100) : 0;
    document.getElementById("ud_pct").textContent     = pct + "%";

    // Render history
    const tbody = document.getElementById("historyTbody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="3" class="td-empty">No attendance records yet.</td></tr>';
    } else {
      tbody.innerHTML = rows.map(r => `
        <tr>
          <td>${r.date}</td>
          <td style="font-family:'Space Mono',monospace;font-size:.82rem">${r.time}</td>
          <td><span class="conf-badge">${r.confidence != null ? r.confidence + "%" : "—"}</span></td>
        </tr>`).join("");
    }
  } catch(e) { console.error("Dashboard Load Error:", e); }
}

// ── Camera ────────────────────────────────────────────────────────────────────
async function udStartCamera() {
  const startBtn = document.getElementById("udStartCamBtn");
  startBtn.disabled = true;
  setStatus("udStatus", "Accessing camera...", "inf");

  try {
    // Stop existing stream if any
    if (udStream) {
      udStream.getTracks().forEach(t => t.stop());
    }

    udStream = await navigator.mediaDevices.getUserMedia({ 
      video: { 
        width: { ideal: 640 }, 
        height: { ideal: 480 }, 
        facingMode: "user" 
      } 
    });

    const vid = document.getElementById("udVideo");
    vid.style.display = "block"; // Show before play
    vid.srcObject = udStream;
    
    // Modern play promise handling
    try {
      await vid.play();
    } catch (playErr) {
      console.warn("Video play interrupted or failed:", playErr);
    }

    document.getElementById("udCameraPlaceholder").style.display = "none";
    document.getElementById("udFaceOverlay").style.display       = "block";
    document.getElementById("udScanBtn").disabled                = false;
    
    const canvas = document.getElementById("udCanvas");
    canvas.width  = vid.videoWidth  || 640;
    canvas.height = vid.videoHeight || 480;

    setStatus("udStatus", "Camera ready — click Scan Face to mark attendance.", "ok");
  } catch(e) {
    console.error("Camera Error:", e);
    setStatus("udStatus", "Camera Error: " + (e.name === "NotAllowedError" ? "Permission Denied" : e.message), "err");
    startBtn.disabled = false;
  }
}

async function udScan() {
  const vid    = document.getElementById("udVideo");
  const canvas = document.getElementById("udCanvas");
  if (!vid.videoWidth) return;

  canvas.width  = vid.videoWidth;
  canvas.height = vid.videoHeight;
  canvas.getContext("2d").drawImage(vid, 0, 0);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.92);

  setStatus("udStatus", "Scanning…", "inf");
  document.getElementById("udScanBtn").disabled = true;

  try {
    const res = await fetch("/api/recognize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl, restrict_uid: USER_ID })
    });
    const data = await res.json();

    if (!data.success) {
      setStatus("udStatus", data.message, "err");
    } else if (!data.faces || !data.faces.length) {
      setStatus("udStatus", "No face detected — make sure your face is visible.", "err");
    } else {
      const face = data.faces[0];
      if (face.user_id === USER_ID) {
        if (face.marked) {
          setStatus("udStatus", `✓ Attendance marked! Confidence: ${face.confidence}%`, "ok");
          
          // Stop camera on success
          if (udStream) { udStream.getTracks().forEach(t => t.stop()); udStream = null; }
          document.getElementById("udVideo").style.display = "none";
          document.getElementById("udFaceOverlay").style.display = "none";
          document.getElementById("udCameraPlaceholder").style.display = "flex";
          document.getElementById("udStartCamBtn").disabled = false;
          document.getElementById("udScanBtn").disabled = true;

          loadUserDashboard();
        } else {
          setStatus("udStatus", "✓ Face recognised — attendance already marked for today.", "ok");
        }
      } else if (face.name === "Not You") {
        setStatus("udStatus", "Face detected but it does not match your registered face.", "err");
      } else {
        setStatus("udStatus", "Could not recognise your face. Try better lighting.", "err");
      }
    }
  } catch(e) {
    setStatus("udStatus", "Error: " + e.message, "err");
  }

  setTimeout(() => { 
    if (udStream) document.getElementById("udScanBtn").disabled = false; 
  }, 3000);
}

// init
loadUserDashboard();
