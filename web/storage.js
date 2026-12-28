(() => {
  const config = window.NYX_STORAGE_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const authPanel = $("authPanel"), vault = $("vault"), authMessage = $("authMessage");
  const uploadMessage = $("uploadMessage"), grid = $("grid"), empty = $("empty");
  let client, currentUser, allMemories = [];
  const configured = config.supabaseUrl && config.supabaseAnonKey &&
    !config.supabaseUrl.includes("YOUR_") && !config.supabaseAnonKey.includes("YOUR_");

  function message(node, text, error = false) {
    node.textContent = text;
    node.style.color = error ? "#ff9b8f" : "#d9ff3f";
  }
  function safeName(name) {
    return name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "upload";
  }
  function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return "";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let n = bytes, i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return n.toFixed(i ? 1 : 0) + " " + units[i];
  }
  function showSignedOut() {
    currentUser = null;
    authPanel.hidden = false;
    vault.hidden = true;
  }
  function showSignedIn(user) {
    currentUser = user;
    authPanel.hidden = true;
    vault.hidden = false;
    $("accountEmail").textContent = user.email || "";
    loadMemories();
  }
  function renderMemories() {
    const query = $("memorySearch").value.trim().toLocaleLowerCase();
    const type = $("memoryType").value;
    const sort = $("memorySort").value;
    const visible = allMemories.filter(item => {
      const isVideo = (item.mime || "").startsWith("video/");
      return (!query || item.name.toLocaleLowerCase().includes(query)) &&
        (type === "all" || (type === "video" ? isVideo : !isVideo));
    });
    visible.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      const delta = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      return sort === "oldest" ? delta : -delta;
    });
    grid.replaceChildren();
    $("assetCount").textContent = " · " + visible.length + (visible.length !== allMemories.length ? " / " + allMemories.length : "");
    empty.hidden = visible.length > 0;
    if (!visible.length) {
      const title = empty.querySelector("h3");
      const description = empty.querySelector("p");
      title.textContent = allMemories.length ? "No matching memories." : "Your story starts here.";
      description.textContent = allMemories.length ? "Try a different search or file filter." : "Upload your first photo or video to start your private library.";
    }
    for (const item of visible) {
      const card = document.createElement("article");
      card.className = "memory";
      const media = document.createElement(item.isVideo ? "video" : "img");
      media.src = item.url;
      if (item.isVideo) { media.controls = true; media.preload = "metadata"; }
      else { media.alt = item.name; media.loading = "lazy"; }
      const meta = document.createElement("div"); meta.className = "memory-meta";
      const name = document.createElement("p"); name.textContent = item.name;
      const size = document.createElement("p"); size.textContent = formatBytes(item.size);
      const actions = document.createElement("div"); actions.className = "memory-actions";
      const open = document.createElement("a"); open.href = item.url; open.target = "_blank"; open.rel = "noopener"; open.textContent = "OPEN";
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "DELETE";
      remove.addEventListener("click", async () => {
        if (!confirm("Delete this memory from NYX Storage? This cannot be undone.")) return;
        remove.disabled = true;
        const { error } = await client.storage.from(config.bucket).remove([item.path]);
        if (error) { message(uploadMessage, error.message, true); remove.disabled = false; }
        else { message(uploadMessage, "Memory deleted."); loadMemories(); }
      });
      actions.append(open, remove); meta.append(name, size, actions); card.append(media, meta); grid.append(card);
    }
  }
  async function loadMemories() {
    if (!currentUser) return;
    grid.replaceChildren();
    empty.hidden = true;
    message(uploadMessage, "Loading your library…");
    const { data, error } = await client.storage.from(config.bucket).list(currentUser.id, {
      limit: 100, sortBy: { column: "created_at", order: "desc" }
    });
    if (error) {
      message(uploadMessage, error.message, true);
      empty.hidden = false;
      return;
    }
    const files = (data || []).filter(item => item.name && item.id);
    const userId = currentUser.id;
    const signedFiles = await Promise.all(files.map(async file => {
      const path = userId + "/" + file.name;
      const { data: signed, error: signError } = await client.storage.from(config.bucket).createSignedUrl(path, 60 * 30);
      if (signError) return null;
      const mime = file.metadata?.mimetype || "";
      return { name: file.name, path, url: signed.signedUrl, mime, isVideo: mime.startsWith("video/"), size: file.metadata?.size, createdAt: file.created_at };
    }));
    allMemories = signedFiles.filter(Boolean);
    renderMemories();
    message(uploadMessage, allMemories.length ? "Your library is up to date." : "Your private library is ready.");
  }
  async function boot() {
    if (!configured || !window.supabase?.createClient) {
      message(authMessage, "Storage needs setup: add your Supabase project URL and publishable key in storage-config.js, then run the SQL setup in the NYX repository.", true);
      $("loginForm").addEventListener("submit", e => e.preventDefault());
      return;
    }
    client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data: { session } } = await client.auth.getSession();
    if (session?.user) showSignedIn(session.user);
    else showSignedOut();
    client.auth.onAuthStateChange((_event, sessionNow) => {
      if (sessionNow?.user) showSignedIn(sessionNow.user);
      else showSignedOut();
    });
  }
  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!client) return;
    const email = $("email").value.trim();
    message(authMessage, "Sending your secure sign-in link…");
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.href.split("#")[0] }
    });
    message(authMessage, error ? error.message : "Check your inbox for the NYX sign-in link.", !!error);
  });
  $("signOut").addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) message(uploadMessage, error.message, true);
  });
  $("refresh").addEventListener("click", loadMemories);
  $("memorySearch").addEventListener("input", renderMemories);
  $("memoryType").addEventListener("change", renderMemories);
  $("memorySort").addEventListener("change", renderMemories);
  $("fileInput").addEventListener("change", async e => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length || !currentUser) return;
    const maxBytes = 100 * 1024 * 1024;
    for (const file of files) {
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
        message(uploadMessage, file.name + ": only image and video files are supported.", true); continue;
      }
      if (file.size > maxBytes) {
        message(uploadMessage, file.name + " is over the 100 MB per-file starter limit.", true); continue;
      }
      const path = currentUser.id + "/" + Date.now() + "-" + crypto.randomUUID() + "-" + safeName(file.name);
      message(uploadMessage, "Uploading " + file.name + "…");
      const { error } = await client.storage.from(config.bucket).upload(path, file, {
        cacheControl: "3600", upsert: false, contentType: file.type
      });
      if (error) message(uploadMessage, file.name + ": " + error.message, true);
      else message(uploadMessage, file.name + " saved to your private NYX library.");
    }
    await loadMemories();
  });
  boot().catch(error => message(authMessage, error.message, true));
})();