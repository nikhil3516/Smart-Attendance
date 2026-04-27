// register.js — admin registers a user (FIXED camera + UX)

let stream   = null;
let captured = [];
const REQUIRED = 10; // Requirement set to 10 pictures for better accuracy

function updateDeptLabel() {
  const type  = document.getElementById("regInstType").value;
  const label = document.getElementById("deptLabel");
  const input = document.getElementById("regDept");
  if (type === "school")  { label.textContent = "Class / Grade"; input.placeholder = "e.g. Grade 10-A"; }
  else if (type === "college") { label.textContent = "Department / Branch"; input.placeholder = "e.g. Computer Science"; }
  else { label.textContent = "Department / Team"; input.placeholder = "e.g. Engineering"; }
}

async function startCamera() {
  const startBtn = document.getElementById("startCamBtn");
  startBtn.disabled = true;
  setStatus("regStatus", "Accessing camera...", "inf");

  try {
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
    }

    stream = await navigator.mediaDevices.getUserMedia({ 
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } 
    });

    const vid = document.getElementById("regVideo");
    vid.style.display = "block"; // Show before play
    vid.srcObject = stream;
    
    try {
      await vid.play();
    } catch (playErr) {
      console.warn("Video play error:", playErr);
    }

    document.getElementById("cameraPlaceholder").style.display = "none";
    document.getElementById("faceOverlay").style.display       = "block";
    document.getElementById("captureFaceBtn").disabled         = false;
    document.getElementById("captureQuality").textContent      = "Ready";
    
    setStatus("regStatus", `Camera started. Capture at least ${REQUIRED} images.`, "inf");
  } catch(e) {
    console.error("Camera Error:", e);
    setStatus("regStatus", "Camera Error: " + (e.name === "NotAllowedError" ? "Permission Denied" : e.message), "err");
    startBtn.disabled = false;
  }
}

function captureFrame() {
  const vid    = document.getElementById("regVideo");
  const canvas = document.getElementById("regCanvas");
  if (!vid.videoWidth) return;

  canvas.width  = vid.videoWidth;
  canvas.height = vid.videoHeight;
  canvas.getContext("2d").drawImage(vid, 0, 0);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
  captured.push(dataUrl);

  const img = document.createElement("img");
  img.src = dataUrl;
  img.style.width = "56px";
  img.style.height = "56px";
  img.style.objectFit = "cover";
  img.style.borderRadius = "6px";
  document.getElementById("thumbGrid").appendChild(img);

  const count = captured.length;
  document.getElementById("captureCount").textContent = count;
  document.getElementById("captureProgress").style.width = Math.min(100,(count/REQUIRED)*100) + "%";
  
  if (count < REQUIRED) {
    document.getElementById("captureQuality").textContent = `${count}/${REQUIRED}`;
    setStatus("regStatus", `Captured ${count}. Need ${REQUIRED - count} more.`, "inf");
  } else {
    document.getElementById("captureQuality").textContent = "✓ Good";
    document.getElementById("registerBtn").disabled = false;
    setStatus("regStatus", "✓ Ready to register!", "ok");
  }
}

async function registerUser() {
  const name      = document.getElementById("regName").value.trim();
  const user_id   = document.getElementById("regId").value.trim();
  const email     = document.getElementById("regEmail").value.trim();
  const password  = document.getElementById("regPassword").value.trim();
  const inst_type = document.getElementById("regInstType").value;
  const inst_name = document.getElementById("regInstName").value.trim();
  const dept      = document.getElementById("regDept").value.trim();

  if (!name || !user_id) { setStatus("regStatus","Please enter name and user ID.","err"); return; }
  if (captured.length < REQUIRED) { setStatus("regStatus",`Need at least ${REQUIRED} images.`,"err"); return; }

  setStatus("regStatus","Processing...","inf");
  document.getElementById("registerBtn").disabled = true;

  try {
    const res = await apiFetch("/api/register", {
      method: "POST",
      body: JSON.stringify({ name, user_id, email: email||`${user_id}@admin.local`,
                              password: password||"changeme123",
                              institution_type: inst_type, institution_name: inst_name||"—",
                              department: dept||"—", images: captured })
    });
    if (res.success) {
      setStatus("regStatus","✓ "+res.message,"ok");
      captured = [];
      document.getElementById("captureCount").textContent = "0";
      document.getElementById("captureProgress").style.width = "0%";
      document.getElementById("thumbGrid").innerHTML = "";
      // Reset fields
      ["regName","regId","regEmail","regPassword","regInstName","regDept"].forEach(id => document.getElementById(id).value="");
      
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      document.getElementById("regVideo").style.display = "none";
      document.getElementById("faceOverlay").style.display = "none";
      document.getElementById("cameraPlaceholder").style.display = "flex";
      document.getElementById("startCamBtn").disabled = false;
      document.getElementById("captureFaceBtn").disabled = true;
      document.getElementById("registerBtn").disabled = true;
    } else {
      setStatus("regStatus","Error: "+res.message,"err");
      document.getElementById("registerBtn").disabled = false;
    }
  } catch(e) {
    setStatus("regStatus","Network error: "+e.message,"err");
    document.getElementById("registerBtn").disabled = false;
  }
}
