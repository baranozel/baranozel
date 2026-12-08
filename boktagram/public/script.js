(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const viewer = $("viewer");
  let profile = {};
  let posts = []; // newest first
  let index = 0;

  const getJson = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    return res.json();
  };
  const formatDate = (iso) =>
    new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

  function renderProfile() {
    document.title = profile.displayName;
    $("name").textContent = profile.displayName;
    $("handle").textContent = $("postUser").textContent = "@" + profile.username;
    $("bio").textContent = profile.bio;
    $("photo").src = $("postPhoto").src = profile.profileImage;
    $("photo").alt = profile.displayName;
  }

  function renderGrid() {
    const fragment = document.createDocumentFragment();
    posts.forEach((post, i) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      const img = new Image();
      button.type = "button";
      img.alt = post.caption || `Post ${posts.length - i}`;
      img.loading = i < 6 ? "eager" : "lazy";
      img.decoding = "async";
      img.sizes = "(max-width: 735px) 33vw, 296px";
      img.srcset = `${post.thumb_sm_url} 360w, ${post.thumb_url} 720w`;
      img.src = post.thumb_url;
      button.append(img);
      const label = document.createElement("span");
      label.className = "grid__label";
      label.setAttribute("aria-hidden", "true");
      const number = document.createElement("b");
      number.textContent = `№ ${String(posts.length - i).padStart(3, "0")}`;
      const text = document.createElement("span");
      text.textContent = post.caption;
      label.append(number, text);
      button.append(label);
      button.addEventListener("click", () => open(i));
      item.append(button);
      fragment.append(item);
    });
    $("grid").replaceChildren(fragment);
    $("count").textContent = posts.length;
    $("empty").hidden = true;
    if (!posts.length) showMessage("No posts yet.");
  }

  /* ---------- texts ---------- */
  function renderTexts(list) {
    const items = list.map((item) => {
      const li = document.createElement("li");
      const photo = new Image(40, 40);
      photo.src = profile.profileImage;
      photo.alt = "";
      const content = document.createElement("div");
      const head = document.createElement("div");
      head.className = "feed__head";
      const user = document.createElement("b");
      user.textContent = "@" + profile.username;
      const time = document.createElement("time");
      time.className = "muted";
      time.dateTime = item.created_at;
      time.textContent = formatDate(item.created_at);
      const body = document.createElement("p");
      body.className = "feed__body";
      body.dir = "auto";
      body.textContent = item.body;
      head.append(user, time);
      content.append(head, body);
      li.append(photo, content);
      return li;
    });
    $("feed").replaceChildren(...items);
    $("textCount").textContent = list.length;
    $("feedEmpty").textContent = "No texts yet.";
    $("feedEmpty").hidden = list.length > 0;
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
    const choose = (t) => {
      selectTab(t);
      // keeps the tab after refresh; /#texts can be shared
      history.replaceState(history.state, "", t.id === "tab-texts" ? "#texts" : location.pathname);
    };
    tab.addEventListener("click", () => choose(tab));
    tab.addEventListener("keydown", (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      choose(next);
      next.focus();
    });
  });
  if (location.hash === "#texts") selectTab($("tab-texts"));

  function showMessage(text, canRetry = false) {
    $("emptyText").textContent = text;
    $("reload").hidden = !canRetry;
    $("empty").hidden = false;
  }

  /* ---------- viewer ---------- */
  function show(i) {
    if (i < 0 || i >= posts.length) return;
    index = i;
    const post = posts[i];
    const image = $("postImage");
    image.removeAttribute("src");
    $("media").classList.add("is-loading");
    image.alt = post.caption || `Post ${posts.length - i}`;
    image.src = post.image_url;
    $("caption").textContent = post.caption;
    $("date").textContent = formatDate(post.created_at);
    $("date").dateTime = post.created_at;
    $("postNumber").textContent = `№ ${String(posts.length - i).padStart(3, "0")}`;
    $("prev").disabled = i === 0;
    $("next").disabled = i === posts.length - 1;
    $("post").scrollTop = 0;
    [posts[i + 1], posts[i - 1]].forEach((p) => { if (p) new Image().src = p.image_url; });
  }

  function open(i) {
    show(i);
    viewer.showModal();
    history.pushState({ post: true }, ""); // phone "back" closes the post
  }

  ["load", "error"].forEach((type) =>
    $("postImage").addEventListener(type, () => $("media").classList.remove("is-loading")));

  viewer.addEventListener("close", () => {
    if ($("confirm").open) $("confirm").close();
    if (history.state?.post) history.back();
    const button = $("grid").children[index]?.firstElementChild;
    button?.scrollIntoView({ block: "nearest" });
    button?.focus({ preventScroll: true });
  });
  window.addEventListener("popstate", () => { if (viewer.open) viewer.close(); });

  $("close").addEventListener("click", () => viewer.close());
  $("prev").addEventListener("click", () => show(index - 1));
  $("next").addEventListener("click", () => show(index + 1));
  viewer.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(index - 1);
    if (e.key === "ArrowRight") show(index + 1);
  });
  // click outside the post closes it (ESC is native to <dialog>)
  viewer.addEventListener("click", (e) => { if (e.target === viewer) viewer.close(); });

  // delete button: only shown to the logged-in admin (the server checks again)
  getJson("/api/me").then(({ admin }) => { $("delete").hidden = !admin; }).catch(() => {});
  $("delete").addEventListener("click", () => {
    $("confirmText").textContent = "This cannot be undone.";
    $("confirm").showModal();
  });
  $("confirmCancel").addEventListener("click", () => $("confirm").close());
  $("confirmOk").addEventListener("click", async () => {
    const id = posts[index].id;
    $("confirmOk").disabled = true;
    $("confirmText").textContent = "Deleting...";
    const res = await fetch(`/api/posts/${id}`, {
      method: "DELETE",
      headers: { "X-Requested-With": "archive" },
    }).catch(() => null);
    $("confirmOk").disabled = false;
    if (!res?.ok) {
      $("confirmText").textContent = "Could not delete. Log in again at /admin.";
      return;
    }
    posts = posts.filter((p) => p.id !== id);
    renderGrid();
    $("confirm").close();
    viewer.close();
  });


  // swipe on the image
  let start = null;
  const media = document.querySelector(".post__media");
  media.addEventListener("touchstart", (e) => {
    const zoomed = window.visualViewport?.scale > 1.05;
    start = e.touches.length === 1 && !zoomed ? e.touches[0] : null;
  }, { passive: true });
  media.addEventListener("touchend", (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
  }, { passive: true });

  function load() {
    $("empty").hidden = true;
    const profileLoaded = getJson("/api/profile");
    // texts load on their own, so a problem there never hides the photos
    Promise.all([profileLoaded, getJson("/api/texts")])
      .then(([p, list]) => { profile = p; renderTexts(list); })
      .catch(() => { $("feedEmpty").textContent = "Could not load texts."; $("feedEmpty").hidden = false; });
    Promise.all([profileLoaded, getJson("/api/posts")])
      .then(([p, list]) => { profile = p; posts = list; renderProfile(); renderGrid(); })
      .catch(() => { $("grid").replaceChildren(); showMessage("Could not load posts.", true); });
  }
  $("reload").addEventListener("click", load);
  load();
})();
