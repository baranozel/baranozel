(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------- feedback ---------- */
  let toastTimer;
  function toast(text, isError = false) {
    const box = $("toast");
    clearTimeout(toastTimer);
    box.textContent = text;
    box.classList.toggle("is-error", isError);
    box.classList.add("is-visible");
    toastTimer = setTimeout(() => box.classList.remove("is-visible"), isError ? 7000 : 3000);
  }
  const fail = (error) => toast(error.message, true);

  function busy(button, on) {
    button.disabled = on;
    button.setAttribute("aria-busy", String(on));
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        "X-Requested-With": "archive",
        ...options.headers,
      },
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 && url !== "/api/login") view(false);
      throw new Error(data.error || "Request failed.");
    }

    return data;
  }

  function view(admin) {
    $("boot").hidden = true;
    $("login").hidden = admin;
    $("panel").hidden = !admin;
    $("logout").hidden = !admin;
    if (!admin) {
      if ($("confirm").open) $("confirm").close("cancel");
      $("password").focus();
    }
  }

  /* ---------- tabs ---------- */
  const tabs = [...document.querySelectorAll('[role="tab"]')];

  function selectTab(tab) {
    tabs.forEach((t) => {
      const active = t === tab;
      t.setAttribute("aria-selected", String(active));
      t.tabIndex = active ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !active;
    });
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      selectTab(next);
      next.focus();
    });
  });
  $("firstPost").addEventListener("click", () => selectTab($("tab-new")));

  /* ---------- character counters ---------- */
  function updateCounters() {
    document.querySelectorAll(".counter[data-for]").forEach((counter) => {
      const field = $(counter.dataset.for);
      counter.textContent = `${field.value.length} / ${field.maxLength}`;
    });
  }
  $("caption").addEventListener("input", updateCounters);
  $("bio").addEventListener("input", updateCounters);
  $("textBody").addEventListener("input", () => {
    updateCounters();
    $("publishText").disabled = !$("textBody").value.trim();
  });

  /* ---------- posts ---------- */
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const button = (text, className, onClick) => {
    const b = el("button", `btn btn--small ${className}`, text);
    b.type = "button";
    b.addEventListener("click", async () => {
      busy(b, true);
      try {
        await onClick();
      } catch (error) {
        fail(error);
      }
      busy(b, false);
    });
    return b;
  };

  function confirmDelete(image) {
    const dialog = $("confirm");
    $("confirmImage").hidden = !image;
    if (image) $("confirmImage").src = image;
    dialog.returnValue = "cancel";
    dialog.showModal();
    return new Promise((resolve) => {
      dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
    });
  }

  function updateCount() {
    const total = $("posts").children.length;
    $("count").textContent = total;
    $("empty").hidden = total > 0;
  }

  function row(post) {
    const li = el("li", "item");
    const img = el("img");
    img.src = post.thumb_sm_url;
    img.alt = "";
    img.loading = "lazy";

    const body = el("div", "item__body");
    const date = new Date(post.created_at).toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const meta = el("span", "item__meta", date);
    const caption = el("p", "item__caption");
    const actions = el("div", "item__actions");

    const showCaption = () => {
      caption.textContent = post.caption || "no caption";
      caption.classList.toggle("is-blank", !post.caption);
    };

    const normal = () => {
      li.classList.remove("is-editing");
      actions.replaceChildren(
        button("EDIT", "", edit),
        button("DELETE", "btn--danger", async () => {
          if (!(await confirmDelete(post.thumb_sm_url))) return;
          await api(`/api/posts/${post.id}`, { method: "DELETE" });
          li.remove();
          updateCount();
          toast("Post deleted.");
        }),
      );
    };

    function edit() {
      const input = el("textarea");
      input.rows = 4;
      input.maxLength = 2200;
      input.value = post.caption;
      input.setAttribute("aria-label", "Caption");

      const close = () => {
        input.replaceWith(caption);
        normal();
      };
      const save = button("SAVE", "", async () => {
        post = await api(`/api/posts/${post.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ caption: input.value }),
        });
        showCaption();
        close();
        toast("Saved.");
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") close();
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save.click();
      });

      caption.replaceWith(input);
      li.classList.add("is-editing");
      actions.replaceChildren(save, button("CANCEL", "", close));
      input.focus();
    }

    showCaption();
    normal();
    body.append(meta, caption, actions);
    li.append(img, body);
    return li;
  }

  async function load() {
    const posts = await api("/api/posts");
    $("posts").replaceChildren(...posts.map(row));
    updateCount();
  }

  /* ---------- texts ---------- */
  const formatDate = (iso) =>
    new Date(iso).toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });

  function updateTextCount() {
    const total = $("texts").children.length;
    $("textCount").textContent = total;
    $("textsEmpty").hidden = total > 0;
  }

  const sendText = (url, method, body) => api(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });

  function textRow(item) {
    const li = el("li", "item item--text");
    const wrap = el("div", "item__body");
    const meta = el("span", "item__meta", formatDate(item.created_at));
    const text = el("p", "item__caption", item.body);
    const actions = el("div", "item__actions");

    const normal = () => {
      li.classList.remove("is-editing");
      actions.replaceChildren(
        button("EDIT", "", edit),
        button("DELETE", "btn--danger", async () => {
          if (!(await confirmDelete())) return;
          await api(`/api/texts/${item.id}`, { method: "DELETE" });
          li.remove();
          updateTextCount();
          toast("Text deleted.");
        }),
      );
    };

    function edit() {
      const input = el("textarea");
      input.rows = 4;
      input.maxLength = 500;
      input.value = item.body;
      input.setAttribute("aria-label", "Text");

      const close = () => {
        input.replaceWith(text);
        normal();
      };
      const save = button("SAVE", "", async () => {
        item = await sendText(`/api/texts/${item.id}`, "PATCH", input.value);
        text.textContent = item.body;
        close();
        toast("Saved.");
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") close();
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save.click();
      });

      text.replaceWith(input);
      li.classList.add("is-editing");
      actions.replaceChildren(save, button("CANCEL", "", close));
      input.focus();
    }

    normal();
    wrap.append(meta, text, actions);
    li.append(wrap);
    return li;
  }

  async function loadTexts() {
    const list = await api("/api/texts");
    $("texts").replaceChildren(...list.map(textRow));
    updateTextCount();
  }

  $("textForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const value = $("textBody").value.trim();
    if (!value || $("publishText").getAttribute("aria-busy") === "true") return;

    busy($("publishText"), true);
    $("textBody").readOnly = true;
    try {
      const item = await sendText("/api/texts", "POST", value);
      $("texts").prepend(textRow(item));
      updateTextCount();
      $("textBody").value = "";
      updateCounters();
      toast("Published.");
    } catch (error) {
      fail(error);
    }
    $("textBody").readOnly = false;
    busy($("publishText"), false);
    $("publishText").disabled = !$("textBody").value.trim();
  });

  $("textBody").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("textForm").requestSubmit();
  });

  async function enter() {
    view(true);
    await Promise.all([load(), loadProfile(), loadTexts().catch(fail)]);
  }

  /* ---------- login / logout ---------- */
  $("reveal").addEventListener("click", () => {
    const show = $("password").type === "password";
    $("password").type = show ? "text" : "password";
    $("reveal").textContent = show ? "HIDE" : "SHOW";
    $("reveal").setAttribute("aria-pressed", String(show));
  });

  function loginError(text) {
    $("loginError").textContent = text;
    $("login").classList.remove("is-wrong");
    if (!text) return;
    void $("login").offsetWidth; // restart the animation
    $("login").classList.add("is-wrong");
  }

  $("password").addEventListener("input", () => loginError(""));

  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!$("password").value) return loginError("Enter your password.");

    loginError("");
    busy($("enter"), true);

    try {
      await api("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: $("password").value }),
      });

      $("password").value = "";
      await enter();
    } catch (error) {
      if ($("panel").hidden) loginError(error.message);
      else fail(error);
    } finally {
      busy($("enter"), false);
    }
  });

  $("logout").addEventListener("click", async () => {
    try {
      await api("/api/logout", { method: "POST" });
      view(false);
      toast("Logged out.");
    } catch (error) {
      fail(error);
    }
  });

  /* ---------- image picker ---------- */
  function resetPreview() {
    const preview = $("preview");
    if (preview.src.startsWith("blob:")) URL.revokeObjectURL(preview.src);

    const file = $("image").files[0];
    preview.hidden = !file;
    $("dropEmpty").hidden = !!file;
    $("fileInfo").hidden = !file;

    if (file) {
      preview.src = URL.createObjectURL(file);
      $("fileName").textContent = `${file.name} — ${(file.size / 1048576).toFixed(1)} MB`;
    } else {
      preview.removeAttribute("src");
    }
  }

  $("image").addEventListener("change", resetPreview);
  $("clearImage").addEventListener("click", () => {
    $("image").value = "";
    resetPreview();
  });

  // The file input covers the drop zone, so the browser handles the drop itself.
  const dropzone = $("dropzone");
  dropzone.addEventListener("dragenter", () => dropzone.classList.add("is-over"));
  ["dragleave", "drop"].forEach((type) =>
    dropzone.addEventListener(type, () => dropzone.classList.remove("is-over")));
  // a file dropped next to the zone must not navigate away from the page
  ["dragover", "drop"].forEach((type) =>
    window.addEventListener(type, (e) => { if (e.target !== $("image")) e.preventDefault(); }));

  async function imageSource(file) {
    if ("createImageBitmap" in window) {
      try {
        return await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch {}
    }

    const url = URL.createObjectURL(file);

    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function drawContain(source, maxSize) {
    const width = source.width;
    const height = source.height;
    const scale = Math.min(1, maxSize / Math.max(width, height));
    const canvas = document.createElement("canvas");

    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const ctx = canvas.getContext("2d", { alpha: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    return canvas;
  }

  function drawSquare(source, size) {
    const side = Math.min(source.width, source.height);
    const sx = Math.round((source.width - side) / 2);
    const sy = Math.round((source.height - side) / 2);

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d", { alpha: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);

    return canvas;
  }

  function encode(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error("Could not process image.")),
        type,
        quality
      );
    });
  }

  // Some browsers (Safari) cannot write WebP and silently return a large PNG:
  // use JPEG there.
  async function canvasBlob(canvas, quality) {
    const blob = await encode(canvas, "image/webp", quality);
    if (blob.type === "image/webp") return blob;
    return encode(canvas, "image/jpeg", quality);
  }

  async function prepareImage(file) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new Error("Use JPG, PNG or WEBP.");
    }

    if (file.size > 25 * 1024 * 1024) {
      throw new Error("Maximum original file size is 25 MB.");
    }

    const source = await imageSource(file);

    try {
      const main = await canvasBlob(drawContain(source, 1600), 0.82);
      const thumb = await canvasBlob(drawSquare(source, 640), 0.78);
      const thumbSm = await canvasBlob(drawSquare(source, 320), 0.75);

      return { main, thumb, thumbSm };
    } finally {
      source.close?.();
    }
  }

  async function uploadBlob(upload, blob) {
    const res = await fetch(upload.signedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": blob.type,
        "Cache-Control": "max-age=31536000",
      },
      body: blob,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Image upload failed (${res.status}). ${detail.slice(0, 200)}`);
    }
  }

  /* ---------- profile ---------- */
  async function loadProfile() {
    const profile = await api("/api/profile");
    $("avatar").src = profile.profileImage;
    $("bio").value = profile.bio;
    $("saveProfile").disabled = true;
    updateCounters();
  }

  const profileChanged = () => { $("saveProfile").disabled = false; };
  $("bio").addEventListener("input", profileChanged);

  $("avatarFile").addEventListener("change", () => {
    const file = $("avatarFile").files[0];
    if (!file) return;
    $("avatar").src = URL.createObjectURL(file);
    $("avatarName").textContent = file.name;
    profileChanged();
  });

  $("profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    busy($("saveProfile"), true);
    let saved = false;

    try {
      const body = { bio: $("bio").value };
      const file = $("avatarFile").files[0];

      if (file) {
        const source = await imageSource(file);
        const blob = await canvasBlob(drawSquare(source, 400), 0.9);
        source.close?.();
        const upload = await api("/api/profile/upload-url", { method: "POST" });
        await uploadBlob(upload, blob);
        body.path = upload.path;
      }

      await api("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      saved = true;
      $("avatarFile").value = "";
      $("avatarName").textContent = "Cropped to a square.";
      toast("Profile saved.");
    } catch (error) {
      fail(error);
    }

    busy($("saveProfile"), false);
    if (saved) await loadProfile().catch(fail);
  });

  /* ---------- new post ---------- */
  function progress(step, text) {
    $("progress").hidden = false;
    $("progressBar").value = step;
    $("progressText").textContent = text;
  }

  $("create").addEventListener("submit", async (e) => {
    e.preventDefault();

    const file = $("image").files[0];
    if (!file) {
      toast("Select an image.", true);
      return;
    }

    const locked = [$("image"), $("clearImage"), $("caption")];
    busy($("publish"), true);
    locked.forEach((node) => { node.disabled = true; });

    try {
      progress(0, "Preparing image...");
      const blobs = await prepareImage(file);

      progress(1, "Creating secure upload links...");

      const uploads = await api("/api/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: [
            { key: "main", size: blobs.main.size },
            { key: "thumb", size: blobs.thumb.size },
            { key: "thumb_sm", size: blobs.thumbSm.size },
          ],
        }),
      });

      progress(2, "Uploading image...");

      await uploadBlob(uploads.main, blobs.main);
      await uploadBlob(uploads.thumb, blobs.thumb);
      await uploadBlob(uploads.thumb_sm, blobs.thumbSm);

      progress(3, "Publishing...");

      await api("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paths: [uploads.main.path, uploads.thumb.path, uploads.thumb_sm.path],
          caption: $("caption").value,
        }),
      });

      $("create").reset();
      resetPreview();
      updateCounters();
      toast("Published.");
      await load();
      selectTab($("tab-posts"));
    } catch (error) {
      fail(error);
    } finally {
      $("progress").hidden = true;
      busy($("publish"), false);
      locked.forEach((node) => { node.disabled = false; });
    }
  });

  /* ---------- start ---------- */
  function start() {
    $("boot").hidden = false;
    $("retry").hidden = true;
    $("bootText").textContent = "LOADING";
    document.querySelector(".boot .spinner").hidden = false;

    api("/api/me")
      .then(({ admin }) => (admin ? enter().catch(fail) : view(false)))
      .catch((error) => {
        document.querySelector(".boot .spinner").hidden = true;
        $("bootText").textContent = error.message;
        $("retry").hidden = false;
      });
  }
  $("retry").addEventListener("click", start);
  start();
})();
