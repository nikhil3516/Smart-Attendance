// train.js — model training UI

async function checkStatus() {
  try {
    const s = await apiFetch("/api/model_status");
    const dot  = document.getElementById("statusDot");
    const text = document.getElementById("statusText");

    document.getElementById("engineName").textContent =
      s.fr_available ? "face_recognition (dlib)" : "OpenCV LBPH";

    if (s.trained) {
      dot.className  = "status-dot ok";
      text.textContent = `Model ready — engine: ${s.method}`;
    } else {
      dot.className  = "status-dot idle";
      text.textContent = "No trained model found. Click Start Training.";
    }

    // Count dataset images
    const users = await apiFetch("/api/users");
    document.getElementById("totalUsers").textContent = users.length;
  } catch(e) {
    document.getElementById("statusText").textContent = "Could not reach server.";
  }
}

async function startTraining() {
  const btn = document.getElementById("trainBtn");
  const log = document.getElementById("trainLog");
  const entry = document.getElementById("logEntry");
  const bar   = document.getElementById("logBar");
  const dot   = document.getElementById("statusDot");

  btn.disabled = true;
  log.style.display = "block";
  dot.className = "status-dot training";

  const steps = [
    [10,  "Loading dataset images…"],
    [30,  "Detecting face regions…"],
    [60,  "Encoding feature vectors…"],
    [80,  "Saving model to disk…"],
    [100, "Done!"]
  ];

  // Animate progress while waiting for real response
  let si = 0;
  const timer = setInterval(() => {
    if (si < steps.length - 1) {
      bar.style.width   = steps[si][0] + "%";
      entry.textContent = steps[si][1];
      si++;
    }
  }, 600);

  try {
    const res = await apiFetch("/api/train", { method: "POST" });
    clearInterval(timer);
    if (res.success) {
      bar.style.width   = "100%";
      entry.textContent = "✓ " + res.message;
      document.getElementById("datasetImages").textContent = res.count || "—";
    } else {
      bar.style.width   = "30%";
      entry.textContent = "✗ " + res.message;
      entry.style.color = "var(--red)";
    }
  } catch(e) {
    clearInterval(timer);
    entry.textContent = "Network error: " + e.message;
    entry.style.color = "var(--red)";
  }

  btn.disabled = false;
  await checkStatus();
}

// Init
checkStatus();
