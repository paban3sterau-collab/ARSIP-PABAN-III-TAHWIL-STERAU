const STORAGE_KEYS = {
  ARCHIVES: "paban3_sterau_archives_v1",
  PASSWORD_HASH: "paban3_sterau_admin_hash_v1",
  WORKER_URL: "paban3_sterau_worker_url_v1"
};

const ADMIN_ID = "paban3sterau";
const DEFAULT_ADMIN_PASSWORD = "paban3sterau";
const DEFAULT_WORKER_URL = "";

const INITIAL_ARCHIVES = [
  {
    id: "arsip-semarak-1",
    category: "SEMARAK DIRGANTARA",
    title: "Kegiatan Semarak Dirgantara Paban III / Tahwil",
    date: "2026-08-17",
    docNumber: "Sprin/Paban-III/VIII/2026",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Dokumentasi pelaksanaan program Semarak Dirgantara dan pembinaan potensi kedirgantaraan."
  },
  {
    id: "arsip-bintahwil-1",
    category: "BINTAHWIL",
    title: "Pembinaan Ketahanan Wilayah (Bintahwil)",
    date: "2026-09-10",
    docNumber: "Lap/Bintahwil/Paban-III/IX/2026",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Arsip kegiatan pembinaan ketahanan wilayah dan komunikasi sosial."
  },
  {
    id: "arsip-pangan-1",
    category: "KETAHANAN PANGAN",
    title: "Pendataan & Evaluasi Ketahanan Pangan",
    date: "2026-10-22",
    docNumber: "Ren/Hanpangan/Paban-III/X/2026",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Rekapitulasi dan pemantauan program ketahanan pangan."
  },
  {
    id: "arsip-juknis-1",
    category: "ARSIP JUKNIS",
    title: "Petunjuk Teknis Pelaporan Program Tahwil",
    date: "2026-11-05",
    docNumber: "Juknis/04/Paban-III/XI/2026",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Dokumen petunjuk teknis pelaksanaan dan pelaporan kegiatan."
  },
  {
    id: "arsip-doktrin-1",
    category: "DOKTRIN KOMPI PRODUKSI KETAHANAN PANGAN",
    title: "Doktrin Kompi Produksi Ketahanan Pangan",
    date: "2026-12-01",
    docNumber: "Doktrin/Komprod-KP/Paban-III/XII/2026",
    fileName: "",
    fileType: "",
    fileDataUrl: "",
    description: "Pedoman dan doktrin operasional Kompi Produksi Ketahanan Pangan."
  }
];

let state = {
  archives: [],
  category: "ALL",
  search: "",
  isAdmin: false,
  previewId: null
};

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getPasswordHash() {
  let hash = localStorage.getItem(STORAGE_KEYS.PASSWORD_HASH);
  if (!hash) {
    hash = await sha256(DEFAULT_ADMIN_PASSWORD);
    localStorage.setItem(STORAGE_KEYS.PASSWORD_HASH, hash);
  }
  return hash;
}

function saveLocal(items) {
  try {
    localStorage.setItem(STORAGE_KEYS.ARCHIVES, JSON.stringify(items));
  } catch (err) {
    console.warn("localStorage penuh:", err);
  }
}

function loadLocal() {
  const raw = localStorage.getItem(STORAGE_KEYS.ARCHIVES);
  if (!raw) {
    saveLocal(INITIAL_ARCHIVES);
    return [...INITIAL_ARCHIVES];
  }
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [...INITIAL_ARCHIVES];
  } catch {
    return [...INITIAL_ARCHIVES];
  }
}

function getWorkerUrl() {
  return (localStorage.getItem(STORAGE_KEYS.WORKER_URL) || DEFAULT_WORKER_URL)
    .trim()
    .replace(/\/+$/, "");
}

function setSyncStatus(online, label) {
  const badge = document.getElementById("syncBadge");
  badge.classList.toggle("online", online);
  badge.textContent = label;
}

async function syncFromWorker(pushIfEmpty = false) {
  const url = getWorkerUrl();
  if (!url) {
    setSyncStatus(false, "Mode Lokal");
    return false;
  }
  try {
    const res = await fetch(`${url}/api/arsip`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = Array.isArray(json) ? json : json?.data;
    if (!Array.isArray(list)) throw new Error("Format tidak valid");

    if (list.length === 0 && pushIfEmpty && state.archives.length > 0) {
      await pushAllWorker(state.archives);
    } else if (list.length > 0) {
      state.archives = list;
      saveLocal(state.archives);
    }
    setSyncStatus(true, "Worker Terhubung");
    renderList();
    return true;
  } catch {
    setSyncStatus(false, "Lokal");
    return false;
  }
}

async function pushAllWorker(items) {
  const url = getWorkerUrl();
  if (!url) return false;
  try {
    const res = await fetch(`${url}/api/arsip`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: items })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setSyncStatus(true, "Worker Terhubung");
    return true;
  } catch {
    setSyncStatus(false, "Lokal");
    return false;
  }
}

async function saveWorkerItem(item) {
  const url = getWorkerUrl();
  if (!url) return;
  try {
    const res = await fetch(`${url}/api/arsip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setSyncStatus(true, "Worker Terhubung");
  } catch {
    setSyncStatus(false, "Lokal");
  }
}

async function deleteWorkerItem(id) {
  const url = getWorkerUrl();
  if (!url) return;
  try {
    const res = await fetch(`${url}/api/arsip/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setSyncStatus(true, "Worker Terhubung");
  } catch {
    setSyncStatus(false, "Lokal");
  }
}

function escapeHtml(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.readAsDataURL(file);
  });
}

function renderList() {
  const container = document.getElementById("archiveList");
  const q = state.search.trim().toLowerCase();

  const items = state.archives.filter((item) => {
    const matchCat = state.category === "ALL" || item.category === state.category;
    const text = [item.category, item.title, item.docNumber, item.fileName, item.description, item.date]
      .join(" ")
      .toLowerCase();
    const matchSearch = !q || text.includes(q);
    return matchCat && matchSearch;
  });

  if (items.length === 0) {
    container.innerHTML = `<div class="empty-box">Belum ada arsip kegiatan yang ditampilkan.</div>`;
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const hasFile = Boolean(item.fileDataUrl && item.fileName);
      return `
        <article class="archive-card">
          <div>
            <span class="cat-tag">${escapeHtml(item.category)}</span>
            <h3 class="card-title">${escapeHtml(item.title)}</h3>
            <div class="card-meta">
              <div>Tanggal: ${escapeHtml(item.date || "-")}</div>
              <div>No. Dokumen: ${escapeHtml(item.docNumber || "-")}</div>
            </div>
            <p class="card-desc">${escapeHtml(item.description)}</p>
            <div class="card-file">
              ${hasFile ? `File: ${escapeHtml(item.fileName)}` : "Tanpa file lampiran"}
            </div>
          </div>

          <div class="card-foot">
            <div class="card-btns">
              ${
                hasFile
                  ? `
                    <button type="button" class="btn btn-gold btn-sm" onclick="previewFile('${escapeHtml(item.id)}')">Review</button>
                    <button type="button" class="btn btn-ghost btn-sm" onclick="downloadFile('${escapeHtml(item.id)}')">Download</button>
                  `
                  : ""
              }
            </div>
            ${
              state.isAdmin
                ? `
                  <div class="card-btns">
                    <button type="button" class="btn btn-ghost btn-sm" onclick="editArchive('${escapeHtml(item.id)}')">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="removeArchive('${escapeHtml(item.id)}')">Hapus</button>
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

function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

function resetForm() {
  document.getElementById("archiveForm").reset();
  document.getElementById("editId").value = "";
  document.getElementById("oldFileDataUrl").value = "";
  document.getElementById("oldFileName").value = "";
  document.getElementById("oldFileType").value = "";
  document.getElementById("fileInfo").textContent = "Belum ada file dipilih.";
  document.getElementById("formHeading").textContent = "Tambah Arsip Kegiatan";
  document.getElementById("btnSaveArchive").textContent = "Simpan Arsip";
  document.getElementById("btnCancelEdit").classList.add("hidden");
}

function setAdminMode(active) {
  state.isAdmin = active;
  document.getElementById("adminPanel").classList.toggle("hidden", !active);
  document.getElementById("btnAdminModal").textContent = active ? "Admin Aktif" : "Login Admin";
  if (!active) resetForm();
  renderList();
}

window.previewFile = function (id) {
  const item = state.archives.find((a) => a.id === id);
  if (!item || !item.fileDataUrl) return;

  state.previewId = id;
  document.getElementById("previewTitle").textContent = item.fileName || "Review File";

  const mime = String(item.fileType || "").toLowerCase();
  const name = String(item.fileName || "").toLowerCase();
  const body = document.getElementById("previewBody");

  if (mime.startsWith("image/") || /\.(png|jpg|jpeg|webp|gif)$/.test(name)) {
    body.innerHTML = `<img src="${item.fileDataUrl}" alt="${escapeHtml(item.fileName)}" />`;
  } else if (mime === "application/pdf" || name.endsWith(".pdf")) {
    body.innerHTML = `<iframe src="${item.fileDataUrl}" title="${escapeHtml(item.fileName)}"></iframe>`;
  } else if (mime.startsWith("text/") || mime.includes("json") || /\.(txt|csv|json|md)$/.test(name)) {
    try {
      const b64 = item.fileDataUrl.split(",")[1] || "";
      const txt = decodeURIComponent(escape(atob(b64)));
      body.innerHTML = `<pre>${escapeHtml(txt)}</pre>`;
    } catch {
      body.innerHTML = `<p class="muted">File teks tidak dapat ditampilkan langsung. Silakan klik Download File.</p>`;
    }
  } else {
    body.innerHTML = `<p class="muted">Pratinjau langsung tidak tersedia untuk jenis file ini. Silakan klik Download File.</p>`;
  }

  openModal("previewModal");
};

window.downloadFile = function (id) {
  const item = state.archives.find((a) => a.id === id);
  if (!item || !item.fileDataUrl) return;
  const a = document.createElement("a");
  a.href = item.fileDataUrl;
  a.download = item.fileName || "file-arsip";
  a.click();
};

window.editArchive = function (id) {
  if (!state.isAdmin) return;
  const item = state.archives.find((a) => a.id === id);
  if (!item) return;

  document.getElementById("editId").value = item.id;
  document.getElementById("categoryInput").value = item.category;
  document.getElementById("dateInput").value = item.date || "";
  document.getElementById("titleInput").value = item.title || "";
  document.getElementById("docNumberInput").value = item.docNumber || "";
  document.getElementById("descInput").value = item.description || "";
  document.getElementById("oldFileDataUrl").value = item.fileDataUrl || "";
  document.getElementById("oldFileName").value = item.fileName || "";
  document.getElementById("oldFileType").value = item.fileType || "";
  document.getElementById("fileInput").value = "";
  document.getElementById("fileInfo").textContent = item.fileName
    ? `File saat ini: ${item.fileName}`
    : "Belum ada file dipilih.";

  document.getElementById("formHeading").textContent = "Edit Arsip Kegiatan";
  document.getElementById("btnSaveArchive").textContent = "Update Arsip";
  document.getElementById("btnCancelEdit").classList.remove("hidden");
  document.getElementById("adminPanel").scrollIntoView({ behavior: "smooth" });
};

window.removeArchive = async function (id) {
  if (!state.isAdmin) return;
  if (!confirm("Hapus arsip ini?")) return;
  state.archives = state.archives.filter((a) => a.id !== id);
  saveLocal(state.archives);
  renderList();
  await deleteWorkerItem(id);
};

function bindEvents() {
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll(".modal").forEach((m) => {
    m.addEventListener("click", (e) => {
      if (e.target === m) m.classList.add("hidden");
    });
  });

  document.getElementById("btnGuideModal").addEventListener("click", () => openModal("guideModal"));

  document.querySelectorAll(".cat-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".cat-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.category = btn.dataset.category;
      renderList();
    });
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderList();
  });

  document.getElementById("fileInput").addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    document.getElementById("fileInfo").textContent = f
      ? `File dipilih: ${f.name} (${Math.round(f.size / 1024)} KB)`
      : "Belum ada file dipilih.";
  });

  document.getElementById("btnAdminModal").addEventListener("click", () => {
    if (state.isAdmin) {
      document.getElementById("adminPanel").classList.remove("hidden");
      return;
    }
    document.getElementById("loginError").classList.add("hidden");
    document.getElementById("loginForm").reset();
    openModal("loginModal");
  });

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("loginIdInput").value.trim();
    const pass = document.getElementById("loginPassInput").value;
    const expectedHash = await getPasswordHash();
    const inputHash = await sha256(pass);

    if (id === ADMIN_ID && inputHash === expectedHash) {
      closeModal("loginModal");
      setAdminMode(true);
    } else {
      document.getElementById("loginError").classList.remove("hidden");
    }
  });

  document.getElementById("btnLogout").addEventListener("click", () => setAdminMode(false));

  document.getElementById("btnChangePass").addEventListener("click", () => {
    document.getElementById("passError").classList.add("hidden");
    document.getElementById("passForm").reset();
    openModal("passModal");
  });

  document.getElementById("passForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const oldPass = document.getElementById("currentPassInput").value;
    const newPass = document.getElementById("newPassInput").value;
    const errEl = document.getElementById("passError");

    if ((await sha256(oldPass)) !== (await getPasswordHash())) {
      errEl.textContent = "Password lama tidak sesuai.";
      errEl.classList.remove("hidden");
      return;
    }

    localStorage.setItem(STORAGE_KEYS.PASSWORD_HASH, await sha256(newPass));
    closeModal("passModal");
    alert("Password berhasil diganti.");
  });

  document.getElementById("archiveForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.isAdmin) return;

    const editId = document.getElementById("editId").value.trim();
    const file = document.getElementById("fileInput").files?.[0];

    let fileDataUrl = document.getElementById("oldFileDataUrl").value || "";
    let fileName = document.getElementById("oldFileName").value || "";
    let fileType = document.getElementById("oldFileType").value || "";

    if (file) {
      fileDataUrl = await readFile(file);
      fileName = file.name;
      fileType = file.type || "";
    }

    const record = {
      id: editId || `arsip-${Date.now()}`,
      category: document.getElementById("categoryInput").value,
      date: document.getElementById("dateInput").value,
      title: document.getElementById("titleInput").value.trim(),
      docNumber: document.getElementById("docNumberInput").value.trim(),
      fileName,
      fileType,
      fileDataUrl,
      description: document.getElementById("descInput").value.trim()
    };

    if (editId) {
      state.archives = state.archives.map((a) => (a.id === editId ? record : a));
    } else {
      state.archives = [record, ...state.archives];
    }

    saveLocal(state.archives);
    resetForm();
    renderList();
    await saveWorkerItem(record);
  });

  document.getElementById("btnCancelEdit").addEventListener("click", resetForm);

  document.getElementById("btnSyncNow").addEventListener("click", async () => {
    const ok = await syncFromWorker(true);
    alert(ok ? "Sinkronisasi berhasil." : "Menggunakan data lokal.");
  });

  document.getElementById("btnWorkerModal").addEventListener("click", () => {
    document.getElementById("workerUrlInput").value = getWorkerUrl();
    document.getElementById("workerMsg").textContent = "";
    openModal("workerModal");
  });

  document.getElementById("btnTestWorker").addEventListener("click", async () => {
    const url = document.getElementById("workerUrlInput").value.trim().replace(/\/+$/, "");
    const msg = document.getElementById("workerMsg");
    if (!url) {
      msg.textContent = "URL kosong (mode lokal aktif).";
      return;
    }
    msg.textContent = "Menguji koneksi...";
    try {
      const res = await fetch(`${url}/api/arsip`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      msg.textContent = "Koneksi Worker berhasil.";
    } catch (err) {
      msg.textContent = `Gagal: ${err.message}`;
    }
  });

  document.getElementById("workerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = document.getElementById("workerUrlInput").value.trim().replace(/\/+$/, "");
    localStorage.setItem(STORAGE_KEYS.WORKER_URL, url);
    closeModal("workerModal");
    await syncFromWorker(true);
  });

  document.getElementById("btnPreviewDownload").addEventListener("click", () => {
    if (state.previewId) downloadFile(state.previewId);
  });
}

async function init() {
  await getPasswordHash();
  state.archives = loadLocal();
  bindEvents();
  renderList();
  await syncFromWorker(false);
}

init();
