/* Small helpers shared by the admin and the Start page:
   1. Live-site status badge (is my change published yet?)
   2. Warning when a very large photo is picked for upload */
(function () {
  var REPO = "Naitikkaklotar/architect-portfolio";
  var SITE = "https://architect-portfolio.kkarchitect.workers.dev";

  /* ---------- 1. Live-site status + deploy lock ---------- */
  var ESTIMATE_SEC = 150; // ~2.5 minutes typical Cloudflare deploy
  var LOCK_TIMEOUT_SEC = 360; // never leave the editor blocked longer than this
  var badge = document.createElement("a");
  badge.id = "kk-status";
  badge.href = SITE;
  badge.target = "_blank";
  badge.rel = "noopener";
  badge.setAttribute("data-state", "loading");
  badge.innerHTML = '<span class="kk-dot"></span><span class="kk-status-text">Checking the live site…</span>';
  document.addEventListener("DOMContentLoaded", function () {
    document.body.appendChild(badge);
  });
  if (document.body) document.body.appendChild(badge);

  var lockEl = null;
  var lockTimer = null;
  var lockStartedAt = 0;
  var pollTimer = null;
  var wasBusy = false;

  function ago(iso) {
    var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    return Math.round(s / 86400) + " days ago";
  }

  function formatClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function setState(state, text) {
    badge.setAttribute("data-state", state);
    badge.querySelector(".kk-status-text").textContent = text;
  }

  function ensureLock() {
    if (lockEl) return lockEl;
    lockEl = document.createElement("div");
    lockEl.id = "kk-deploy-lock";
    lockEl.setAttribute("role", "alertdialog");
    lockEl.setAttribute("aria-modal", "true");
    lockEl.setAttribute("aria-labelledby", "kk-deploy-title");
    lockEl.innerHTML =
      '<div class="kk-deploy-card">' +
      '<div class="kk-deploy-spinner" aria-hidden="true"></div>' +
      '<h2 id="kk-deploy-title">Publishing to the live site</h2>' +
      '<p class="kk-deploy-copy">Please wait. Editing is paused so another change does not interrupt this publish.</p>' +
      '<p class="kk-deploy-timer"><span class="kk-deploy-elapsed">0:00</span>' +
      ' <span class="kk-deploy-sep">·</span> ' +
      'about <span class="kk-deploy-left">2:30</span> left</p>' +
      '<div class="kk-deploy-bar" aria-hidden="true"><span class="kk-deploy-bar-fill"></span></div>' +
      '<p class="kk-deploy-hint">Usually finishes in about 2 minutes. Keep this tab open.</p>' +
      '<a class="kk-deploy-site" href="' +
      SITE +
      '" target="_blank" rel="noopener">Open live site</a>' +
      '<button type="button" class="kk-deploy-dismiss">Keep editing</button>' +
      "</div>";
    document.body.appendChild(lockEl);
    var dismiss = lockEl.querySelector(".kk-deploy-dismiss");
    if (dismiss) {
      dismiss.addEventListener("click", function () {
        if (typeof window.kkUnlockPublish === "function") window.kkUnlockPublish();
        setState("unknown", "Publish check closed — refresh the live site if you need to confirm");
      });
    }

    // Block keyboard shortcuts that could save/publish while locked.
    document.addEventListener(
      "keydown",
      function (event) {
        if (!document.body.classList.contains("kk-deploy-busy")) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        var meta = event.metaKey || event.ctrlKey;
        if (meta && /^[sSpP]$/.test(event.key)) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      true
    );
    return lockEl;
  }

  function tickLockClock() {
    if (!lockEl || !document.body.classList.contains("kk-deploy-busy")) return;
    var elapsed = Math.max(0, (Date.now() - lockStartedAt) / 1000);
    var left = Math.max(0, ESTIMATE_SEC - elapsed);
    var pct = Math.min(95, Math.round((elapsed / ESTIMATE_SEC) * 100));
    var elapsedNode = lockEl.querySelector(".kk-deploy-elapsed");
    var leftNode = lockEl.querySelector(".kk-deploy-left");
    var fill = lockEl.querySelector(".kk-deploy-bar-fill");
    if (elapsedNode) elapsedNode.textContent = formatClock(elapsed);
    if (leftNode) {
      leftNode.textContent = left > 0 ? formatClock(left) : "finishing…";
    }
    if (fill) fill.style.width = pct + "%";
  }

  function setDeployLock(busy, startedIso) {
    ensureLock();
    if (busy) {
      var startMs = startedIso ? new Date(startedIso).getTime() : Date.now();
      // Keep the earliest start time so a later "Changes saved" notice cannot
      // reset the clock and wait forever for a deploy that already began.
      if (!lockStartedAt) lockStartedAt = startMs;
      else lockStartedAt = Math.min(lockStartedAt, startMs);
      document.body.classList.add("kk-deploy-busy");
      lockEl.classList.add("is-on");
      tickLockClock();
      if (!lockTimer) lockTimer = setInterval(tickLockClock, 1000);
      schedulePoll(5000);
    } else {
      document.body.classList.remove("kk-deploy-busy");
      lockEl.classList.remove("is-on");
      if (lockTimer) {
        clearInterval(lockTimer);
        lockTimer = null;
      }
      lockStartedAt = 0;
      schedulePoll(20000);
    }
  }

  var publishStartedAt = 0; // set when user clicks Publish; wait for a newer Actions run

  function clearPublishWait(message) {
    publishStartedAt = 0;
    wasBusy = false;
    setDeployLock(false);
    if (message) setState("fail", message);
  }

  /** Lock immediately on Publish / Hide / Show — before GitHub Actions shows up. */
  window.kkLockForPublish = function () {
    // Do not move publishStartedAt forward if we are already waiting — that
    // made the overlay wait for a newer Actions run that never comes.
    if (!publishStartedAt) publishStartedAt = Date.now();
    wasBusy = true;
    setState("busy", "Publishing… please wait");
    setDeployLock(true, new Date(publishStartedAt).toISOString());
    check();
  };

  /** Unlock only if the change never reached GitHub (failed save). */
  window.kkUnlockPublish = function () {
    publishStartedAt = 0;
    wasBusy = false;
    setDeployLock(false);
    check();
  };

  function schedulePoll(ms) {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(check, ms);
  }

  function authHeaders() {
    var headers = { Accept: "application/vnd.github+json" };
    try {
      var raw = localStorage.getItem("decap-cms-user") || localStorage.getItem("netlify-cms-user");
      if (raw) {
        var user = JSON.parse(raw);
        if (user && user.token) headers.Authorization = "Bearer " + user.token;
      }
    } catch (e) {}
    return headers;
  }

  function check() {
    fetch(
      "https://api.github.com/repos/" + REPO + "/actions/runs?branch=main&per_page=1",
      { headers: authHeaders(), cache: "no-store" }
    )
      .then(function (r) {
        if (!r.ok) throw new Error("status " + r.status);
        return r.json();
      })
      .then(function (data) {
        var run = data.workflow_runs && data.workflow_runs[0];
        if (!run) {
          if (!publishStartedAt) setDeployLock(false);
          return setState("unknown", "Live site status unavailable");
        }

        var runCreated = new Date(run.created_at).getTime();
        var runUpdated = new Date(run.updated_at).getTime();
        var waitedSec = publishStartedAt ? (Date.now() - publishStartedAt) / 1000 : 0;
        var waitingForNewRun =
          publishStartedAt &&
          runCreated < publishStartedAt - 3000 &&
          run.status === "completed";

        // A successful deploy that finished after we clicked Publish counts,
        // even if GitHub created the run a few seconds earlier than our click.
        if (
          publishStartedAt &&
          run.status === "completed" &&
          run.conclusion === "success" &&
          runUpdated >= publishStartedAt - 15000
        ) {
          waitingForNewRun = false;
        }

        if (waitingForNewRun && waitedSec > LOCK_TIMEOUT_SEC) {
          clearPublishWait(
            "Publish did not start a new deploy. Check the live site, then try Publish again."
          );
          return;
        }

        if (run.status !== "completed" || waitingForNewRun) {
          wasBusy = true;
          if (!waitingForNewRun) {
            setDeployLock(true, run.run_started_at || run.created_at);
          } else {
            setDeployLock(true, new Date(publishStartedAt).toISOString());
          }
          return setState("busy", "Publishing… please wait — editing is paused");
        }

        // If we just published, ignore an older completed run until this one finishes.
        if (publishStartedAt && runUpdated < publishStartedAt - 3000) {
          if (waitedSec > LOCK_TIMEOUT_SEC) {
            clearPublishWait(
              "Publish did not start a new deploy. Check the live site, then try Publish again."
            );
            return;
          }
          wasBusy = true;
          setDeployLock(true, new Date(publishStartedAt).toISOString());
          return setState("busy", "Publishing… please wait — editing is paused");
        }

        publishStartedAt = 0;
        setDeployLock(false);
        if (run.conclusion === "success") {
          if (wasBusy) {
            wasBusy = false;
            showToast(
              "<strong>Live site updated.</strong><br>You can edit again. Refresh the website to see the change."
            );
          }
          return setState("ok", "Live site is up to date · updated " + ago(run.updated_at));
        }
        wasBusy = false;
        setState("fail", "The last publish did not finish. Please tell your developer.");
      })
      .catch(function () {
        if (
          publishStartedAt &&
          (Date.now() - publishStartedAt) / 1000 > LOCK_TIMEOUT_SEC
        ) {
          clearPublishWait(
            "Could not check the deploy. Editing is unlocked — refresh the live site to confirm."
          );
          return;
        }
        // Keep an existing lock if we already know a publish is running.
        if (!document.body.classList.contains("kk-deploy-busy")) {
          setState("unknown", "Live site status unavailable");
        }
      });
  }
  check();
  schedulePoll(20000);

  /* ---------- 2. Big photo warning ---------- */
  var LIMIT = 5 * 1024 * 1024;
  var toast;
  var toastTimer;

  function showToast(html) {
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "kk-toast";
      toast.setAttribute("role", "status");
      document.body.appendChild(toast);
    }
    toast.innerHTML =
      html + '<button type="button" aria-label="Close" id="kk-toast-close">×</button>';
    toast.style.display = "block";
    document.getElementById("kk-toast-close").onclick = function () {
      toast.style.display = "none";
    };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.style.display = "none";
    }, 20000);
  }

  function inspect(files) {
    if (!files) return;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (f.type && f.type.indexOf("image/") === 0 && f.size > LIMIT) {
        var mb = (f.size / 1048576).toFixed(1);
        var name = f.name.replace(/[<>&"]/g, "");
        showToast(
          "<strong>This photo is large (" +
            mb +
            " MB).</strong><br>“" +
            name +
            "” will upload slowly. For best results shrink it to about 2000 pixels wide (under 3 MB) with " +
            '<a href="https://squoosh.app" target="_blank" rel="noopener">squoosh.app</a>, then upload it again. You can still continue if you prefer.'
        );
        return;
      }
    }
  }

  document.addEventListener(
    "change",
    function (e) {
      if (e.target && e.target.type === "file") inspect(e.target.files);
    },
    true
  );
  document.addEventListener(
    "drop",
    function (e) {
      if (e.dataTransfer) inspect(e.dataTransfer.files);
    },
    true
  );
})();

/* Form structure: section headings, simpler gallery items, default photo grid,
   page-link under the title, and a reminder after Save. */
(function () {
  function labelOf(box) {
    var el = box.querySelector('[class*="FieldLabel"]');
    return el ? String(el.textContent || "").replace(/\s+/g, " ").trim() : "";
  }

  function nestedInList(box) {
    var p = box.parentElement;
    while (p) {
      var c = String(p.className || "");
      if (/ListItem-listControlItem|SortableListItem/.test(c)) return true;
      p = p.parentElement;
    }
    return false;
  }

  var SECTIONS = [
    { re: /^Project name$/i, title: "1 · About the project", first: true },
    { re: /^Cover photo$/i, title: "2 · Photos" },
    { re: /^Project description$/i, title: "3 · The story" },
    { re: /^Extra:/i, title: "4 · Optional extras  ·  leave empty if you don't need them", once: true },
  ];

  function markSections() {
    document.querySelectorAll('[class*="ControlContainer"]').forEach(function (box) {
      if (nestedInList(box)) return;
      var text = labelOf(box);
      if (!text) return;

      if (/^Extra:/i.test(text)) box.classList.add("kk-extra");

      SECTIONS.forEach(function (sec) {
        if (!sec.re.test(text)) return;
        if (box.previousElementSibling && box.previousElementSibling.classList.contains("kk-section")) return;
        if (
          sec.once &&
          Array.prototype.some.call(document.querySelectorAll(".kk-section"), function (el) {
            return el.textContent === sec.title;
          })
        ) {
          return;
        }
        var bar = document.createElement("div");
        bar.className = "kk-section" + (sec.first ? " kk-section-first" : "");
        bar.textContent = sec.title;
        box.parentNode.insertBefore(bar, box);
      });
    });
  }

  function addSlugNote() {
    document.querySelectorAll('[class*="ControlContainer"]').forEach(function (box) {
      if (nestedInList(box)) return;
      if (!/^Project name$/i.test(labelOf(box))) return;
      if (box.querySelector(".kk-slug")) return;
      var note = document.createElement("p");
      note.className = "kk-slug";
      var m = String(location.hash || "").match(/\/entries\/([^/?#]+)/);
      note.textContent = m
        ? "Page link on the website: /projects/" + decodeURIComponent(m[1])
        : "The page link is made from this name, for example Vrindavan Bungalow → /projects/vrindavan-bungalow. It does not change if you rename the project later.";
      box.appendChild(note);
    });
  }

  function hidePhotoExtras() {
    document.querySelectorAll('[class*="ListItem-listControlItem"], [class*="SortableListItem"]').forEach(function (item) {
      if (item.querySelector(".kk-more-btn")) return;
      var extras = [];
      item.querySelectorAll('[class*="ControlContainer"]').forEach(function (box) {
        if (/^More:/.test(labelOf(box))) extras.push(box);
      });
      if (!extras.length) return;
      extras.forEach(function (box) {
        box.classList.add("kk-photo-more");
      });
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kk-more-btn";
      btn.textContent = "More options for this photo";
      btn.addEventListener("click", function () {
        var open = item.classList.toggle("kk-photo-open");
        btn.textContent = open ? "Hide extra options" : "More options for this photo";
      });
      extras[0].parentNode.insertBefore(btn, extras[0]);
    });
  }

  function titleFromImagePath(path) {
    var name = String(path || "").split("/").pop() || "";
    name = name.replace(/\.[^.]+$/, "");
    name = name.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    if (!name || /^[0-9a-f-]{8,}$/i.test(name.replace(/\s/g, ""))) return "";
    return name.replace(/\b\w/g, function (c) {
      return c.toUpperCase();
    });
  }

  /** Make each gallery row clearer on phones: big photo title field + helpful prompt. */
  function enhanceGalleryCaptions() {
    if (!/#\/collections\/projects\//.test(location.hash || "")) return;

    document.querySelectorAll('[class*="ControlContainer"]').forEach(function (box) {
      if (nestedInList(box)) return;
      if (!/^Gallery photos$/i.test(labelOf(box))) return;
      if (!box.querySelector(".kk-gallery-tip")) {
        var tip = document.createElement("div");
        tip.className = "kk-gallery-tip";
        tip.innerHTML =
          "<strong>On your phone:</strong> tap <em>Add</em>, upload a photo, then type the photo title in the big box under it (Kitchen, Bedroom…).";
        var label = box.querySelector('[class*="FieldLabel"]');
        if (label && label.nextSibling) box.insertBefore(tip, label.nextSibling);
        else box.insertBefore(tip, box.firstChild.nextSibling);
      }
      box.classList.add("kk-gallery-block");
    });

    var photoIndex = 0;
    document.querySelectorAll('[class*="ListItem-listControlItem"], [class*="SortableListItem"]').forEach(function (item) {
      var captionBox = null;
      var imageBox = null;
      item.querySelectorAll(':scope > [class*="ControlContainer"], :scope > * > [class*="ControlContainer"], [class*="ControlContainer"]').forEach(function (box) {
        if (box.closest('[class*="ListItem-listControlItem"], [class*="SortableListItem"]') !== item) return;
        var label = labelOf(box);
        if (/^(Caption|Photo title)$/i.test(label)) {
          captionBox = box;
          box.classList.add("kk-caption-field");
          var fieldLabel = box.querySelector('[class*="FieldLabel"]');
          if (fieldLabel && !/photo title/i.test(fieldLabel.textContent || "")) {
            fieldLabel.textContent = "Photo title";
          }
          var input = box.querySelector('input[type="text"]');
          if (input) {
            input.setAttribute("placeholder", "e.g. Kitchen, Living room, Courtyard");
            input.setAttribute("autocomplete", "off");
            input.setAttribute("enterkeyhint", "done");
          }
          if (!box.querySelector(".kk-caption-help")) {
            var help = document.createElement("p");
            help.className = "kk-caption-help";
            help.textContent = "This short title shows under the photo on the website.";
            box.appendChild(help);
          }
        }
        if (/^Photo$/i.test(label)) imageBox = box;
      });

      if (!captionBox || !imageBox) return;

      photoIndex += 1;
      item.classList.add("kk-gallery-item");

      if (!item.querySelector(".kk-photo-step")) {
        var step = document.createElement("div");
        step.className = "kk-photo-step";
        step.textContent = "Photo " + photoIndex + " — upload, then add a title";
        item.insertBefore(step, item.firstChild);
      } else {
        item.querySelector(".kk-photo-step").textContent =
          "Photo " + photoIndex + " — upload, then add a title";
      }

      var imgText = imageBox.innerText || "";
      var hasImage =
        /\/uploads\//.test(imgText) ||
        !!imageBox.querySelector("img") ||
        /remove/i.test(imgText);
      captionBox.classList.toggle("kk-caption-needed", hasImage);

      var input = captionBox.querySelector('input[type="text"]');
      if (input && hasImage && !String(input.value || "").trim()) {
        var match = imgText.match(/\/uploads\/[^\s)]+\.(?:jpe?g|png|webp|gif)/i);
        if (match) {
          var guessed = titleFromImagePath(match[0]);
          if (guessed && !input.dataset.kkGuessed) {
            input.dataset.kkGuessed = "1";
            try {
              var setter = Object.getOwnPropertyDescriptor(
                window.HTMLInputElement.prototype,
                "value"
              ).set;
              setter.call(input, guessed);
              input.dispatchEvent(new Event("input", { bubbles: true }));
              input.dispatchEvent(new Event("change", { bubbles: true }));
            } catch (e) {
              input.value = guessed;
              input.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
        }
      }
    });
  }

  var gridTried = "";
  function preferGrid() {
    var hash = location.hash || "";
    if (!/#\/collections\/projects\/?$/.test(hash)) return;
    if (gridTried === hash) return;
    var buttons = document.querySelectorAll('[class*="ViewControlsButton"]');
    if (buttons.length < 2) return;
    var grid = buttons[buttons.length - 1];
    if (/buttonActive/.test(grid.className)) {
      gridTried = hash;
      return;
    }
    grid.click();
    gridTried = hash;
  }

  var savedOnce = false;
  function remindAfterSave() {
    var body = document.body ? document.body.innerText : "";
    var saved = /CHANGES SAVED/i.test(body);
    if (saved && !savedOnce) {
      savedOnce = true;
      if (typeof window.kkLockForPublish === "function") {
        window.kkLockForPublish();
      }
    }
    if (!saved) savedOnce = false;
  }

  // Lock the moment Publish is clicked — not after the save finishes.
  document.addEventListener(
    "click",
    function (event) {
      if (document.body.classList.contains("kk-deploy-busy")) return;
      var button = event.target && event.target.closest ? event.target.closest("button") : null;
      if (!button) return;
      var label = (button.textContent || "").replace(/\s+/g, " ").trim();
      var isPublish =
        /PublishButton/i.test(button.className || "") ||
        /^publish(\s|$)/i.test(label) ||
        /^publish now$/i.test(label);
      if (!isPublish) return;
      if (typeof window.kkLockForPublish === "function") window.kkLockForPublish();
    },
    true
  );

  function relabelLogin() {
    document.querySelectorAll("button").forEach(function (button) {
      if (/login with github/i.test(button.textContent || "")) {
        button.textContent = "Log in";
      }
    });
  }

  var GH_REPO = "Naitikkaklotar/architect-portfolio";

  function cmsToken() {
    var keys = ["decap-cms-user", "netlify-cms-user"];
    for (var i = 0; i < keys.length; i += 1) {
      try {
        var user = JSON.parse(localStorage.getItem(keys[i]) || "null");
        if (user && user.token) return user.token;
      } catch (e) {}
    }
    return "";
  }

  function decodeB64(b64) {
    var bin = atob(String(b64).replace(/\s/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeB64(text) {
    var bytes = new TextEncoder().encode(text);
    var bin = "";
    for (var i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function withHidden(text, hidden) {
    var match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return null;
    var fm = match[1];
    var line = "hidden: " + (hidden ? "true" : "false");
    fm = /^hidden:\s*(true|false)\s*$/m.test(fm)
      ? fm.replace(/^hidden:\s*(true|false)\s*$/m, line)
      : fm + "\n" + line;
    return "---\n" + fm + "\n---" + text.slice(match[0].length);
  }

  function paintToggle(button, hidden) {
    button.setAttribute("data-on", hidden ? "0" : "1");
    button.setAttribute("aria-pressed", hidden ? "false" : "true");
    button.querySelector(".kk-vis-label").textContent = hidden ? "Hidden" : "On website";
    var card = button.closest("a");
    if (card) card.classList.toggle("kk-card-hidden", hidden);
  }

  function showNote(html) {
    var toast = document.getElementById("kk-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "kk-toast";
      toast.setAttribute("role", "status");
      document.body.appendChild(toast);
    }
    toast.innerHTML = html + '<button type="button" aria-label="Close" id="kk-toast-close">×</button>';
    toast.style.display = "block";
    var close = document.getElementById("kk-toast-close");
    if (close) close.onclick = function () { toast.style.display = "none"; };
  }

  function mountVisibilityToggles() {
    if (!/#\/collections\/projects\/?$/.test(location.hash || "")) return;
    var token = cmsToken();
    if (!token) return;
    document.querySelectorAll('a[href*="/collections/projects/entries/"]').forEach(function (card) {
      if (card.querySelector(".kk-vis")) return;
      var match = (card.getAttribute("href") || "").match(/entries\/([^/?#]+)/);
      if (!match) return;
      var slug = decodeURIComponent(match[1]);
      var button = document.createElement("button");
      button.type = "button";
      button.className = "kk-vis";
      button.innerHTML = '<span class="kk-vis-label">…</span><span class="kk-vis-track"><span class="kk-vis-knob"></span></span>';
      button.disabled = true;
      ["pointerdown", "mousedown"].forEach(function (type) {
        button.addEventListener(type, function (event) {
          event.stopPropagation();
        });
      });
      button.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
      });
      card.classList.add("kk-project-card");
      card.appendChild(button);

      // Per-project folders: content/projects/<slug>/index.md (not <slug>.md).
      var fileUrl =
        "https://api.github.com/repos/" +
        GH_REPO +
        "/contents/content/projects/" +
        encodeURIComponent(slug) +
        "/index.md";

      function markToggleUnavailable() {
        button.removeAttribute("data-on");
        button.setAttribute("aria-pressed", "false");
        button.querySelector(".kk-vis-label").textContent = "Can't load";
        button.disabled = true;
        button.title = "Could not read this project file. Open it and use Hide this project instead.";
        card.classList.remove("kk-card-hidden");
      }

      fetch(fileUrl + "?ref=main", {
        cache: "no-store",
        headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" },
      })
        .then(function (response) {
          if (!response.ok) throw new Error("status " + response.status);
          return response.json();
        })
        .then(function (data) {
          if (!data || !data.content || !data.sha) throw new Error("missing");
          var hidden = /^hidden:\s*true\s*$/m.test(decodeB64(data.content).split("---")[1] || "");
          paintToggle(button, hidden);
          button.disabled = false;
          button.removeAttribute("title");
        })
        .catch(function () {
          // Do not assume visible — a failed fetch used to paint "On website" incorrectly.
          markToggleUnavailable();
        });

      button.addEventListener("click", function () {
        if (button.disabled || !button.hasAttribute("data-on")) return;
        if (document.body.classList.contains("kk-deploy-busy")) return;
        var nextHidden = button.getAttribute("data-on") !== "0";
        button.disabled = true;
        // Lock instantly so nothing else can be clicked while this save + deploy runs.
        if (typeof window.kkLockForPublish === "function") window.kkLockForPublish();
        fetch(fileUrl + "?ref=main&t=" + Date.now(), {
          cache: "no-store",
          headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" },
        })
          .then(function (response) {
            if (!response.ok) throw new Error("status " + response.status);
            return response.json();
          })
          .then(function (data) {
            if (!data || !data.content || !data.sha) throw new Error("missing");
            var next = withHidden(decodeB64(data.content), nextHidden);
            if (!next) throw new Error("Could not update this project");
            return fetch(fileUrl, {
              method: "PUT",
              headers: {
                Authorization: "Bearer " + token,
                Accept: "application/vnd.github+json",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                message: (nextHidden ? "Hide " : "Show ") + slug.replace(/-/g, " "),
                content: encodeB64(next),
                sha: data.sha,
                branch: "main",
              }),
            });
          })
          .then(function (response) {
            if (!response.ok) throw new Error("GitHub did not save the change");
            paintToggle(button, nextHidden);
            showNote(
              "<strong>" +
                (nextHidden ? "Hidden from the website." : "Visible on the website again.") +
                "</strong> Publishing now — please wait."
            );
          })
          .catch(function () {
            if (typeof window.kkUnlockPublish === "function") window.kkUnlockPublish();
            showNote("<strong>Could not change this project.</strong> Open it and use “Hide this project” instead.");
          })
          .then(function () {
            if (button.hasAttribute("data-on") && !document.body.classList.contains("kk-deploy-busy")) {
              button.disabled = false;
            }
          });
      });
    });
  }

  function tick() {
    relabelLogin();
    markSections();
    addSlugNote();
    hidePhotoExtras();
    enhanceGalleryCaptions();
    preferGrid();
    remindAfterSave();
    mountVisibilityToggles();
  }

  var timer;
  new MutationObserver(function () {
    clearTimeout(timer);
    timer = setTimeout(tick, 180);
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", tick);
})();
