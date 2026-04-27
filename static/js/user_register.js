// user_register.js — 3-step self-registration (FIXED camera + requirement feedback)

let uStream   = null;
let uCaptured = [];
let selectedInst = "office";
const U_REQUIRED = 10; // Requirement set to 10 pictures for better accuracy

// ── Step navigation ───────────────────────────────────────────────────────────
function goStep(n) {
  document.querySelectorAll(".ureg-step").forEach(s => s.style.display = "none");
  document.getElementById("step-"+n).style.display = "block";
  
  // Update step indicators
  for(let i=1; i<=3; i++) {
    const el = document.getElementById("si-"+i);
    if (!el) continue;
    el.classList.toggle("active", i === n);
    el.classList.toggle("done",   i < n);
  }
  
  // If moving away from step 3, stop camera
  if (n !== 3 && uStream) {
    uStream.getTracks().forEach(t => t.stop());
    uStream = null;
    document.getElementById("uVideo").style.display = "none";
    document.getElementById("uFaceOverlay").style.display = "none";
    document.getElementById("uCameraPlaceholder").style.display = "flex";
    document.getElementById("uStartCamBtn").disabled = false;
    document.getElementById("uCaptureFaceBtn").disabled = true;
  }
}

function goStep2() {
  const name    = document.getElementById("uName").value.trim();
  const user_id = document.getElementById("uId").value.trim();
  const email   = document.getElementById("uEmail").value.trim();
  const pass    = document.getElementById("uPassword").value;
  const cpass   = document.getElementById("uConfirmPassword").value;

  if (!name)    { setStatus("step1Status","Please enter your full name.","err"); return; }
  if (!user_id) { setStatus("step1Status","Please enter your User ID / Roll No.","err"); return; }
  if (!email || !email.includes("@")) { setStatus("step1Status","Please enter a valid email.","err"); return; }
  if (pass.length < 6) { setStatus("step1Status","Password must be at least 6 characters.","err"); return; }
  if (pass !== cpass)  { setStatus("step1Status","Passwords do not match.","err"); return; }
  setStatus("step1Status","","");
  goStep(2);
}

function goStep3() {
  const inst_name = document.getElementById("uInstName").value.trim();
  const dept      = document.getElementById("uDept").value.trim();
  if (!inst_name) { setStatus("step2Status","Please enter institution name.","err"); return; }
  if (!dept)      { setStatus("step2Status","Please enter department/class.","err"); return; }
  setStatus("step2Status","","");
  goStep(3);
}

// ── Institution selection ─────────────────────────────────────────────────────
function selectInst(type) {
  selectedInst = type;
  ["school","college","office"].forEach(t => document.getElementById("inst-"+t).classList.remove("active"));
  document.getElementById("inst-"+type).classList.add("active");

  const deptLabel = document.getElementById("deptLabel");
  const deptInput = document.getElementById("uDept");
  if (type === "school")        { deptLabel.textContent = "Class / Grade"; deptInput.placeholder = "e.g. Grade 10-A"; }
  else if (type === "college")  { deptLabel.textContent = "Department / Branch"; deptInput.placeholder = "e.g. Computer Science"; }
  else                          { deptLabel.textContent = "Department / Team"; deptInput.placeholder = "e.g. Engineering"; }
}

// ── Camera ────────────────────────────────────────────────────────────────────
async function uStartCamera() {
  const startBtn = document.getElementById("uStartCamBtn");
  startBtn.disabled = true;
  setStatus("step3Status", "Accessing camera...", "inf");

  try {
    if (uStream) {
      uStream.getTracks().forEach(t => t.stop());
    }

    uStream = await navigator.mediaDevices.getUserMedia({ 
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } 
    });

    const vid = document.getElementById("uVideo");
    vid.style.display = "block"; // Show before play
    vid.srcObject = uStream;
    
    try {
      await vid.play();
    } catch (playErr) {
      console.warn("Video play error:", playErr);
    }

    document.getElementById("uCameraPlaceholder").style.display = "none";
    document.getElementById("uFaceOverlay").style.display       = "block";
    document.getElementById("uCaptureFaceBtn").disabled         = false;
    document.getElementById("uCaptureQuality").textContent      = "Ready";
    
    setStatus("step3Status", `Camera started. Capture at least ${U_REQUIRED} images.`, "inf");
  } catch(e) {
    console.error("Camera Error:", e);
    setStatus("step3Status", "Camera Error: " + (e.name === "NotAllowedError" ? "Permission Denied" : e.message), "err");
    startBtn.disabled = false;
  }
}

function uCaptureFrame() {
  const vid    = document.getElementById("uVideo");
  const canvas = document.getElementById("uCanvas");
  if (!vid.videoWidth) return;

  canvas.width  = vid.videoWidth;
  canvas.height = vid.videoHeight;
  canvas.getContext("2d").drawImage(vid, 0, 0);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
  uCaptured.push(dataUrl);

  const img = document.createElement("img");
  img.src = dataUrl;
  img.style.width = "60px";
  img.style.height = "60px";
  img.style.objectFit = "cover";
  img.style.borderRadius = "8px";
  document.getElementById("uThumbGrid").appendChild(img);

  const count = uCaptured.length;
  document.getElementById("uCaptureCount").textContent    = count;
  document.getElementById("uCaptureProgress").style.width = Math.min(100,(count/U_REQUIRED)*100)+"%";
  
  if (count < U_REQUIRED) {
    document.getElementById("uCaptureQuality").textContent = `${count}/${U_REQUIRED}`;
    setStatus("step3Status", `Captured ${count}. Need ${U_REQUIRED - count} more to proceed.`, "inf");
  } else {
    document.getElementById("uCaptureQuality").textContent = "✓ Complete";
    document.getElementById("uRegisterBtn").disabled = false;
    document.getElementById("uRegisterBtn").classList.add("pulse-btn");
    setStatus("step3Status", "✓ requirement met! You can now complete registration.", "ok");
  }
}

// ── Submit ────────────────────────────────────────────────────────────────────
async function uSubmitRegister() {
  if (uCaptured.length < U_REQUIRED) { 
    setStatus("step3Status",`Please capture your face image to proceed.`,"err"); 
    return; 
  }

  setStatus("step3Status","Creating your account, please wait…","inf");
  document.getElementById("uRegisterBtn").disabled = true;

  const payload = {
    name:             document.getElementById("uName").value.trim(),
    user_id:          document.getElementById("uId").value.trim(),
    email:            document.getElementById("uEmail").value.trim(),
    password:         document.getElementById("uPassword").value,
    institution_type: selectedInst,
    institution_name: document.getElementById("uInstName").value.trim(),
    department:       document.getElementById("uDept").value.trim(),
    images:           uCaptured
  };

  try {
    const res = await fetch("/api/user/register", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      setStatus("step3Status","✓ Registration successful! Redirecting…","ok");
      if (uStream) { uStream.getTracks().forEach(t => t.stop()); uStream = null; }
      setTimeout(() => { window.location.href = "/login"; }, 2000);
    } else {
      setStatus("step3Status","Error: "+data.message,"err");
      document.getElementById("uRegisterBtn").disabled = false;
    }
  } catch(e) {
    setStatus("step3Status","Network error: "+e.message,"err");
    document.getElementById("uRegisterBtn").disabled = false;
  }
}

// Init
goStep(1);
