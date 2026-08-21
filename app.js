(() => {
  "use strict";

  const STORAGE_KEY = "school-ready-checklist-v1";
  const SCHOOL_MONTH_INDEX = 7;
  const SCHOOL_DAY = 31;

  const taskGroups = {
    p3: [
      "早睡早起，恢復規律作息",
      "縮短使用3C產品的時間",
      "每天安排一󠇡段安靜閱讀的時間",
      "將書桌整理乾淨，迎接新學期",
      "設定新學期目標",
      "保持期待的心情"
    ],
    p4: [
      "書包",
      "餐具組、餐袋",
      "水壺",
      "衛生紙",
      "備用口罩",
      "潔牙用具",
      "鉛筆盒、鉛筆、橡皮擦、直尺"
    ],
    p5: [
      "制服、運動服準備好了",
      "書包、學用品整理好了",
      "鬧鐘設定完成",
      "提早上床睡覺󠇡",
      "會準時起床迎接開學"
    ]
  };

  const allTasks = Object.entries(taskGroups).flatMap(([group, tasks]) =>
    tasks.map((text, index) => ({ id: `${group}-${index}`, group, text }))
  );

  const totalTasks = allTasks.length;
  const pages = Array.from(document.querySelectorAll(".page"));
  const pageStage = document.getElementById("pageStage");
  const startButton = document.getElementById("startButton");
  const prevButton = document.getElementById("prevButton");
  const nextButton = document.getElementById("nextButton");
  const pageDots = document.getElementById("pageDots");
  const swipeHint = document.getElementById("swipeHint");
  const toast = document.getElementById("toast");
  const pageAnnouncement = document.getElementById("pageAnnouncement");
  const progress = document.getElementById("missionProgress");
  const progressFill = document.getElementById("progressFill");
  const progressMarker = document.getElementById("progressMarker");
  // const progressCount = document.getElementById("progressCount"); // 註解：進度計數暫時隱藏
  const unlockBanner = document.getElementById("unlockBanner");
  const unlockText = document.getElementById("unlockText");
  const certificatePage = pages[5];
  const finalDot = document.querySelector(".final-dot");
  const downloadButton = document.getElementById("downloadButton");
  const welcomeModal = document.getElementById("welcomeModal");
  const welcomeConfirm = document.getElementById("welcomeConfirm");

  let currentPage = 0;
  let checkedTasks = loadCheckedTasks();
  let unlocked = checkedTasks.size === totalTasks;
  let animating = false;
  let hintTimer = 0;
  let toastTimer = 0;
  let pointerStart = null;
  let wheelLocked = false;

  // --- Audio ---
  const bgm1Audio = new Audio("audio/bgm1.mp3");
  const bgm2Audio = new Audio("audio/bgm2.mp3");
  [bgm1Audio, bgm2Audio].forEach((audio) => {
    audio.loop = true;
    audio.preload = "auto";
  });

  let audioCtx = null;
  let audioStarted = false;
  let activeBgm = null;

  function getAudioCtx() {
    if (!audioCtx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtor();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function fadeVolume(audio, to, done) {
    const duration = 450;
    const from = audio.volume;
    const start = performance.now();
    const step = () => {
      const progress = Math.min(1, (performance.now() - start) / duration);
      audio.volume = from + (to - from) * progress;
      if (progress < 1) {
        requestAnimationFrame(step);
      } else if (done) {
        done();
      }
    };
    requestAnimationFrame(step);
  }

  function playBgm(target) {
    if (activeBgm === target) return;
    const previous = activeBgm;
    activeBgm = target;
    if (previous) {
      fadeVolume(previous, 0, () => previous.pause());
    }
    if (target) {
      target.currentTime = 0;
      target.volume = 0;
      target.play().catch(() => {});
      fadeVolume(target, 1);
    }
  }

  function updateBgm() {
    if (!audioStarted) return;
    playBgm(currentPage === 0 ? bgm1Audio : bgm2Audio);
  }

  function playSparkle() {
    const ctx = getAudioCtx();
    const now = ctx.currentTime;
    [880, 1318.51, 1760, 2637.02].forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      const start = now + index * 0.05;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.65);
    });
  }

  function playCheck(checked) {
    const ctx = getAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = checked ? 660 : 440;
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  function playChampion() {
    const ctx = getAudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      const start = now + index * 0.11;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.05);
    });
  }

  // --- Particle effects ---
  const fxCanvas = document.getElementById("fxCanvas");
  const fxCtx = fxCanvas.getContext("2d");
  let canvasDpr = 1;
  let particles = [];
  let fxRaf = 0;

  const PARTICLE_COLORS = ["#ffe600", "#ffffff", "#ffd166", "#06d6a0", "#118ab2", "#ef476f", "#ff6d00"];

  function resizeCanvas() {
    canvasDpr = window.devicePixelRatio || 1;
    fxCanvas.width = Math.max(1, Math.round(pageStage.clientWidth * canvasDpr));
    fxCanvas.height = Math.max(1, Math.round(pageStage.clientHeight * canvasDpr));
    fxCtx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
  }

  function spawnBurst(cx, cy, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const power = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power - 2,
        size: 3 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
        life: 1,
        decay: 0.008 + Math.random() * 0.012,
        gravity: 0.14,
        isRect: Math.random() < 0.5
      });
    }
    startFxLoop();
  }

  function burstFromElement(element, count, speed) {
    const stageRect = pageStage.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    spawnBurst(
      elementRect.left - stageRect.left + elementRect.width / 2,
      elementRect.top - stageRect.top + elementRect.height / 2,
      count,
      speed
    );
  }

  function startFxLoop() {
    if (fxRaf) return;
    const step = () => {
      fxCtx.clearRect(0, 0, fxCanvas.width / canvasDpr, fxCanvas.height / canvasDpr);
      for (const particle of particles) {
        particle.life -= particle.decay;
        particle.vy += particle.gravity;
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.rot += particle.vr;
      }
      particles = particles.filter((particle) => particle.life > 0);
      for (const particle of particles) {
        fxCtx.globalAlpha = Math.max(0, Math.min(1, particle.life));
        fxCtx.fillStyle = particle.color;
        if (particle.isRect) {
          fxCtx.save();
          fxCtx.translate(particle.x, particle.y);
          fxCtx.rotate(particle.rot);
          fxCtx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.6);
          fxCtx.restore();
        } else {
          fxCtx.beginPath();
          fxCtx.arc(particle.x, particle.y, particle.size / 2, 0, Math.PI * 2);
          fxCtx.fill();
        }
      }
      fxCtx.globalAlpha = 1;
      if (particles.length) {
        fxRaf = requestAnimationFrame(step);
      } else {
        fxRaf = 0;
        fxCtx.clearRect(0, 0, fxCanvas.width / canvasDpr, fxCanvas.height / canvasDpr);
      }
    };
    fxRaf = requestAnimationFrame(step);
  }

  function championCelebrate() {
    playChampion();
    const stageRect = pageStage.getBoundingClientRect();
    spawnBurst(stageRect.width / 2, stageRect.height / 2, 60, 14);
    for (let i = 0; i < 3; i += 1) {
      window.setTimeout(() => {
        spawnBurst(Math.random() * stageRect.width, Math.random() * stageRect.height * 0.8, 25, 9);
      }, 160 + i * 200);
    }
    certificatePage.classList.add("is-champion");
    window.setTimeout(() => certificatePage.classList.remove("is-champion"), 2600);
  }

  function loadCheckedTasks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const validIds = new Set(allTasks.map((task) => task.id));
      return new Set(Array.isArray(saved) ? saved.filter((id) => validIds.has(id)) : []);
    } catch {
      return new Set();
    }
  }

  function saveCheckedTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...checkedTasks]));
    } catch {
      // The interaction remains usable if storage is unavailable.
    }
  }

  function renderTasks() {
    document.querySelectorAll("[data-task-list]").forEach((list) => {
      const group = list.dataset.taskList;
      const tasks = taskGroups[group];
      const fragment = document.createDocumentFragment();

      tasks.forEach((text, index) => {
        const id = `${group}-${index}`;
        const row = document.createElement("label");
        row.className = "task-row";

        const checkbox = document.createElement("input");
        checkbox.className = "task-checkbox";
        checkbox.type = "checkbox";
        checkbox.checked = checkedTasks.has(id);
        checkbox.dataset.taskId = id;
        checkbox.setAttribute("aria-label", `完成：${text}`);

        const copy = document.createElement("span");
        copy.className = "task-copy";
        copy.setAttribute("aria-hidden", "true");
        copy.textContent = text;

        row.append(checkbox, copy);
        fragment.append(row);
      });

      list.replaceChildren(fragment);
    });
  }

  function getTaipeiDateParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
  }

  function updateCountdown() {
    const { year, month, day } = getTaipeiDateParts();
    const todayUtc = Date.UTC(year, month - 1, day);
    const targetUtc = Date.UTC(year, SCHOOL_MONTH_INDEX, SCHOOL_DAY);
    const remaining = Math.max(0, Math.ceil((targetUtc - todayUtc) / 86400000));
    const countdownDays = document.getElementById("countdownDays");
    countdownDays.textContent = String(remaining);
    countdownDays.parentElement.setAttribute("aria-label", `距離八月三十一日開學還有 ${remaining} 天`);
  }

  function updateProgress({ announceUnlock = false } = {}) {
    const completed = checkedTasks.size;
    const ratio = completed / totalTasks;
    const wasUnlocked = unlocked;
    unlocked = completed === totalTasks;

    progress.style.setProperty("--progress", String(ratio));
    progressFill.style.width = `${ratio * 100}%`;
    progressMarker.style.left = `${ratio * 100}%`;
    // progressCount.textContent = `${completed} / ${totalTasks}`; // 註解：進度計數暫時隱藏
    progress.setAttribute("aria-valuenow", String(completed));
    progress.setAttribute("aria-valuetext", `已完成 ${completed} 項，共 ${totalTasks} 項`);

    certificatePage.hidden = !unlocked;
    certificatePage.toggleAttribute("inert", !unlocked);
    finalDot.hidden = !unlocked;

    if (unlocked) {
      unlockBanner.classList.add("is-unlocked");
      unlockBanner.querySelector(".unlock-icon").textContent = "✨";
      unlockText.textContent = "結業證書已解鎖，向右翻頁查看";

      if (!wasUnlocked) {
        finalDot.classList.add("is-new");
        if (announceUnlock) {
          showToast("太棒了！結業證書已解鎖，向右滑動或按右方向鍵查看 ✨", 4300);
        }
      }
    } else {
      unlockBanner.classList.remove("is-unlocked");
      unlockBanner.querySelector(".unlock-icon").textContent = "🔒";
      unlockText.textContent = `再完成 ${totalTasks - completed} 項任務即可解鎖結業證書`;
      nextButton.classList.remove("is-unlocked");
    }

    updateControls();
  }

  function showToast(message, duration = 2800) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), duration);
  }

  function showSwipeHint() {
    window.clearTimeout(hintTimer);
    swipeHint.hidden = false;
    hintTimer = window.setTimeout(() => {
      swipeHint.hidden = true;
    }, 5200);
  }

  function hideSwipeHint() {
    window.clearTimeout(hintTimer);
    swipeHint.hidden = true;
  }

  function pageCanOpen(index) {
    return index >= 0 && index < pages.length && (index !== 5 || unlocked);
  }

  function updateControls() {
    const onCover = currentPage === 0;
    const onLastAvailablePage = currentPage === (unlocked ? 5 : 4);

    prevButton.hidden = onCover;
    nextButton.hidden = onCover || onLastAvailablePage;
    pageDots.hidden = onCover;

    nextButton.classList.toggle("is-unlocked", currentPage === 4 && unlocked);

    document.querySelectorAll(".page-dot").forEach((dot, index) => {
      dot.classList.toggle("is-current", index === currentPage - 1);
    });
  }

  function navigateTo(nextPage) {
    if (animating || nextPage === currentPage || !pageCanOpen(nextPage)) {
      if (currentPage === 4 && nextPage > currentPage && !unlocked) {
        showToast(`還差 ${totalTasks - checkedTasks.size} 項任務，完成後即可解鎖證書`);
      }
      return;
    }

    const direction = nextPage > currentPage ? "right" : "left";
    const outgoing = pages[currentPage];
    const incoming = pages[nextPage];
    animating = true;
    hideSwipeHint();

    incoming.hidden = false;
    incoming.classList.remove("exit-left", "exit-right", "prepare-left", "prepare-right", "is-active");
    incoming.classList.add(direction === "right" ? "prepare-right" : "prepare-left");
    incoming.setAttribute("aria-hidden", "false");

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        outgoing.classList.remove("is-active");
        outgoing.classList.add(direction === "right" ? "exit-left" : "exit-right");
        incoming.classList.remove("prepare-left", "prepare-right");
        incoming.classList.add("is-active");
      });
    });

    const previousPage = currentPage;
    currentPage = nextPage;
    updateControls();
    updateBgm();
    pageAnnouncement.textContent = `第 ${currentPage + 1} 頁，共 6 頁`;

    window.setTimeout(() => {
      outgoing.classList.remove("exit-left", "exit-right");
      outgoing.setAttribute("aria-hidden", "true");
      if (previousPage !== 5 || !unlocked) {
        outgoing.hidden = previousPage === 5;
      }
      animating = false;
      if (currentPage === 5) {
        championCelebrate();
      }
    }, 440);
  }

  function goPrevious() {
    if (currentPage > 0) {
      navigateTo(currentPage - 1);
    }
  }

  function goNext() {
    if (currentPage === 4 && !unlocked) {
      showToast(`還差 ${totalTasks - checkedTasks.size} 項任務，完成後即可解鎖證書`);
      return;
    }
    navigateTo(currentPage + 1);
  }

  function handleTaskChange(event) {
    const checkbox = event.target.closest(".task-checkbox");
    if (!checkbox) return;

    if (checkbox.checked) {
      checkedTasks.add(checkbox.dataset.taskId);
    } else {
      checkedTasks.delete(checkbox.dataset.taskId);
    }

    playCheck(checkbox.checked);
    saveCheckedTasks();
    updateProgress({ announceUnlock: true });
  }

  welcomeConfirm.addEventListener("click", () => {
    audioStarted = true;
    getAudioCtx();
    welcomeModal.classList.add("is-hiding");
    window.setTimeout(() => {
      welcomeModal.hidden = true;
    }, 320);
    updateBgm();
  });

  startButton.addEventListener("click", () => {
    burstFromElement(startButton, 60, 12);
    playSparkle();
    navigateTo(1);
    window.setTimeout(showSwipeHint, 520);
  });

  downloadButton.addEventListener("click", () => {
    burstFromElement(downloadButton, 80, 13);
    playSparkle();
  });
  prevButton.addEventListener("click", goPrevious);
  nextButton.addEventListener("click", goNext);
  pageStage.addEventListener("change", handleTaskChange);

  document.addEventListener("keydown", (event) => {
    if (currentPage === 0 || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest("input, button, a")) return;

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goPrevious();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goNext();
    }
  });

  pageStage.addEventListener("pointerdown", (event) => {
    if (currentPage === 0 || event.target.closest("input, button, a, label")) return;
    pointerStart = { x: event.clientX, y: event.clientY, time: performance.now() };
  });

  pageStage.addEventListener("pointerup", (event) => {
    if (!pointerStart || currentPage === 0) return;
    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    const elapsed = performance.now() - pointerStart.time;
    pointerStart = null;

    const enoughDistance = Math.abs(deltaX) > Math.min(64, pageStage.clientWidth * 0.12);
    const horizontalGesture = Math.abs(deltaX) > Math.abs(deltaY) * 1.25;
    const intentionalSpeed = Math.abs(deltaX) / Math.max(elapsed, 1) > 0.12;

    if (enoughDistance && horizontalGesture && intentionalSpeed) {
      deltaX < 0 ? goNext() : goPrevious();
    }
  });

  pageStage.addEventListener("pointercancel", () => {
    pointerStart = null;
  });

  pageStage.addEventListener(
    "wheel",
    (event) => {
      if (currentPage === 0 || wheelLocked || Math.abs(event.deltaX) < Math.abs(event.deltaY) || Math.abs(event.deltaX) < 28) return;
      event.preventDefault();
      wheelLocked = true;
      event.deltaX > 0 ? goNext() : goPrevious();
      window.setTimeout(() => {
        wheelLocked = false;
      }, 560);
    },
    { passive: false }
  );

  renderTasks();
  updateCountdown();
  updateProgress();
  updateControls();

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  new ResizeObserver(resizeCanvas).observe(pageStage);

  window.setInterval(updateCountdown, 60 * 60 * 1000);
})();
