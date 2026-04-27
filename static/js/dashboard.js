// dashboard.js — admin dashboard (updated with institution columns)

async function loadDashboard() {
  await Promise.all([loadStats(), loadAttendance(), loadUsers()]);
}

async function loadStats() {
  try {
    const [statsArr, allRecords] = await Promise.all([
      apiFetch("/api/stats"),
      apiFetch("/api/attendance")
    ]);

    document.getElementById("sc_users").textContent = statsArr.length;
    document.getElementById("sc_total").textContent = allRecords.length;

    const today = new Date().toISOString().split("T")[0];
    document.getElementById("sc_today").textContent = allRecords.filter(r => r.date === today).length;

    const avg = statsArr.length
      ? (statsArr.reduce((s,u) => s + u.percentage, 0) / statsArr.length).toFixed(1) : 0;
    document.getElementById("sc_avg").textContent = avg + "%";

    // Stats grid
    const grid = document.getElementById("statsGrid");
    if (!statsArr.length) {
      grid.innerHTML = '<div class="td-empty">No users registered yet.</div>'; return;
    }
    const instIcon = t => t==="school" ? 
      `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/School/3D/school_3d.png" width="20" style="vertical-align:middle;margin-right:4px"/>` : 
      (t==="college" ? `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Graduation%20cap/3D/graduation_cap_3d.png" width="20" style="vertical-align:middle;margin-right:4px"/>` : 
      `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Office%20building/3D/office_building_3d.png" width="20" style="vertical-align:middle;margin-right:4px"/>`);

    grid.innerHTML = statsArr.map(u => `
      <div class="user-stat-card">
        <div class="usc-header">
          <div>
            <div class="usc-name">${u.name}</div>
            <div class="usc-id">${u.user_id}</div>
            <div class="usc-inst">${instIcon(u.institution_type)} ${u.institution_name} · ${u.department}</div>
          </div>
          <div class="usc-pct">${u.percentage}%</div>
        </div>
        <div class="usc-bar-wrap"><div class="usc-bar" style="width:${u.percentage}%"></div></div>
        <div class="usc-meta">
          <span>${u.days_present} / ${u.total_days} days</span>
          <span>Joined ${u.registered_at?.split("T")[0] || "—"}</span>
        </div>
      </div>`).join("");
  } catch(e) { console.error(e); }
}

let allRows = [];
async function loadAttendance() {
  const date = document.getElementById("filterDate")?.value || "";
  try {
    // Fetch users to build a quick lookup for institution info
    const [rows, users] = await Promise.all([
      apiFetch(`/api/attendance?date=${date}`),
      apiFetch("/api/users")
    ]);
    allRows = rows;
    // Attach institution info
    const userMap = {};
    users.forEach(u => userMap[u.user_id] = u);
    allRows = rows.map(r => ({ ...r, ...(userMap[r.user_id] || {}) }));
    renderTable(allRows);
  } catch(e) {}
}

function renderTable(rows) {
  const tbody = document.getElementById("attendTbody");
  const instIcon = t => t==="school" ? 
      `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/School/3D/school_3d.png" width="18" style="vertical-align:middle;margin-right:4px"/>` : 
      (t==="college" ? `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Graduation%20cap/3D/graduation_cap_3d.png" width="18" style="vertical-align:middle;margin-right:4px"/>` : 
      `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Office%20building/3D/office_building_3d.png" width="18" style="vertical-align:middle;margin-right:4px"/>`);
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="td-empty">No records found</td></tr>';
    document.getElementById("rowCount").textContent = "0"; return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td><code style="font-size:.8rem;color:var(--cyan)">${r.user_id}</code></td>
      <td>${r.name}</td>
      <td style="font-size:.82rem">${r.institution_name ? instIcon(r.institution_type)+' '+r.institution_name : "—"}</td>
      <td>${r.date}</td>
      <td style="font-family:'Space Mono',monospace;font-size:.82rem">${r.time}</td>
      <td><span class="conf-badge">${r.confidence != null ? r.confidence + "%" : "—"}</span></td>
    </tr>`).join("");
  document.getElementById("rowCount").textContent = rows.length;
}

function filterTable() {
  const q = document.getElementById("searchInput").value.toLowerCase();
  renderTable(allRows.filter(r =>
    r.name.toLowerCase().includes(q) || r.user_id.toLowerCase().includes(q)
  ));
}

function clearFilter() {
  document.getElementById("filterDate").value  = "";
  document.getElementById("searchInput").value = "";
  loadAttendance();
}

async function loadUsers() {
  try {
    const users = await apiFetch("/api/users");
    const tbody = document.getElementById("usersTbody");
    const instIcon = t => t==="school" ? 
      `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/School/3D/school_3d.png" width="18" style="vertical-align:middle;margin-right:4px"/>` : 
      (t==="college" ? `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Graduation%20cap/3D/graduation_cap_3d.png" width="18" style="vertical-align:middle;margin-right:4px"/>` : 
      `<img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Office%20building/3D/office_building_3d.png" width="18" style="vertical-align:middle;margin-right:4px"/>`);
    if (!users.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="td-empty">No users registered.</td></tr>'; return;
    }
    tbody.innerHTML = users.map(u => `
      <tr>
        <td><code style="font-size:.8rem;color:var(--cyan)">${u.user_id}</code></td>
        <td>${u.name}</td>
        <td style="font-size:.82rem;color:var(--text-muted)">${u.email || "—"}</td>
        <td style="font-size:.82rem">${instIcon(u.institution_type)} ${u.institution_name || "—"}</td>
        <td style="font-size:.82rem;color:var(--text-muted)">${u.department || "—"}</td>
        <td style="font-size:.82rem;color:var(--text-muted)">${u.registered_at?.split("T")[0] || "—"}</td>
        <td>
          <button class="btn-danger" onclick="deleteUser('${u.user_id}','${u.name}')">
            <img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Wastebasket/3D/wastebasket_3d.png" width="18" style="vertical-align:middle;margin-right:4px"/> Delete
          </button>
        </td>
      </tr>`).join("");
  } catch(e) {}
}

async function deleteUser(uid, name) {
  if (!confirm(`Delete user "${name}" (${uid}) and all their attendance records?`)) return;
  try {
    const res = await apiFetch(`/api/users/${uid}`, { method: "DELETE" });
    if (res.success) await loadDashboard();
  } catch(e) { alert("Error deleting user."); }
}

function downloadCSV() {
  const date = document.getElementById("filterDate")?.value || "";
  window.location.href = `/api/download_csv?date=${date}`;
}

function switchTab(name, btn) {
  document.querySelectorAll(".tab-panel").forEach(p => p.style.display = "none");
  document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
  document.getElementById("tab-"+name).style.display = "block";
  if (btn) btn.classList.add("active");
  if (name === "stats") loadStats();
}

function gotoUsers() {
  const tabBtn = document.querySelector(".tab:nth-child(2)");
  switchTab('users', tabBtn);
}

function gotoAttendance() {
  const tabBtn = document.querySelector(".tab:nth-child(1)");
  clearFilter();
  switchTab('attendance', tabBtn);
}

function gotoAttendanceToday() {
  const tabBtn = document.querySelector(".tab:nth-child(1)");
  const today = new Date().toISOString().split("T")[0];
  const dateInput = document.getElementById("filterDate");
  if (dateInput) dateInput.value = today;
  switchTab('attendance', tabBtn);
  loadAttendance();
}

loadDashboard();
