(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const status = (text) => {
    $("status").textContent = text;
    // the message sits at the top of the page: bring it into view
    if (text) $("status").scrollIntoView({ block: "nearest" });
  };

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
    $("login").hidden = admin;
    $("panel").hidden = !admin;
    $("logout").hidden = !admin;
  }

  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const button = (text, onClick) => {
    const b = el("button", text);
    b.type = "button";
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        await onClick();
      } catch (error) {
        status(error.message);
      }
      b.disabled = false;
    });
    return b;
  };

  function row(post) {
    const li = el("li");
    const img = el("img");
    img.src = post.thumb_sm_url;
    img.alt = "";
    img.loading = "lazy";

    const caption = el("p", post.caption || "(no caption)");
    const actions = el("div");

    const normal = () => actions.replaceChildren(
      button("EDIT", () => {
        const input = el("textarea");
        input.rows = 3;
        input.maxLength = 2200;
        input.value = post.caption;
        input.setAttribute("aria-label", "Caption");

        caption.replaceWith(input);

        actions.replaceChildren(
          button("SAVE", async () => {
            post = await api(`/api/posts/${post.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ caption: input.value }),
            });

            caption.textContent = post.caption || "(no caption)";
            input.replaceWith(caption);
            normal();
            status("Saved.");
          }),
          button("CANCEL", () => {
            input.replaceWith(caption);
            normal();
          }),
        );

        input.focus();
      }),
      button("DELETE", async () => {
        if (!confirm("Delete this post permanently?")) return;

        await api(`/api/posts/${post.id}`, { method: "DELETE" });
        li.remove();
        status("Deleted.");
      }),
    );

    normal();
    li.append(img, caption, actions);
    return li;
  }

  async function load() {
    const posts = await api("/api/posts");
    $("posts").replaceChildren(...posts.map(row));
  }

  async function enter() {
    view(true);
    await Promise.all([load(), loadProfile()]);
  }

  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    status("");

    try {
      await api("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: $("password").value }),
      });

      $("password").value = "";
      await enter();
    } catch (error) {
      status(error.message);
    }
  });

  $("logout").addEventListener("click", async () => {
    try {
      await api("/api/logout", { method: "POST" });
      view(false);
      status("Logged out.");
    } catch (error) {
      status(error.message);
    }
  });

  function resetPreview() {
    const preview = $("preview");
    if (preview.src.startsWith("blob:")) URL.revokeObjectURL(preview.src);

    const file = $("image").files[0];
    preview.hidden = !file;

    if (file) preview.src = URL.createObjectURL(file);
  }

  $("image").addEventListener("change", resetPreview);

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

  function canvasBlob(canvas, quality = 0.9) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error("Could not process image.")),
        "image/webp",
        quality
      );
    });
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
      const main = await canvasBlob(drawContain(source, 2160), 0.92);
      const thumb = await canvasBlob(drawSquare(source, 720), 0.84);
      const thumbSm = await canvasBlob(drawSquare(source, 360), 0.84);

      return { main, thumb, thumbSm };
    } finally {
      source.close?.();
    }
  }

  async function uploadBlob(upload, blob) {
    const res = await fetch(upload.signedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "image/webp",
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
  }

  $("avatarFile").addEventListener("change", () => {
    const file = $("avatarFile").files[0];
    if (file) $("avatar").src = URL.createObjectURL(file);
  });

  $("profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("saveProfile").disabled = true;
    status("Saving profile...");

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

      $("avatarFile").value = "";
      await loadProfile();
      status("Profile saved.");
    } catch (error) {
      status(error.message);
    } finally {
      $("saveProfile").disabled = false;
    }
  });

  $("create").addEventListener("submit", async (e) => {
    e.preventDefault();

    const file = $("image").files[0];
    if (!file) {
      status("Select an image.");
      return;
    }

    $("publish").disabled = true;
    status("Preparing image...");

    try {
      const blobs = await prepareImage(file);

      status("Creating secure upload links...");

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

      status("Uploading image...");

      await uploadBlob(uploads.main, blobs.main);
      await uploadBlob(uploads.thumb, blobs.thumb);
      await uploadBlob(uploads.thumb_sm, blobs.thumbSm);

      status("Publishing...");

      const post = await api("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paths: [uploads.main.path, uploads.thumb.path, uploads.thumb_sm.path],
          caption: $("caption").value,
        }),
      });

      $("create").reset();
      resetPreview();
      status(`Published post #${post.id}.`);
      await load();
    } catch (error) {
      status(error.message);
    } finally {
      $("publish").disabled = false;
    }
  });

  api("/api/me")
    .then(({ admin }) => (admin ? enter() : view(false)))
    .catch((error) => status(error.message));
})();
