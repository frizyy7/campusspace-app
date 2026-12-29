// Konfigurasi URL Back-End HTTP dibaca dari Environment Variable (Twelve-Factor: Config)
const API_URL = (import.meta.env.VITE_API_URL || "https://campusspace-app.vercel.app/api").replace(/\/+$/, "");
const SESSION_KEY = "campusspace_user";
let currentUser = null;
let itemsCache = [];
let bookingsCache = [];
let usersCache = [];
let editingItemId = null;
let editingUserId = null;
let pendingDeleteAction = null;

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function openConfirmDelete(message, action) {
  pendingDeleteAction = action;
  document.getElementById("confirmDeleteMsg").textContent = message;
  document.getElementById("confirmDeleteModal").classList.remove("hidden");
}

function closeConfirmDelete() {
  pendingDeleteAction = null;
  document.getElementById("confirmDeleteModal").classList.add("hidden");
}

async function executeConfirmDelete() {
  const action = pendingDeleteAction;
  closeConfirmDelete();
  if (action) await action();
}

async function apiFetch(path, options = {}) {
  try {
    const method = (options.method || "GET").toUpperCase();
    const url = method === "GET"
      ? `${API_URL}${path}${path.includes("?") ? "&" : "?"}_t=${Date.now()}`
      : `${API_URL}${path}`;
    const res = await fetch(url, { cache: "no-store", ...options });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request gagal (${res.status})`);
    }
    return data;
  } catch (err) {
    showToast(err.message || "Gagal terhubung ke server backend", "error");
    return null;
  }
}

function switchAuth(mode) {
  document.getElementById("loginView").classList.toggle("hidden", mode !== "login");
  document.getElementById("registerView").classList.toggle("hidden", mode !== "register");
}

function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  btn.setAttribute("aria-label", show ? "Sembunyikan password" : "Tampilkan password");
  btn.innerHTML = show
    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
    : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
}

function enterDashboard(user) {
  currentUser = user;
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));

  document.getElementById("loginView").classList.add("hidden");
  document.getElementById("registerView").classList.add("hidden");
  document.getElementById("dashboardView").classList.remove("hidden");
  document.getElementById("currentUserLabel").textContent = `${currentUser.name} (${currentUser.role.toUpperCase()})`;
  const initials = currentUser.name.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
  document.getElementById("sidebarAvatar").textContent = initials || "U";
  document.getElementById("sidebarUserName").textContent = currentUser.name;
  document.getElementById("sidebarUserRole").textContent = currentUser.role.toUpperCase();

  const isAdmin = currentUser.role === "admin";
  document.getElementById("adminAddItemBtn").classList.toggle("hidden", !isAdmin);
  document.getElementById("usersSection").classList.toggle("hidden", !isAdmin);
  document.getElementById("navUsersBtn").classList.toggle("hidden", !isAdmin);

  switchPage("pageDashboard", document.getElementById("navDashboardBtn"), "Dashboard");
  loadDashboard();
}

function validateFields(fields, alertId = null) {
  const alertEl = alertId ? document.getElementById(alertId) : null;
  if (alertEl) alertEl.classList.add("hidden");

  const missing = [];
  for (const f of fields) {
    const el = document.getElementById(f.id);
    if (!el) continue;
    el.classList.remove("input-error");
    if (!el.dataset.boundClear) {
      el.addEventListener("input", () => el.classList.remove("input-error"));
      el.dataset.boundClear = "1";
    }
    if (!el.value.trim()) {
      el.classList.add("input-error");
      missing.push(f.label);
    }
  }

  if (missing.length > 0) {
    const msg = missing.length === 1
      ? `${missing[0]} belum terisi!`
      : `Field berikut belum terisi: ${missing.join(", ")}`;
    if (alertEl) {
      alertEl.textContent = msg;
      alertEl.classList.remove("hidden");
    } else {
      showToast(msg, "error");
    }
    const firstInvalid = fields.map(f => document.getElementById(f.id)).find(el => el && el.classList.contains("input-error"));
    firstInvalid?.focus();
    return false;
  }
  return true;
}

function quickDemoLogin(studentId, password) {
  document.getElementById("loginStudentId").value = studentId;
  document.getElementById("loginPassword").value = password;
  handleLogin();
}

async function handleLogin() {
  if (!validateFields([
    { id: "loginStudentId", label: "Student ID / Username" },
    { id: "loginPassword", label: "Password" }
  ], "loginAlert")) return;

  const student_id = document.getElementById("loginStudentId").value.trim();
  const password = document.getElementById("loginPassword").value.trim();
  const data = await apiFetch("/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ student_id, password })
  });
  if (!data) return;

  enterDashboard(data.user);
}

function checkPasswordRules(pw) {
  const rules = {
    ruleLen: pw.length >= 8,
    ruleCase: /[A-Z]/.test(pw) && /[a-z]/.test(pw),
    ruleNum: /[0-9]/.test(pw),
    ruleSym: /[^A-Za-z0-9]/.test(pw)
  };
  for (const [id, ok] of Object.entries(rules)) {
    document.getElementById(id)?.classList.toggle("valid", ok);
  }
  return Object.values(rules).every(Boolean);
}

function checkPasswordMatch() {
  const pw = document.getElementById("regPassword").value;
  const confirmEl = document.getElementById("regConfirmPassword");
  const msgEl = document.getElementById("regConfirmMsg");
  const confirmPw = confirmEl.value;

  if (!confirmPw) {
    confirmEl.classList.remove("input-error");
    msgEl.classList.add("hidden");
    return false;
  }

  const match = pw === confirmPw;
  confirmEl.classList.toggle("input-error", !match);
  msgEl.classList.remove("hidden");
  msgEl.className = match ? "field-success" : "field-error";
  msgEl.textContent = match ? "Password sudah sesuai" : "Password belum sesuai";
  return match;
}

async function handleRegister() {
  if (!validateFields([
    { id: "regName", label: "Nama Lengkap" },
    { id: "regStudentId", label: "Student ID (NIM)" },
    { id: "regPassword", label: "Password" },
    { id: "regConfirmPassword", label: "Konfirmasi Password" }
  ], "registerAlert")) return;

  const name = document.getElementById("regName").value.trim();
  const student_id = document.getElementById("regStudentId").value.trim();
  const password = document.getElementById("regPassword").value;
  const confirmPassword = document.getElementById("regConfirmPassword").value;

  if (!checkPasswordRules(password)) {
    const pwEl = document.getElementById("regPassword");
    const alertEl = document.getElementById("registerAlert");
    pwEl.classList.add("input-error");
    pwEl.focus();
    alertEl.textContent = "Password harus memenuhi semua kriteria (minimal 8 karakter, huruf besar & kecil, angka, dan simbol).";
    alertEl.classList.remove("hidden");
    return;
  }

  if (password !== confirmPassword) {
    const confirmEl = document.getElementById("regConfirmPassword");
    const alertEl = document.getElementById("registerAlert");
    confirmEl.classList.add("input-error");
    document.getElementById("regConfirmMsg").classList.remove("hidden");
    confirmEl.focus();
    alertEl.textContent = "Password belum sesuai";
    alertEl.classList.remove("hidden");
    return;
  }

  const data = await apiFetch("/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, student_id, password })
  });
  if (!data) return;

  showToast("Registrasi berhasil! Silakan login.", "success");
  document.getElementById("regName").value = "";
  document.getElementById("regStudentId").value = "";
  document.getElementById("regPassword").value = "";
  document.getElementById("regConfirmPassword").value = "";
  document.getElementById("regConfirmMsg").classList.add("hidden");
  checkPasswordRules("");
  document.getElementById("loginStudentId").value = student_id;
  document.getElementById("loginPassword").value = password;
  switchAuth("login");
}

function handleLogout() {
  currentUser = null;
  localStorage.removeItem(SESSION_KEY);
  toggleSidebar(false);
  resetItemForm();
  resetUserForm();
  document.getElementById("dashboardView").classList.add("hidden");
  switchAuth("login");
}

function toggleSidebarCollapse() {
  document.getElementById("appSidebar").classList.toggle("collapsed");
}

function toggleSidebar(force) {
  const sidebar = document.getElementById("appSidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  const shouldOpen = typeof force === "boolean" ? force : !sidebar.classList.contains("open");
  sidebar.classList.toggle("open", shouldOpen);
  backdrop.classList.toggle("open", shouldOpen);
}

function switchPage(pageId, btn, titleText) {
  document.querySelectorAll(".app-page").forEach(el => el.classList.add("hidden"));
  document.getElementById(pageId)?.classList.remove("hidden");
  if (btn) {
    document.querySelectorAll(".sidebar-nav .nav-btn").forEach(el => el.classList.remove("active"));
    btn.classList.add("active");
  }
  if (titleText) {
    document.getElementById("pageTitle").textContent = titleText;
  }
  toggleSidebar(false);
}

async function loadDashboard() {
  const [users, items, bookings] = await Promise.all([
    apiFetch("/users"),
    apiFetch("/items"),
    apiFetch("/bookings")
  ]);
  if (!users || !items || !bookings) return;

  usersCache = users;
  itemsCache = items;
  bookingsCache = bookings;

  // Default tanggal hari ini jika belum diisi
  const borrowDateEl = document.getElementById("borrowDate");
  if (!borrowDateEl.value) {
    borrowDateEl.value = new Date().toISOString().split("T")[0];
  }

  // Update KPI
  document.getElementById("kpiTotal").textContent = items.length;
  document.getElementById("kpiAvailable").textContent = items.filter(i => i.status === "Available").length;
  document.getElementById("kpiBorrowed").textContent = items.filter(i => i.status === "Borrowed").length;
  document.getElementById("kpiPending").textContent = bookings.filter(b => b.status === "Pending").length;

  // Populate Dropdowns
  const isAdmin = currentUser.role === "admin";
  const selectableUsers = isAdmin ? users : users.filter(u => u.user_id === currentUser.user_id);
  document.getElementById("userSelect").innerHTML = selectableUsers.map(u => `<option value="${u.user_id}">${u.name}</option>`).join("");
  document.getElementById("itemSelect").innerHTML = items.map(i => `<option value="${i.item_id}">${i.item_name} (${i.status})</option>`).join("");

  renderItemsTable();
  renderBookingsTable();

  // Render Table 3: Joined 3 Entities
  document.getElementById("joinedTable").innerHTML = bookings.length
    ? bookings.map(b => {
        const badgeClass = b.status === "Approved" ? "badge-approved" : "badge-pending";
        return `<tr>
          <td class="id-cell">${b.booking_id}</td>
          <td>${b.student_name} (${b.student_id})</td>
          <td>${b.item_name}</td>
          <td><span class="cat-pill">${b.category}</span></td>
          <td>${b.borrow_date}</td>
          <td><span class="badge ${badgeClass}">${b.status}</span></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="6" class="empty-state">Belum ada riwayat peminjaman.</td></tr>`;

  // Render Table 4: Users (Admin)
  if (isAdmin) {
    document.getElementById("usersTable").innerHTML = users.length
      ? users.map(u => `
          <tr>
            <td class="id-cell">${u.user_id}</td>
            <td>${u.name}</td>
            <td>${u.student_id}</td>
            <td><span class="cat-pill">${u.role}</span></td>
            <td>
              <div class="action-group">
                <button class="secondary" onclick="startEditUser('${u.user_id}')">Edit</button>
                ${u.user_id !== currentUser.user_id ? `<button class="danger" onclick="deleteUser('${u.user_id}')">Hapus</button>` : ""}
              </div>
            </td>
          </tr>
        `).join("")
      : `<tr><td colspan="5" class="empty-state">Belum ada pengguna terdaftar.</td></tr>`;
  }
}

function renderItemsTable() {
  const isAdmin = currentUser?.role === "admin";
  const q = (document.getElementById("itemSearch")?.value || "").toLowerCase();
  const cat = document.getElementById("itemFilterCategory")?.value || "";
  const st = document.getElementById("itemFilterStatus")?.value || "";

  const filtered = itemsCache.filter(i =>
    (!q || i.item_name.toLowerCase().includes(q) || i.item_id.toLowerCase().includes(q)) &&
    (!cat || i.category === cat) &&
    (!st || i.status === st)
  );

  document.getElementById("itemsTable").innerHTML = filtered.length
    ? filtered.map(i => {
        const badgeClass = i.status === "Available" ? "badge-available" : "badge-borrowed";
        const actionBtn = isAdmin
          ? `<div class="action-group">
               <button class="secondary" onclick="startEditItem('${i.item_id}')">Edit</button>
               <button class="danger" onclick="deleteItem('${i.item_id}')">Del</button>
             </div>`
          : `<button ${i.status !== "Available" ? "disabled" : ""} onclick="quickSelectItem('${i.item_id}')">Pinjam</button>`;
        return `<tr>
          <td class="id-cell">${i.item_id}</td>
          <td>${i.item_name}</td>
          <td><span class="cat-pill">${i.category}</span></td>
          <td><span class="badge ${badgeClass}">${i.status}</span></td>
          <td>${actionBtn}</td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="5" class="empty-state">Tidak ada aset yang sesuai filter.</td></tr>`;
}

function renderBookingsTable() {
  const isAdmin = currentUser?.role === "admin";
  const q = (document.getElementById("bookingSearch")?.value || "").toLowerCase();
  const st = document.getElementById("bookingFilterStatus")?.value || "";

  const filtered = bookingsCache.filter(b =>
    (!q || b.booking_id.toLowerCase().includes(q) || b.student_name.toLowerCase().includes(q) || b.item_name.toLowerCase().includes(q)) &&
    (!st || b.status === st)
  );

  document.getElementById("bookingsTable").innerHTML = filtered.length
    ? filtered.map(b => {
        const badgeClass = b.status === "Approved" ? "badge-approved" : "badge-pending";
        const approveBtn = (isAdmin && b.status === "Pending")
          ? `<button class="success" onclick="approveBooking('${b.booking_id}')">Approve</button>`
          : "";
        const canCancel = isAdmin || b.user_id === currentUser.user_id;
        const cancelBtn = canCancel
          ? `<button class="danger" onclick="cancelBooking('${b.booking_id}')">Cancel</button>`
          : "";
        const actions = (approveBtn || cancelBtn) ? `<div class="action-group">${approveBtn}${cancelBtn}</div>` : "-";
        return `<tr>
          <td class="id-cell">${b.booking_id}</td>
          <td>${b.student_name}</td>
          <td>${b.item_name}</td>
          <td>${b.borrow_date}</td>
          <td><span class="badge ${badgeClass}">${b.status}</span></td>
          <td>${actions}</td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="6" class="empty-state">Tidak ada pengajuan peminjaman.</td></tr>`;
}

function quickSelectItem(itemId) {
  document.getElementById("itemSelect").value = itemId;
  switchPage("pageBookings", document.getElementById("navBookingsBtn"), "Peminjaman");
  openBookingModal();
}

// CRUD ITEMS (MODAL)
function openItemModal() {
  resetItemForm();
  document.getElementById("itemModal").classList.remove("hidden");
}

function closeItemModal() {
  resetItemForm();
  document.getElementById("itemModal").classList.add("hidden");
}

function startEditItem(id) {
  const item = itemsCache.find(i => i.item_id === id);
  if (!item) return;
  editingItemId = id;
  document.getElementById("itemModalTitle").textContent = "Edit Aset";
  document.getElementById("itemName").value = item.item_name;
  document.getElementById("itemCategory").value = item.category;
  document.getElementById("itemStatus").value = item.status;
  document.getElementById("itemStatusGroup").classList.remove("hidden");
  document.getElementById("itemSubmitBtn").textContent = "Update";
  document.getElementById("itemModal").classList.remove("hidden");
}

function resetItemForm() {
  editingItemId = null;
  document.getElementById("itemModalTitle").textContent = "Tambah Aset";
  document.getElementById("itemName").value = "";
  document.getElementById("itemCategory").value = "Electronics";
  document.getElementById("itemStatus").value = "Available";
  document.getElementById("itemStatusGroup").classList.add("hidden");
  document.getElementById("itemSubmitBtn").textContent = "Simpan";
}

async function saveItem() {
  if (!validateFields([{ id: "itemName", label: "Nama Aset / Ruangan" }])) return;

  const item_name = document.getElementById("itemName").value.trim();
  const category = document.getElementById("itemCategory").value;
  const status = document.getElementById("itemStatus").value;

  const data = editingItemId
    ? await apiFetch(`/items/${editingItemId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_name, category, status })
      })
    : await apiFetch("/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_name, category })
      });

  if (!data) return;
  showToast(editingItemId ? "Aset berhasil diperbarui" : "Aset berhasil ditambahkan", "success");
  closeItemModal();
  loadDashboard();
}

function deleteItem(id) {
  openConfirmDelete(`Apakah Anda yakin ingin menghapus aset "${id}"?`, async () => {
    const data = await apiFetch(`/items/${id}`, { method: "DELETE" });
    if (!data) return;
    showToast(`Aset ${id} berhasil dihapus`, "success");
    if (editingItemId === id) closeItemModal();
    loadDashboard();
  });
}

// CRUD BOOKINGS (MODAL)
function openBookingModal() {
  const borrowDateEl = document.getElementById("borrowDate");
  if (!borrowDateEl.value) {
    borrowDateEl.value = new Date().toISOString().split("T")[0];
  }
  document.getElementById("bookingModal").classList.remove("hidden");
}

function closeBookingModal() {
  document.getElementById("bookingModal").classList.add("hidden");
}

async function addBooking() {
  if (!validateFields([
    { id: "borrowDate", label: "Tanggal Pinjam" }
  ])) return;

  const user_id = document.getElementById("userSelect").value;
  const item_id = document.getElementById("itemSelect").value;
  const borrow_date = document.getElementById("borrowDate").value;
  const data = await apiFetch("/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id, item_id, borrow_date })
  });
  if (!data) return;
  showToast("Pengajuan peminjaman berhasil dikirim", "success");
  closeBookingModal();
  loadDashboard();
}

async function approveBooking(id) {
  const data = await apiFetch(`/bookings/${id}/approve`, { method: "PUT" });
  if (data) {
    showToast(`Booking ${id} disetujui`, "success");
    loadDashboard();
  }
}

function cancelBooking(id) {
  openConfirmDelete(`Apakah Anda yakin ingin membatalkan & menghapus booking "${id}"?`, async () => {
    const data = await apiFetch(`/bookings/${id}`, { method: "DELETE" });
    if (data) {
      showToast(`Booking ${id} dibatalkan`, "success");
      loadDashboard();
    }
  });
}

// CRUD USERS (ADMIN MODAL)
function openUserModal() {
  resetUserForm();
  document.getElementById("userModal").classList.remove("hidden");
}

function closeUserModal() {
  resetUserForm();
  document.getElementById("userModal").classList.add("hidden");
}

function checkUserPasswordRules(pw) {
  const rules = {
    userRuleLen: pw.length >= 8,
    userRuleCase: /[A-Z]/.test(pw) && /[a-z]/.test(pw),
    userRuleNum: /[0-9]/.test(pw),
    userRuleSym: /[^A-Za-z0-9]/.test(pw)
  };
  for (const [id, ok] of Object.entries(rules)) {
    document.getElementById(id)?.classList.toggle("valid", ok);
  }
  return Object.values(rules).every(Boolean);
}

function startEditUser(id) {
  const user = usersCache.find(u => u.user_id === id);
  if (!user) return;
  editingUserId = id;
  document.getElementById("userModalTitle").textContent = "Edit Pengguna";
  document.getElementById("userName").value = user.name;
  document.getElementById("userStudentId").value = user.student_id;
  document.getElementById("userPassword").value = "";
  document.getElementById("userPassword").placeholder = "Password baru (opsional)";
  checkUserPasswordRules("");
  document.getElementById("userRole").value = user.role;
  document.getElementById("userSubmitBtn").textContent = "Update";
  document.getElementById("userModal").classList.remove("hidden");
}

function resetUserForm() {
  editingUserId = null;
  document.getElementById("userModalTitle").textContent = "Tambah Pengguna";
  document.getElementById("userName").value = "";
  document.getElementById("userStudentId").value = "";
  document.getElementById("userPassword").value = "";
  document.getElementById("userPassword").placeholder = "Password";
  checkUserPasswordRules("");
  document.getElementById("userRole").value = "student";
  document.getElementById("userSubmitBtn").textContent = "Simpan";
}

async function saveUser() {
  const checks = editingUserId
    ? [{ id: "userName", label: "Nama Lengkap" }, { id: "userStudentId", label: "Student ID (NIM)" }]
    : [{ id: "userName", label: "Nama Lengkap" }, { id: "userStudentId", label: "Student ID (NIM)" }, { id: "userPassword", label: "Password" }];
  if (!validateFields(checks)) return;

  const name = document.getElementById("userName").value.trim();
  const student_id = document.getElementById("userStudentId").value.trim();
  const password = document.getElementById("userPassword").value;
  const role = document.getElementById("userRole").value;

  if ((!editingUserId || password.trim()) && !checkUserPasswordRules(password)) {
    const pwEl = document.getElementById("userPassword");
    pwEl.classList.add("input-error");
    pwEl.focus();
    showToast("Password harus memenuhi semua kriteria (minimal 8 karakter, huruf besar & kecil, angka, dan simbol).", "error");
    return;
  }

  const data = editingUserId
    ? await apiFetch(`/users/${editingUserId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, student_id, password, role })
      })
    : await apiFetch("/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, student_id, password: password || "123", role })
      });

  if (!data) return;
  if (editingUserId && currentUser && editingUserId === currentUser.user_id) {
    currentUser = { ...currentUser, ...data };
    localStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
    document.getElementById("currentUserLabel").textContent = `${currentUser.name} (${currentUser.role.toUpperCase()})`;
  }
  showToast(editingUserId ? "Pengguna berhasil diperbarui" : "Pengguna berhasil ditambahkan", "success");
  closeUserModal();
  loadDashboard();
}

function deleteUser(id) {
  openConfirmDelete(`Apakah Anda yakin ingin menghapus pengguna "${id}"?`, async () => {
    const data = await apiFetch(`/users/${id}`, { method: "DELETE" });
    if (!data) return;
    showToast(`Pengguna ${id} berhasil dihapus`, "success");
    if (editingUserId === id) closeUserModal();
    loadDashboard();
  });
}

// Ekspos handler ke window agar dapat dipanggil dari atribut HTML (onclick/oninput/onchange)
Object.assign(window, {
  switchAuth,
  togglePassword,
  quickDemoLogin,
  handleLogin,
  checkPasswordRules,
  checkPasswordMatch,
  handleRegister,
  handleLogout,
  toggleSidebarCollapse,
  toggleSidebar,
  switchPage,
  renderItemsTable,
  renderBookingsTable,
  quickSelectItem,
  openItemModal,
  closeItemModal,
  startEditItem,
  resetItemForm,
  saveItem,
  deleteItem,
  openBookingModal,
  closeBookingModal,
  addBooking,
  approveBooking,
  cancelBooking,
  openUserModal,
  closeUserModal,
  checkUserPasswordRules,
  startEditUser,
  resetUserForm,
  saveUser,
  deleteUser,
  openConfirmDelete,
  closeConfirmDelete,
  executeConfirmDelete
});

// Pulihkan sesi login otomatis saat halaman di-refresh
function restoreSession() {
  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.user_id) {
        enterDashboard(parsed);
      }
    } catch {
      localStorage.removeItem(SESSION_KEY);
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", restoreSession);
} else {
  restoreSession();
}
