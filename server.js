// Mini Video Wall – single-file Node app // Upload videos; everyone sees all uploads. // HOW TO RUN: // 1) Ensure Node.js 18+ is installed. // 2) In an empty folder:  npm init -y && npm i express multer // 3) Save this file as server.js  (same folder) // 4) node server.js  (then open http://localhost:3000)

const express = require("express"); const multer = require("multer"); const fs = require("fs"); const path = require("path");

const app = express(); const PORT = process.env.PORT || 3000; const UPLOAD_DIR = path.join(__dirname, "uploads"); fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// --- Multer storage + validation (video-only) --- const storage = multer.diskStorage({ destination: (_req, _file, cb) => cb(null, UPLOAD_DIR), filename: (_req, file, cb) => { const ext = path.extname(file.originalname || "").toLowerCase(); const name = ${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}; cb(null, name); }, });

const upload = multer({ storage, limits: { fileSize: 1024 * 1024 * 500 }, // 500MB limit fileFilter: (_req, file, cb) => { if (file.mimetype && file.mimetype.startsWith("video/")) cb(null, true); else cb(new Error("Only video files are allowed")); }, });

// Serve uploaded files statically app.use( "/uploads", express.static(UPLOAD_DIR, { maxAge: "7d", setHeaders: (res) => { // Keep videos same-origin; adjust if you front this behind a CDN. res.setHeader("Cross-Origin-Resource-Policy", "same-origin"); }, }) );

// API: list videos (sorted newest first) app.get("/api/videos", async (_req, res) => { try { const entries = await fs.promises.readdir(UPLOAD_DIR); const items = await Promise.all( entries .filter((f) => /.(mp4|webm|ogg|mov|m4v|avi)$/i.test(f)) .map(async (f) => { const stat = await fs.promises.stat(path.join(UPLOAD_DIR, f)); return { filename: f, url: /uploads/${encodeURIComponent(f)}, size: stat.size, mtime: stat.mtimeMs, }; }) ); items.sort((a, b) => b.mtime - a.mtime); res.json(items); } catch (e) { console.error(e); res.json([]); } });

// API: upload a single video (field name: "video") app.post("/api/upload", upload.single("video"), (req, res) => { res.json({ ok: true, file: { filename: req.file.filename, url: /uploads/${encodeURIComponent(req.file.filename)}, }, }); });

// Simple, self-contained front-end app.get("/", (_req, res) => { res.type("html").send(`<!doctype html>

<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Mini Video Wall</title>
  <style>
    :root { --bg:#0b0d10; --card:#10151a; --muted:#96a0aa; --accent:#5dd4a7; --focus:#7cc7ff; }
    *{box-sizing:border-box} body{margin:0;background:var(--bg);color:#e8eef4;font-family:ui-sans-serif,system-ui,Segoe UI,Roboto,Helvetica,Arial}
    header{display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:20px 24px;border-bottom:1px solid #1c232b;background:linear-gradient(180deg,rgba(255,255,255,.02),rgba(255,255,255,0))}
    .title{font-size:20px;font-weight:700}
    .muted{color:var(--muted)}
    main{max-width:1100px;margin:24px auto;padding:0 16px}
    .uploader{border:2px dashed #2a3946;border-radius:16px;background:#0f141a; padding:20px; display:grid; gap:12px; justify-items:center}
    .uploader.drag{border-color:var(--focus);background:rgba(124,199,255,0.05)}
    .btn{appearance:none;border:1px solid #2a3946;background:#0f141a;color:#e8eef4;padding:10px 14px;border-radius:12px;font-weight:600;cursor:pointer}
    .btn:hover{border-color:#3b4d5e}
    .btn.primary{background:var(--accent); color:#0b0d10; border-color:transparent}
    .grid{display:grid;grid-template-columns:repeat(auto-fill, minmax(260px,1fr));gap:16px;margin-top:20px}
    .card{background:var(--card);border:1px solid #19222c;border-radius:16px;overflow:hidden;box-shadow:0 1px 0 rgba(255,255,255,.03) inset}
    video{display:block;width:100%;height:220px;object-fit:cover;background:#000}
    .meta{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;font-size:12px;color:var(--muted)}
    .progress{height:6px;background:#16202a;border-radius:999px;overflow:hidden}
    .bar{height:100%;width:0;background:var(--accent)}
    .hidden{display:none}
    footer{padding:24px;text-align:center;color:#6f7a86}
    a.link{color:var(--focus);text-decoration:none}
  </style>
</head>
<body>
  <header>
    <div class="title">📺 Mini Video Wall</div>
    <div class="muted">Public uploads · No login</div>
  </header>
  <main>
    <section class="uploader" id="dropzone">
      <div>
        <strong>Drop a video</strong> or
        <label class="btn" for="file">browse…</label>
        <input id="file" type="file" accept="video/*" class="hidden" />
      </div>
      <small class="muted">Max 500MB · MP4/WEBM/MOV/etc</small>
      <div class="progress hidden" id="progress"><div class="bar" id="bar"></div></div>
      <div id="status" class="muted"></div>
    </section><div class="grid" id="grid"></div>

  </main>
  <footer>
    Built with <a class="link" href="https://expressjs.com/" target="_blank" rel="noreferrer">Express</a> & <a class="link" href="https://github.com/expressjs/multer" target="_blank" rel="noreferrer">multer</a> · Keep it friendly & legal
  </footer><script>
const grid = document.getElementById('grid');
const fileInput = document.getElementById('file');
const drop = document.getElementById('dropzone');
const statusEl = document.getElementById('status');
const progress = document.getElementById('progress');
const bar = document.getElementById('bar');

function fmtBytes(n){
  if (!Number.isFinite(n)) return '';
  const u=['B','KB','MB','GB','TB'];
  const i = Math.min(u.length-1, Math.floor(Math.log10(n)/3));
  return (n/Math.pow(1024,i)).toFixed(i?1:0)+' '+u[i];
}

async function fetchVideos(){
  const res = await fetch('/api/videos');
  const items = await res.json();
  grid.innerHTML = '';
  for(const v of items){
    const card = document.createElement('div');
    card.className = 'card';
    const vid = document.createElement('video');
    vid.src = v.url; vid.controls = true; vid.playsInline = true; vid.preload = 'metadata';
    const meta = document.createElement('div');
    meta.className = 'meta';
    const date = new Date(v.mtime).toLocaleString();
    meta.innerHTML = `<span>${date}</span><span>${fmtBytes(v.size)}</span>`;
    card.appendChild(vid); card.appendChild(meta);
    grid.appendChild(card);
  }
}

function setUploading(on){
  progress.classList.toggle('hidden', !on);
  if (!on) { bar.style.width = '0%'; }
}

async function upload(file){
  if(!file) return;
  statusEl.textContent = '';
  setUploading(true);
  try{
    const data = new FormData();
    data.append('video', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.upload.onprogress = (e)=>{
      if(e.lengthComputable){
        const p = (e.loaded / e.total) * 100;
        bar.style.width = p.toFixed(1) + '%';
      }
    };
    const done = new Promise((resolve, reject)=>{
      xhr.onload = ()=> xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.responseText) : reject(xhr.responseText || 'Upload failed');
      xhr.onerror = ()=> reject('Network error');
    });
    xhr.send(data);
    await done;
    await fetchVideos();
    statusEl.textContent = '✅ Uploaded!';
  } catch(err){
    console.error(err);
    statusEl.textContent = '❌ ' + (''+err).slice(0,200);
  } finally {
    setUploading(false);
  }
}

fileInput.addEventListener('change', (e)=> upload(e.target.files[0]));

['dragenter','dragover'].forEach(evt=> drop.addEventListener(evt,(e)=>{e.preventDefault();drop.classList.add('drag');}));
['dragleave','drop'].forEach(evt=> drop.addEventListener(evt,(e)=>{e.preventDefault();drop.classList.remove('drag');}));

drop.addEventListener('drop', (e)=>{
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if(f) upload(f);
});

fetchVideos();
</script></body>
</html>`);
});app.listen(PORT, () => { console.log(\nMini Video Wall running on http://localhost:${PORT}\n); });

