const STORAGE_KEYS = {
  ARCHIVES: "paban3_sterau_archives_v1",
  PASSWORD_HASH: "paban3_sterau_admin_hash_v1",
  WORKER_URL: "paban3_sterau_worker_url_v1"
};

const DEFAULT_ADMIN_PASSWORD = "paban3sterau";
const DEFAULT_WORKER_URL = ""; // Isi URL Worker Anda bila ingin otomatis tersambung saat dibuka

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
  reviewId: null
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
    console.warn("Penyimpanan lokal penuh:", err);
  }
}

function loadLocal() {
  const raw = localStorage.getItem(STORAGE_KEYS.ARCHIVES);
  if (!raw) {
    saveLocal(INITIAL_ARCHIVES);
    return [...INITIAL_ARCHIVES];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...INITIAL_ARCHIVES];
  } catch {
    return [...INITIAL_ARCHIVES];
  }
}

function getWorkerUrl() {
  return (localStorage.getItem(STORAGE_KEYS.WORKER_URL) || DEFAULT_WORKER_URL)
    .trim()
    .replace(/\/+$/, "");
}

function setStatusKoneksi(online, label) {
  const el = document.getElementById("statusKoneksi");
  el.classList.toggle("online", online);
  el.textContent = label;
}

async function syncFromWorker(pushIfEmpty = false) {
  const url = getWorkerUrl();
  if (!url) {
    setStatusKoneksi(false, "Mode Lokal");
    return false;
  }

  try {
    const res = await fetch(`${url}/api/arsip`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = Array.isArray(json) ? json : json?.data;
    if (!Array.isArray(list)) throw new Error("Format respons tidak sesuai");

    if (list.length === 0 && pushIfEmpty && state.archives.length > 0) {
      await pushAllWorker(state.archives);
    } else if (list.length > 0) {
      state.archives = list;
      saveLocal(state.archives);
    }

    setStatusKoneksi(true, "Worker Terhubung");
    renderArsip();
    return true;
  } catch {
    setStatusKoneksi(false, "Mode Lokal");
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
    setStatusKoneksi(true, "Worker Terhubung");
    return true;
  } catch {
    setStatusKoneksi(false, "Mode Lokal");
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
    setStatusKoneksi(true, "Worker Terhubung");
  } catch {
    setStatusKoneksi(false, "Mode Lokal");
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
    setStatusKoneksi(true, "Worker Terhubung");
  } catch {
    setStatusKoneksi(false, "Mode Lokal");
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

function renderArsip() {
  const container = document.getElementById("daftarArsip");
  const q = state.search.trim().toLowerCase();

  const items = state.archives.filter((item) => {
    const cocokKat = state.category === "ALL" || item.category === state.category;
    const gabungan = [
      item.category,
      item.title,
      item.docNumber,
      item.fileName,
      item.description,
      item.date
    ]
      .join(" ")
      .toLowerCase();
    const cocokCari = !q || gabungan.includes(q);
    return cocokKat && cocokCari;
  });

  if (items.length === 0) {
    container.innerHTML = `<div class="kosong-box">Tidak ada arsip yang sesuai dengan pencarian atau kategori.</div>`;
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const adaFile = Boolean(item.fileDataUrl && item.fileName);
      return `
        <article class="arsip-kartu">
          <div>
            <span class="kat-badge">${escapeHtml(item.category)}</span>
            <h3 class="kartu-judul">${escapeHtml(item.title)}</h3>
            <div class="kartu-meta">
              <div>Tanggal: ${escapeHtml(item.date || "-")}</div>
              <div>No. Dokumen: ${escapeHtml(item.docNumber || "-")}</div>
            </div>
            <p class="kartu-ket">${escapeHtml(item.description)}</p>
            <div class="kartu-file">
              ${adaFile ? `Lampiran: ${escapeHtml(item.fileName)}` : "Tanpa file lampiran"}
            </div>
          </div>

          <div class="kartu-bawah">
            <div class="kartu-tombol">
              ${
                adaFile
                  ? `
                    <button type="button" class="btn btn-gold btn-sm" onclick="reviewFile('${escapeHtml(item.id)}')">Review</button>
                    <button type="button" class="btn btn-light btn-sm" onclick="unduhFile('${escapeHtml(item.id)}')">Download</button>
                  `
                  : ""
              }
            </div>
            ${
              state.isAdmin
                ? `
                  <div class="kartu-tombol">
                    <button type="button" class="btn btn-light btn-sm" onclick="editArsip('${escapeHtml(item.id)}')">Edit</button>
                    <button type="button" class="btn btn-red btn-sm" onclick="hapusArsip('${escapeHtml(item.id)}')">Hapus</button>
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

function bukaModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function tutupModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

function resetForm() {
  document.getElementById("formArsip").reset();
  document.getElementById("editId").value = "";
  document.getElementById("fileLamaDataUrl").value = "";
  document.getElementById("fileLamaNama").value = "";
  document.getElementById("fileLamaTipe").value = "";
  document.getElementById("infoFileTerpilih").textContent = "Belum ada file dipilih.";
  document.getElementById("judulForm").textContent = "Tambah Arsip Baru";
  document.getElementById("btnSimpanArsip").textContent = "Simpan Arsip";
  document.getElementById("btnBatalEdit").classList.add("hidden");
}

function setModeAdmin(aktif) {
  state.isAdmin = aktif;
  document.getElementById("panelAdmin").classList.toggle("hidden", !aktif);
  document.getElementById("btnBukaLogin").textContent = aktif ? "Admin Aktif" : "Login Admin";
  if (!aktif) resetForm();
  renderArsip();
}

window.reviewFile = function (id) {
  const item = state.archives.find((a) => a.id === id);
  if (!item || !item.fileDataUrl) return;

  state.reviewId = id;
  document.getElementById("judulReview").textContent = item.fileName || "Review File";

  const mime = String(item.fileType || "").toLowerCase();
  const nama = String(item.fileName || "").toLowerCase();
  const body = document.getElementById("isiReview");

  if (mime.startsWith("image/") || /\.(png|jpg|jpeg|webp|gif)$/.test(nama)) {
    body.innerHTML = `<img src="${item.fileDataUrl}" alt="${escapeHtml(item.fileName)}" />`;
  } else if (mime === "application/pdf" || nama.endsWith(".pdf")) {
    body.innerHTML = `<iframe src="${item.fileDataUrl}" title="${escapeHtml(item.fileName)}"></iframe>`;
  } else if (mime.startsWith("text/") || mime.includes("json") || /\.(txt|csv|json|md)$/.test(nama)) {
    try {
      const b64 = item.fileDataUrl.split(",")[1] || "";
      const txt = decodeURIComponent(escape(atob(b64)));
      body.innerHTML = `<pre>${escapeHtml(txt)}</pre>`;
    } catch {
      body.innerHTML = `<p class="muted">Pratinjau teks tidak tersedia. Silakan klik Download File.</p>`;
    }
  } else {
    body.innerHTML = `<p class="muted">Pratinjau langsung tidak tersedia untuk format file ini. Silakan klik Download File.</p>`;
  }

  bukaModal("modalReview");
};

window.unduhFile = function (id) {
  const item = state.archives.find((a) => a.id === id);
  if (!item || !item.fileDataUrl) return;
  const a = document.createElement("a");
  a.href = item.fileDataUrl;
  a.download = item.fileName || "file-arsip";
  a.click();
};

window.editArsip = function (id) {
  if (!state.isAdmin) return;
  const item = state.archives.find((a) => a.id === id);
  if (!item) return;

  document.getElementById("editId").value = item.id;
  document.getElementById("inputKategori").value = item.category;
  document.getElementById("inputTanggal").value = item.date || "";
  document.getElementById("inputJudul").value = item.title || "";
  document.getElementById("inputNomorDok").value = item.docNumber || "";
  document.getElementById("inputKeterangan").value = item.description || "";
  document.getElementById("fileLamaDataUrl").value = item.fileDataUrl || "";
  document.getElementById("fileLamaNama").value = item.fileName || "";
  document.getElementById("fileLamaTipe").value = item.fileType || "";
  document.getElementById("inputFile").value = "";
  document.getElementById("infoFileTerpilih").textContent = item.fileName
    ? `File saat ini: ${item.fileName}`
    : "Belum ada file dipilih.";

  document.getElementById("judulForm").textContent = "Edit Arsip";
  document.getElementById("btnSimpanArsip").textContent = "Perbarui Arsip";
  document.getElementById("btnBatalEdit").classList.remove("hidden");
  document.getElementById("panelAdmin").scrollIntoView({ behavior: "smooth" });
};

window.hapusArsip = async function (id) {
  if (!state.isAdmin) return;
  if (!confirm("Hapus arsip ini?")) return;
  state.archives = state.archives.filter((a) => a.id !== id);
  saveLocal(state.archives);
  renderArsip();
  await deleteWorkerItem(id);
};

function pasangEvent() {
  document.querySelectorAll("[data-tutup]").forEach((btn) => {
    btn.addEventListener("click", () => tutupModal(btn.dataset.tutup));
  });

  document.querySelectorAll(".modal").forEach((m) => {
    m.addEventListener("click", (e) => {
      if (e.target === m) m.classList.add("hidden");
    });
  });

  document.querySelectorAll(".kat-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".kat-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.category = btn.dataset.kategori;
      renderArsip();
    });
  });

  document.getElementById("inputCari").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderArsip();
  });

  document.getElementById("inputFile").addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    document.getElementById("infoFileTerpilih").textContent = f
      ? `File dipilih: ${f.name} (${Math.round(f.size / 1024)} KB)`
      : "Belum ada file dipilih.";
  });

  document.getElementById("btnBukaLogin").addEventListener("click", () => {
    if (state.isAdmin) {
      document.getElementById("panelAdmin").classList.remove("hidden");
      return;
    }
    document.getElementById("pesanErrorLogin").classList.add("hidden");
    document.getElementById("formLogin").reset();
    bukaModal("modalLogin");
  });

  document.getElementById("formLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pass = document.getElementById("inputPasswordLogin").value;
    const cocok = (await sha256(pass)) === (await getPasswordHash());
    if (cocok) {
      tutupModal("modalLogin");
      setModeAdmin(true);
    } else {
      document.getElementById("pesanErrorLogin").classList.remove("hidden");
    }
  });

  document.getElementById("btnLogoutAdmin").addEventListener("click", () => setModeAdmin(false));

  document.getElementById("btnGantiPassword").addEventListener("click", () => {
    document.getElementById("pesanErrorPass").classList.add("hidden");
    document.getElementById("formGantiPassword").reset();
    bukaModal("modalPassword");
  });

  document.getElementById("formGantiPassword").addEventListener("submit", async (e) => {
    e.preventDefault();
    const lama = document.getElementById("inputPassLama").value;
    const baru = document.getElementById("inputPassBaru").value;
    const errEl = document.getElementById("pesanErrorPass");

    if ((await sha256(lama)) !== (await getPasswordHash())) {
      errEl.textContent = "Password lama tidak sesuai.";
      errEl.classList.remove("hidden");
      return;
    }

    localStorage.setItem(STORAGE_KEYS.PASSWORD_HASH, await sha256(baru));
    tutupModal("modalPassword");
    alert("Password admin berhasil diperbarui.");
  });

  document.getElementById("formArsip").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.isAdmin) return;

    const editId = document.getElementById("editId").value.trim();
    const file = document.getElementById("inputFile").files?.[0];

    let fileDataUrl = document.getElementById("fileLamaDataUrl").value || "";
    let fileName = document.getElementById("fileLamaNama").value || "";
    let fileType = document.getElementById("fileLamaTipe").value || "";

    if (file) {
      fileDataUrl = await readFile(file);
      fileName = file.name;
      fileType = file.type || "";
    }

    const record = {
      id: editId || `arsip-${Date.now()}`,
      category: document.getElementById("inputKategori").value,
      date: document.getElementById("inputTanggal").value,
      title: document.getElementById("inputJudul").value.trim(),
      docNumber: document.getElementById("inputNomorDok").value.trim(),
      fileName,
      fileType,
      fileDataUrl,
      description: document.getElementById("inputKeterangan").value.trim()
    };

    if (editId) {
      state.archives = state.archives.map((a) => (a.id === editId ? record : a));
    } else {
      state.archives = [record, ...state.archives];
    }

    saveLocal(state.archives);
    resetForm();
    renderArsip();
    await saveWorkerItem(record);
  });

  document.getElementById("btnBatalEdit").addEventListener("click", resetForm);

  document.getElementById("btnSinkronSekarang").addEventListener("click", async () => {
    const ok = await syncFromWorker(true);
    alert(ok ? "Data berhasil disinkronkan." : "Data tersimpan di mode lokal.");
  });

  document.getElementById("btnBukaWorker").addEventListener("click", () => {
    document.getElementById("inputUrlWorker").value = getWorkerUrl();
    document.getElementById("pesanWorker").textContent = "";
    bukaModal("modalWorker");
  });

  document.getElementById("btnTesWorker").addEventListener("click", async () => {
    const url = document.getElementById("inputUrlWorker").value.trim().replace(/\/+$/, "");
    const msg = document.getElementById("pesanWorker");
    if (!url) {
      msg.textContent = "URL kosong — aplikasi memakai penyimpanan lokal browser.";
      return;
    }
    msg.textContent = "Menguji koneksi...";
    try {
      const res = await fetch(`${url}/api/arsip`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      msg.textContent = "Koneksi berhasil! Endpoint /api/arsip aktif.";
    } catch (err) {
      msg.textContent = `Gagal terhubung: ${err.message}`;
    }
  });

  document.getElementById("formWorker").addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = document.getElementById("inputUrlWorker").value.trim().replace(/\/+$/, "");
    localStorage.setItem(STORAGE_KEYS.WORKER_URL, url);
    tutupModal("modalWorker");
    await syncFromWorker(true);
  });

  document.getElementById("btnUnduhReview").addEventListener("click", () => {
    if (state.reviewId) unduhFile(state.reviewId);
  });
}

async function mulai() {
  await getPasswordHash();
  state.archives = loadLocal();
  pasangEvent();
  renderArsip();
  await syncFromWorker(false);
}

mulai();
