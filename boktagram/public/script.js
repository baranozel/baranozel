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
      button.addEventListener("click", () => open(i));
      item.append(button);
      fragment.append(item);
    });
    $("grid").replaceChildren(fragment);
    $("count").textContent = posts.length;
    if (!posts.length) showMessage("No posts yet.");
  }

  function showMessage(text) {
    $("empty").textContent = text;
    $("empty").hidden = false;
  }

  /* ---------- viewer ---------- */
  function show(i) {
    if (i < 0 || i >= posts.length) return;
    index = i;
    const post = posts[i];
    const image = $("postImage");
    image.removeAttribute("src");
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

  viewer.addEventListener("close", () => {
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
  $("delete").addEventListener("click", async () => {
    if (!confirm("Delete this post permanently?")) return;
    const res = await fetch(`/api/posts/${posts[index].id}`, {
      method: "DELETE",
      headers: { "X-Requested-With": "archive" },
    }).catch(() => null);
    if (!res?.ok) return alert("Could not delete. Log in again at /admin.");
    posts.splice(index, 1);
    renderGrid();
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

  Promise.all([getJson("/api/profile"), getJson("/api/posts")])
    .then(([p, list]) => { profile = p; posts = list; renderProfile(); renderGrid(); })
    .catch(() => showMessage("Could not load posts."));
})();
