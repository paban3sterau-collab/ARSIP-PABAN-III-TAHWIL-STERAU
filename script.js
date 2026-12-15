const STORAGE_KEYS = {
  ARCHIVES: "paban3_sterau_archives_v1",
  PASSWORD_HASH: "paban3_sterau_admin_hash_v1",
  WORKER_URL: "paban3_sterau_worker_url_v1"
};

const DEFAULT_ADMIN_ID = "paban3sterau";
const DEFAULT_ADMIN_PASSWORD = "paban3sterau";
const DEFAULT_WORKER_URL = ""; // Isi dengan URL Cloudflare Worker Anda, contoh: "https://arsip-paban3.subdomain.workers.dev"

const INITIAL_ARCHIVES = [
  {
    id: "seed-semarak-01",
    category: "SEMARAK DIRGANTARA",
    title: "Pameran Kedirgantaraan & Pembinaan Potensi Wilayah",
    date: "2026-08-17",
    status: "Terverifikasi",
    location: "Kodau I / Wilayah Binaan",
    docNumber: "Sprin/Paban-III/VIII/2026",
    emblem: "Lambang_Koopsau_I.png.PNG",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Pelaksanaan kegiatan Semarak Dirgantara terpadu dengan edukasi kedirgantaraan, bakti teritorial, dan partisipasi masyarakat sekitar."
  },
  {
    id: "seed-bintahwil-01",
    category: "BINTAHWIL",
    title: "Pembinaan Ketahanan Wilayah & Kemanunggalan TNI AU",
    date: "2026-09-10",
    status: "Terverifikasi",
    location: "Jajaran Kodau II & Wilayah Binaan",
    docNumber: "Lap/Bintahwil/Paban-III/IX/2026",
    emblem: "Lambang_Kodau II_.png",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Monitoring dan pembinaan teritorial wilayah pertahanan udara serta penguatan komunikasi sosial di daerah binaan."
  },
  {
    id: "seed-pangan-01",
    category: "KETAHANAN PANGAN",
    title: "Kompilasi & Evaluasi Ketahanan Pangan Wilayah Kodau",
    date: "2026-10-22",
    status: "Terverifikasi",
    location: "Kodau I, Kodau II, dan Kodau III",
    docNumber: "Ren/Hanpangan/Paban-III/X/2026",
    emblem: "Lambang_Kodau III_.png",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Pendataan dan evaluasi komoditas unggulan, lahan produktif, serta dukungan ketahanan pangan satuan jajaran TNI AU."
  },
  {
    id: "seed-juknis-01",
    category: "ARSIP JUKNIS",
    title: "Petunjuk Teknis Pelaporan & Pendataan Program Tahwil",
    date: "2026-11-05",
    status: "Terverifikasi",
    location: "Mabesau / Sterau (Paban III/Tahwil)",
    docNumber: "Juknis/04/Paban-III/XI/2026",
    emblem: "logo-sbp.png",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Standarisasi format laporan berkala, validasi data satuan, dan tata kelola arsip kegiatan program Paban III/Tahwil."
  },
  {
    id: "seed-doktrin-01",
    category: "DOKTRIN KOMPI PRODUKSI KETAHANAN PANGAN",
    title: "Doktrin & Pedoman Operasional Kompi Produksi Ketahanan Pangan",
    date: "2026-12-01",
    status: "Berjalan",
    location: "Satuan Kompi Produksi Ketahanan Pangan TNI AU",
    docNumber: "Doktrin/Komprod-KP/Paban-III/XII/2026",
    emblem: "logo-sbp.png",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Pedoman organisasi, tugas pokok, dan mekanisme produksi pangan terstruktur pada Kompi Produksi Ketahanan Pangan."
  }
];

let state = {
  archives: [],
  selectedCategory: "ALL",
  searchQuery: "",
  selectedStatus: "ALL",
  isAdmin: false,
  activeAdminId: "",
  workerUrl: "",
  isSyncing: false
};

async function sha256(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function ensurePasswordHash() {
  let storedHash = localStorage.getItem(STORAGE_KEYS.PASSWORD_HASH);
  if (!storedHash) {
    storedHash = await sha256(DEFAULT_ADMIN_PASSWORD);
    localStorage.setItem(STORAGE_KEYS.PASSWORD_HASH, storedHash);
  }
  return storedHash;
}

function saveLocalArchives(items) {
  try {
    localStorage.setItem(STORAGE_KEYS.ARCHIVES, JSON.stringify(items));
  } catch (err) {
    console.warn("Penyimpanan localStorage penuh akibat ukuran lampiran:", err);
  }
}

function loadLocalArchives() {
  const raw = localStorage.getItem(STORAGE_KEYS.ARCHIVES);
  if (!raw) {
    saveLocalArchives(INITIAL_ARCHIVES);
    return [...INITIAL_ARCHIVES];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...INITIAL_ARCHIVES];
  } catch {
    return [...INITIAL_ARCHIVES];
  }
}

function getWorkerBaseUrl() {
  const saved = (localStorage.getItem(STORAGE_KEYS.WORKER_URL) || DEFAULT_WORKER_URL).trim();
  return saved.replace(/\/+$/, "");
}

function setSyncBadge(isOnline, label) {
  const badge = document.getElementById("syncBadge");
  const text = document.getElementById("syncText");
  if (!badge || !text) return;
  badge.classList.toggle("online", isOnline);
  badge.classList.toggle("offline", !isOnline);
  text.textContent = label;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function syncWithWorker(pushLocalIfNeeded = false) {
  if (state.isSyncing) return false;
  const baseUrl = getWorkerBaseUrl();
  state.workerUrl = baseUrl;

  if (!baseUrl) {
    setSyncBadge(false, "Mode Lokal");
    return false;
  }

  state.isSyncing = true;
  setSyncBadge(false, "Menyinkronkan...");

  try {
    const res = await fetchWithTimeout(`${baseUrl}/api/arsip`, { method: "GET" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const remoteItems = Array.isArray(payload) ? payload : payload?.data;

    if (Array.isArray(remoteItems)) {
      if (remoteItems.length === 0 && pushLocalIfNeeded && state.archives.length > 0) {
        await pushAllToWorker(state.archives);
      } else if (remoteItems.length > 0) {
        state.archives = remoteItems;
        saveLocalArchives(state.archives);
      }
      setSyncBadge(true, "Worker Terhubung");
      renderAll();
      return true;
    }
    throw new Error("Format data tidak sesuai");
  } catch (err) {
    console.warn("Sinkronisasi Worker gagal, gunakan cache lokal:", err);
    setSyncBadge(false, "Lokal (Worker Offline)");
    return false;
  } finally {
    state.isSyncing = false;
  }
}

async function pushAllToWorker(items) {
  const baseUrl = getWorkerBaseUrl();
  if (!baseUrl) return false;
  try {
    const res = await fetchWithTimeout(`${baseUrl}/api/arsip`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: items })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setSyncBadge(true, "Worker Terhubung");
    return true;
  } catch (err) {
    console.warn("Gagal mengirim data ke Worker:", err);
    setSyncBadge(false, "Lokal (Worker Offline)");
    return false;
  }
}

async function upsertArchiveToWorker(item) {
  const baseUrl = getWorkerBaseUrl();
  if (!baseUrl) return false;
  try {
    const res = await fetchWithTimeout(`${baseUrl}/api/arsip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setSyncBadge(true, "Worker Terhubung");
    return true;
  } catch (err) {
    console.warn("Gagal menyimpan item ke Worker:", err);
    setSyncBadge(false, "Lokal (Worker Offline)");
    return false;
  }
}

async function deleteArchiveFromWorker(id) {
  const baseUrl = getWorkerBaseUrl();
  if (!baseUrl) return false;
  try {
    const res = await fetchWithTimeout(`${baseUrl}/api/arsip/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setSyncBadge(true, "Worker Terhubung");
    return true;
  } catch (err) {
    console.warn("Gagal menghapus item di Worker:", err);
    setSyncBadge(false, "Lokal (Worker Offline)");
    return false;
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file lampiran."));
    reader.readAsDataURL(file);
  });
}

function updateStats() {
  const total = state.archives.length;
  const countBy = (cat) => state.archives.filter((item) => item.category === cat).length;

  document.getElementById("statTotal").textContent = total;
  document.getElementById("statSemarak").textContent = countBy("SEMARAK DIRGANTARA");
  document.getElementById("statBintahwil").textContent = countBy("BINTAHWIL");
  document.getElementById("statPangan").textContent = countBy("KETAHANAN PANGAN");
  document.getElementById("statDoktrin").textContent =
    countBy("ARSIP JUKNIS") + countBy("DOKTRIN KOMPI PRODUKSI KETAHANAN PANGAN");
}

function getFilteredArchives() {
  const q = state.searchQuery.trim().toLowerCase();

  return state.archives.filter((item) => {
    const matchCategory =
      state.selectedCategory === "ALL" || item.category === state.selectedCategory;
    const matchStatus =
      state.selectedStatus === "ALL" || item.status === state.selectedStatus;
    const hay = [
      item.category,
      item.title,
      item.location,
      item.docNumber,
      item.fileName,
      item.description,
      item.date
    ]
      .join(" ")
      .toLowerCase();
    const matchSearch = !q || hay.includes(q);
    return matchCategory && matchStatus && matchSearch;
  });
}

function renderArchives() {
  const container = document.getElementById("archiveList");
  const filtered = getFilteredArchives();

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>Tidak ada arsip kegiatan yang sesuai dengan filter saat ini.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((item) => {
      const statusClass = `badge-status-${String(item.status || "Draft").toLowerCase()}`;
      const emblemSrc = escapeHtml(item.emblem || "logo-sbp.png");
      const hasFile = Boolean(item.fileDataUrl && item.fileName);

      return `
        <article class="archive-card">
          <div>
            <div class="card-top">
              <div class="card-emblem">
                <img src="${emblemSrc}" alt="Lambang" onerror="this.src='logo-sbp.png';" />
              </div>
              <div class="badge-group">
                <span class="badge badge-cat">${escapeHtml(item.category)}</span>
                <span class="badge ${statusClass}">${escapeHtml(item.status || "Draft")}</span>
              </div>
            </div>

            <h3 class="card-title">${escapeHtml(item.title)}</h3>
            <div class="card-meta">
              <span><strong>Tanggal:</strong> ${escapeHtml(item.date || "-")}</span>
              <span><strong>Satuan/Lokasi:</strong> ${escapeHtml(item.location || "-")}</span>
              <span><strong>No. Dokumen:</strong> ${escapeHtml(item.docNumber || "-")}</span>
            </div>
            <p class="card-desc">${escapeHtml(item.description)}</p>

            ${
              hasFile
                ? `<div class="file-chip">Lampiran: <strong>${escapeHtml(item.fileName)}</strong></div>`
                : `<div class="file-chip" style="color: var(--text-muted); border-color: rgba(255,255,255,0.1);">Belum ada file terlampir</div>`
            }
          </div>

          <div class="card-footer">
            <div class="card-actions-left">
              <button type="button" class="btn btn-secondary btn-sm" onclick="openDetailModal('${escapeHtml(item.id)}')">
                Detail
              </button>
              ${
                hasFile
                  ? `
                    <button type="button" class="btn btn-primary btn-sm" onclick="reviewArchiveFile('${escapeHtml(item.id)}')">
                      Review File
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm" onclick="downloadArchiveFile('${escapeHtml(item.id)}')">
                      Download
                    </button>
                  `
                  : ""
              }
            </div>

            ${
              state.isAdmin
                ? `
                  <div class="card-actions-right">
                    <button type="button" class="btn btn-warning btn-sm" onclick="startEditArchive('${escapeHtml(item.id)}')">
                      Edit
                    </button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="removeArchive('${escapeHtml(item.id)}')">
                      Hapus
                    </button>
                  </div>
                `
                : ""
            }
          </div>
        </article>
      `;
    })
    .join("");
}

function updateAdminUI() {
  const panel = document.getElementById("adminPanel");
  const toggleBtn = document.getElementById("btnAdminToggle");
  const sessionInfo = document.getElementById("adminSessionInfo");

  if (state.isAdmin) {
    panel.classList.remove("hidden");
    toggleBtn.textContent = "Admin Aktif";
    if (sessionInfo) {
      sessionInfo.innerHTML = `Sesi Admin Aktif (<strong>${escapeHtml(state.activeAdminId)}</strong>) — Perubahan otomatis disimpan &amp; disinkronkan.`;
    }
  } else {
    panel.classList.add("hidden");
    toggleBtn.textContent = "Login Admin";
    resetArchiveForm();
  }
  renderArchives();
}

function renderAll() {
  updateStats();
  renderArchives();
}

function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

window.openDetailModal = function (id) {
  const item = state.archives.find((a) => a.id === id);
  if (!item) return;

  const hasFile = Boolean(item.fileDataUrl && item.fileName);

  document.getElementById("detailTitle").textContent = item.title;
  document.getElementById("detailBody").innerHTML = `
    <p><strong>Kategori Program:</strong> ${escapeHtml(item.category)}</p>
    <p><strong>Tanggal Kegiatan / Dokumen:</strong> ${escapeHtml(item.date || "-")}</p>
    <p><strong>Status:</strong> ${escapeHtml(item.status || "-")}</p>
    <p><strong>Satuan / Lokasi:</strong> ${escapeHtml(item.location || "-")}</p>
    <p><strong>Nomor Surat / Juknis / Doktrin:</strong> ${escapeHtml(item.docNumber || "-")}</p>
    <p><strong>File Lampiran:</strong> ${hasFile ? escapeHtml(item.fileName) : "Tidak ada file"}</p>
    <hr style="border-color: rgba(255,255,255,0.12);" />
    <p><strong>Uraian / Ringkasan:</strong></p>
    <p>${escapeHtml(item.description)}</p>
  `;

  document.getElementById("detailModalActions").innerHTML = `
    ${
      hasFile
        ? `
          <button type="button" class="btn btn-primary" onclick="closeModal('detailModal'); reviewArchiveFile('${escapeHtml(item.id)}');">
            Review File
          </button>
          <button type="button" class="btn btn-secondary" onclick="downloadArchiveFile('${escapeHtml(item.id)}')">
            Download File
          </button>
        `
        : ""
    }
    <button type="button" class="btn btn-secondary" onclick="closeModal('detailModal')">Tutup</button>
  `;

  openModal("detailModal");
};

window.reviewArchiveFile = function (id) {
  const item = state.archives.find((a) => a.id === id);
  if (!item || !item.fileDataUrl) {
    alert("Tidak ada file lampiran untuk direview.");
    return;
  }

  const mime = String(item.fileType || "").toLowerCase();
  const nameLower = String(item.fileName || "").toLowerCase();

  document.getElementById("reviewTitle").textContent = `Review: ${item.fileName || "Lampiran"}`;

  let previewHtml = "";
  if (mime.startsWith("image/") || /\.(png|jpg|jpeg|webp|gif)$/.test(nameLower)) {
    previewHtml = `<img src="${item.fileDataUrl}" alt="${escapeHtml(item.fileName)}" class="review-image" />`;
  } else if (mime === "application/pdf" || nameLower.endsWith(".pdf")) {
    previewHtml = `<iframe src="${item.fileDataUrl}" title="${escapeHtml(item.fileName)}" class="review-frame"></iframe>`;
  } else if (
    mime.startsWith("text/") ||
    mime.includes("json") ||
    /\.(txt|csv|json|md|log)$/.test(nameLower)
  ) {
    try {
      const base64Part = item.fileDataUrl.split(",")[1] || "";
      const decodedText = decodeURIComponent(escape(atob(base64Part)));
      previewHtml = `<pre class="review-text">${escapeHtml(decodedText)}</pre>`;
    } catch {
      previewHtml = `<iframe src="${item.fileDataUrl}" title="${escapeHtml(item.fileName)}" class="review-frame"></iframe>`;
    }
  } else {
    previewHtml = `
      <div class="empty-state">
        <p>Pratinjau langsung belum tersedia untuk tipe file <strong>${escapeHtml(item.fileName)}</strong>.</p>
        <p style="margin-top:6px;">Silakan klik <strong>Download File</strong> untuk membuka file di aplikasi bawaan perangkat Anda.</p>
      </div>
    `;
  }

  document.getElementById("reviewBody").innerHTML = previewHtml;
  document.getElementById("reviewModalActions").innerHTML = `
    <button type="button" class="btn btn-primary" onclick="downloadArchiveFile('${escapeHtml(item.id)}')">
      Download File
    </button>
    <button type="button" class="btn btn-secondary" onclick="closeModal('reviewModal')">Tutup</button>
  `;

  openModal("reviewModal");
};

window.downloadArchiveFile = function (id) {
  const item = state.archives.find((a) => a.id === id);
  if (!item || !item.fileDataUrl) {
    alert("File lampiran tidak tersedia.");
    return;
  }

  const link = document.createElement("a");
  link.href = item.fileDataUrl;
  link.download = item.fileName || "lampiran-arsip";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

window.startEditArchive = function (id) {
  if (!state.isAdmin) return;
  const item = state.archives.find((a) => a.id === id);
  if (!item) return;

  document.getElementById("editId").value = item.id;
  document.getElementById("programCategory").value = item.category;
  document.getElementById("activityDate").value = item.date || "";
  document.getElementById("statusBadge").value = item.status || "Terverifikasi";
  document.getElementById("activityTitle").value = item.title || "";
  document.getElementById("locationUnit").value = item.location || "";
  document.getElementById("docNumber").value = item.docNumber || "";
  document.getElementById("emblemPreset").value = item.emblem || "logo-sbp.png";
  document.getElementById("description").value = item.description || "";

  document.getElementById("existingFileDataUrl").value = item.fileDataUrl || "";
  document.getElementById("existingFileName").value = item.fileName || "";
  document.getElementById("existingFileType").value = item.fileType || "";
  document.getElementById("fileAttachment").value = "";

  document.getElementById("currentAttachmentLabel").textContent = item.fileName
    ? `File saat ini: ${item.fileName} (pilih file baru jika ingin mengganti)`
    : "Belum ada file dipilih.";

  document.getElementById("formTitle").textContent = "Edit Arsip Kegiatan";
  document.getElementById("btnSubmitForm").textContent = "Perbarui Arsip";
  document.getElementById("btnCancelEdit").classList.remove("hidden");
  document.getElementById("adminPanel").scrollIntoView({ behavior: "smooth" });
};

window.removeArchive = async function (id) {
  if (!state.isAdmin) return;
  const target = state.archives.find((a) => a.id === id);
  if (!target) return;

  if (!confirm(`Hapus arsip "${target.title}"?`)) return;

  state.archives = state.archives.filter((a) => a.id !== id);
  saveLocalArchives(state.archives);
  renderAll();
  await deleteArchiveFromWorker(id);
};

function resetArchiveForm() {
  document.getElementById("archiveForm").reset();
  document.getElementById("editId").value = "";
  document.getElementById("existingFileDataUrl").value = "";
  document.getElementById("existingFileName").value = "";
  document.getElementById("existingFileType").value = "";
  document.getElementById("currentAttachmentLabel").textContent =
    "Belum ada file dipilih (maks. disarankan < 2.5 MB untuk sinkronisasi KV).";
  document.getElementById("formTitle").textContent = "Tambah Arsip Kegiatan Baru";
  document.getElementById("btnSubmitForm").textContent = "Simpan Arsip";
  document.getElementById("btnCancelEdit").classList.add("hidden");
}

function bindEvents() {
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll(".modal").forEach((modal) => {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
  });

  document.querySelectorAll(".cat-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".cat-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.selectedCategory = btn.dataset.category;
      renderArchives();
    });
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderArchives();
  });

  document.getElementById("statusFilter").addEventListener("change", (e) => {
    state.selectedStatus = e.target.value;
    renderArchives();
  });

  document.getElementById("fileAttachment").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    const label = document.getElementById("currentAttachmentLabel");
    if (!file) {
      const existingName = document.getElementById("existingFileName").value;
      label.textContent = existingName
        ? `File saat ini: ${existingName}`
        : "Belum ada file dipilih (maks. disarankan < 2.5 MB untuk sinkronisasi KV).";
      return;
    }
    const sizeKb = (file.size / 1024).toFixed(1);
    label.textContent = `File terpilih: ${file.name} (${sizeKb} KB)`;
  });

  document.getElementById("btnAdminToggle").addEventListener("click", () => {
    if (state.isAdmin) {
      document.getElementById("adminPanel").classList.remove("hidden");
      return;
    }
    document.getElementById("loginError").classList.add("hidden");
    document.getElementById("adminIdInput").value = "";
    document.getElementById("adminPasswordInput").value = "";
    openModal("loginModal");
    document.getElementById("adminIdInput").focus();
  });

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inputId = document.getElementById("adminIdInput").value.trim();
    const inputPass = document.getElementById("adminPasswordInput").value;
    const expectedHash = await ensurePasswordHash();
    const inputHash = await sha256(inputPass);

    if (inputId === DEFAULT_ADMIN_ID && inputHash === expectedHash) {
      state.isAdmin = true;
      state.activeAdminId = inputId;
      closeModal("loginModal");
      updateAdminUI();
    } else {
      document.getElementById("loginError").classList.remove("hidden");
    }
  });

  document.getElementById("btnLogoutAdmin").addEventListener("click", () => {
    state.isAdmin = false;
    state.activeAdminId = "";
    updateAdminUI();
  });

  document.getElementById("btnChangePassword").addEventListener("click", () => {
    document.getElementById("passwordForm").reset();
    document.getElementById("passwordFeedback").classList.add("hidden");
    openModal("passwordModal");
  });

  document.getElementById("passwordForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const currentPass = document.getElementById("currentPasswordInput").value;
    const newPass = document.getElementById("newPasswordInput").value;
    const confirmPass = document.getElementById("confirmPasswordInput").value;
    const feedback = document.getElementById("passwordFeedback");

    const currentHash = await sha256(currentPass);
    const expectedHash = await ensurePasswordHash();

    if (currentHash !== expectedHash) {
      feedback.textContent = "Password saat ini tidak sesuai.";
      feedback.classList.remove("hidden");
      return;
    }

    if (newPass !== confirmPass) {
      feedback.textContent = "Konfirmasi password baru tidak cocok.";
      feedback.classList.remove("hidden");
      return;
    }

    const newHash = await sha256(newPass);
    localStorage.setItem(STORAGE_KEYS.PASSWORD_HASH, newHash);
    closeModal("passwordModal");
    alert("Password admin berhasil diperbarui.");
  });

  document.getElementById("archiveForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.isAdmin) return;

    const existingId = document.getElementById("editId").value.trim();
    const fileInput = document.getElementById("fileAttachment");
    const selectedFile = fileInput.files?.[0];

    let fileDataUrl = document.getElementById("existingFileDataUrl").value || "";
    let fileName = document.getElementById("existingFileName").value || "";
    let fileType = document.getElementById("existingFileType").value || "";

    if (selectedFile) {
      try {
        fileDataUrl = await readFileAsDataUrl(selectedFile);
        fileName = selectedFile.name;
        fileType = selectedFile.type || "";
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const record = {
      id: existingId || `arsip-${Date.now()}`,
      category: document.getElementById("programCategory").value,
      date: document.getElementById("activityDate").value,
      status: document.getElementById("statusBadge").value,
      title: document.getElementById("activityTitle").value.trim(),
      location: document.getElementById("locationUnit").value.trim(),
      docNumber: document.getElementById("docNumber").value.trim(),
      emblem: document.getElementById("emblemPreset").value,
      fileName,
      fileType,
      fileDataUrl,
      description: document.getElementById("description").value.trim(),
      updatedAt: new Date().toISOString()
    };

    if (existingId) {
      state.archives = state.archives.map((item) => (item.id === existingId ? record : item));
    } else {
      state.archives = [record, ...state.archives];
    }

    saveLocalArchives(state.archives);
    resetArchiveForm();
    renderAll();
    await upsertArchiveToWorker(record);
  });

  document.getElementById("btnCancelEdit").addEventListener("click", resetArchiveForm);

  document.getElementById("btnSyncNow").addEventListener("click", async () => {
    const ok = await syncWithWorker(true);
    alert(
      ok
        ? "Data berhasil disinkronkan dengan Cloudflare Worker."
        : "Belum terhubung ke Cloudflare Worker. Data tersimpan di browser (localStorage)."
    );
  });

  document.getElementById("btnExportJson").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.archives, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `arsip-paban3-sterau-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("importJsonInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error("JSON harus berupa array");
      state.archives = parsed;
      saveLocalArchives(state.archives);
      renderAll();
      await pushAllToWorker(state.archives);
      alert("Data JSON berhasil diimpor.");
    } catch (err) {
      alert(`Gagal mengimpor JSON: ${err.message}`);
    } finally {
      e.target.value = "";
    }
  });

  document.getElementById("btnOpenWorkerModal").addEventListener("click", () => {
    document.getElementById("workerUrlInput").value = getWorkerBaseUrl();
    document.getElementById("workerStatusMessage").textContent = "";
    openModal("workerModal");
  });

  document.getElementById("btnTestWorker").addEventListener("click", async () => {
    const url = document.getElementById("workerUrlInput").value.trim().replace(/\/+$/, "");
    const statusEl = document.getElementById("workerStatusMessage");
    if (!url) {
      statusEl.textContent = "URL kosong — mode penyimpanan lokal (localStorage) akan digunakan.";
      return;
    }
    statusEl.textContent = "Menguji koneksi ke Cloudflare Worker...";
    try {
      const res = await fetchWithTimeout(`${url}/api/arsip`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      statusEl.textContent = "Koneksi berhasil! Endpoint /api/arsip merespons normal.";
    } catch (err) {
      statusEl.textContent = `Gagal terhubung: ${err.message}`;
    }
  });

  document.getElementById("workerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = document.getElementById("workerUrlInput").value.trim().replace(/\/+$/, "");
    localStorage.setItem(STORAGE_KEYS.WORKER_URL, url);
    closeModal("workerModal");
    await syncWithWorker(true);
  });
}

async function initApp() {
  await ensurePasswordHash();
  state.archives = loadLocalArchives();
  bindEvents();
  renderAll();
  await syncWithWorker(false);
}

initApp();
