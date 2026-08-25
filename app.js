(() => {
  "use strict";

  const STORAGE_KEY = "school-ready-checklist-v2";
  const SCHOOL_MONTH_INDEX = 7;
  const SCHOOL_DAY = 31;

  const taskGroups = {
    p3: [
      "我會自己穿衣服和󠇡鞋子󠇡",
      "我會自己上廁所並洗乾淨雙手",
      "我會自己擦汗和󠇡擤鼻涕",
      "我會自己吃飯和󠇡收拾餐具",
      "我會整理並保管自己的物品",
      "我會設定新學期目標"
    ],
    p5: [
      "我認得󠇡自己的書包和󠇡用品",
      "我會整理鉛筆盒及文具",
      "我會檢查書包裡有沒有忘記帶的物品",
      "我會保管自己的重要物品",
      "我知道哪些物品不能帶到學校"
    ],
    p7: [
      "我知道自己的班級和󠇡座位",
      "我會遵守上課、下課時間",
      "我會專心聽老師說話，並會先舉手再發言",
      "我會和同學友善相處",
      "放學時，我會在指定地點等待",
      "我不󠇡會自己離開校園或跟陌生人走"
    ],
    p9: [
      "我會用完整的句子󠇡說話",
      "我可以把事情的經過說清楚",
      "遇到困難時，我會主動求助",
      "我能勇敢在小組中分享自己的意見",
      "我能說出開心、難過、生氣或害怕的感受"
    ],
    p11: [
      "我會寫自己的名字",
      "我會正確使用基本文具",
      "我會分辨錢幣的金額",
      "我能認識注音並正確拼讀注音",
      "我會分辨形狀與顏色",
      "我可以數󠇡數 1-100"
    ]
  };

  const checkpointPages = ["p3", "p5", "p7", "p9", "p11"];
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
  const downloadButton = document.getElementById("downloadButton");
  const downloadButton2 = document.getElementById("downloadButton2");
  const welcomeModal = document.getElementById("welcomeModal");
  const welcomeConfirm = document.getElementById("welcomeConfirm");

  let currentPage = 0;
  let checkedTasks = loadCheckedTasks();
  let completedCheckpoints = new Set();
  let animating = false;
  let pendingPage = null;
  let hintTimer = 0;
  let toastTimer = 0;
  let pointerStart = null;
  let wheelLocked = false;

  const taskPageIndices = {
    p3: 2,
    p5: 4,
    p7: 6,
    p9: 8,
    p11: 10
  };

  const rewardPageIndices = {
    p3: 3,
    p5: 5,
    p7: 7,
    p9: 9,
    p11: 11
  };

  const CERTIFICATE_PAGE = 12;
  const DOWNLOAD_PAGE = 13;

  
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

  function burstFromPageCenter() {
    const stageRect = pageStage.getBoundingClientRect();
    spawnBurst(stageRect.width / 2, stageRect.height / 2, 80, 16);
    for (let i = 0; i < 3; i += 1) {
      window.setTimeout(() => {
        spawnBurst(Math.random() * stageRect.width, Math.random() * stageRect.height * 0.8, 30, 10);
      }, 160 + i * 200);
    }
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
    burstFromPageCenter();
    pages[currentPage].classList.add("is-champion");
    window.setTimeout(() => pages[currentPage].classList.remove("is-champion"), 2600);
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

  function checkCheckpointComplete(group) {
    const tasks = taskGroups[group];
    return tasks.every((_, index) => checkedTasks.has(`${group}-${index}`));
  }

  function pageCanOpen(index) {
    if (index < 0 || index >= pages.length) return false;
    if (index <= 2) return true; // p1, p2, p3 always accessible
    
    // Check reward pages (p4=3, p6=5, p8=7, p10=9, p12=11)
    const rewardPages = [3, 5, 7, 9, 11];
    if (rewardPages.includes(index)) {
      const taskIdx = index - 1; // corresponding task page
      const group = checkpointPages[rewardPages.indexOf(index)];
      return completedCheckpoints.has(group);
    }
    
    // Task pages p5=4, p7=6, p9=8, p11=10 always accessible if previous content exists
    const taskPages = [4, 6, 8, 10];
    if (taskPages.includes(index)) {
      return true;
    }
    
    // Certificate page (p13=12) - only if all 5 checkpoints complete
    if (index === CERTIFICATE_PAGE) {
      return completedCheckpoints.size === checkpointPages.length;
    }
    
    // Download page (p14=13) - only if certificate unlocked
    if (index === DOWNLOAD_PAGE) {
      return completedCheckpoints.size === checkpointPages.length;
    }
    
    return true;
  }

  function updateControls() {
    const onCover = currentPage === 0;
    const lastAvailablePage = getLastAvailablePage();
    const onLastAvailablePage = currentPage === lastAvailablePage;

    prevButton.hidden = onCover;
    nextButton.hidden = onCover || onLastAvailablePage;
    pageDots.hidden = onCover;

    const rewardPages = [3, 5, 7, 9, 11];
    nextButton.classList.toggle("is-unlocked", rewardPages.includes(currentPage));

    document.querySelectorAll(".page-dot").forEach((dot, index) => {
      const pageIdx = index + 1;
      dot.classList.toggle("is-current", pageIdx === currentPage);
      dot.hidden = !pageCanOpen(pageIdx);
    });
  }

  function getLastAvailablePage() {
    // If all checkpoints complete, can reach p14 (index 13)
    if (completedCheckpoints.size === checkpointPages.length) {
      return DOWNLOAD_PAGE;
    }
    
    // Find the furthest accessible page
    for (let i = pages.length - 1; i >= 0; i--) {
      if (pageCanOpen(i)) return i;
    }
    return 1;
  }

  function updateProgress() {
    const completed = checkedTasks.size;
    const ratio = completed / totalTasks;

    progress.style.setProperty("--progress", String(ratio));
    progressFill.style.width = `${ratio * 100}%`;
    progressMarker.style.left = `${ratio * 100}%`;
    progress.setAttribute("aria-valuenow", String(completed));
    progress.setAttribute("aria-valuetext", `已完成 ${completed} 項，共 ${totalTasks} 項`);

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

  function checkAndUnlockPages({ announce = false } = {}) {
    const certificateWasUnlocked = completedCheckpoints.size === checkpointPages.length;
    let changed = false;
    checkpointPages.forEach((group) => {
      const isComplete = checkCheckpointComplete(group);
      if (isComplete) {
        if (!completedCheckpoints.has(group)) {
          completedCheckpoints.add(group);
          changed = true;
          if (announce) {
            const messages = {
              p3: "太棒了！生活自理能力全通過 ✨ 獲得獎勵頁面",
              p5: "超棒！學習用品整理完成 ✨ 獲得獎勵頁面",
              p7: "好厲害！校園生活適應全通過 ✨ 獲得獎勵頁面",
              p9: "很棒！語言表達能力全通過 ✨ 獲得獎勵頁面",
              p11: "恭喜！基礎學習技能全通過 ✨ 獲得獎勵頁面"
            };
            const certificateIsUnlocked = completedCheckpoints.size === checkpointPages.length;
            const message = certificateIsUnlocked
              ? `${messages[group]}，結業證書已解鎖！`
              : messages[group];
            showToast(message, 5000);
          }
        }
      } else {
        if (completedCheckpoints.has(group)) {
          completedCheckpoints.delete(group);
          changed = true;
        }
      }
    });

    const certificateIsUnlocked = completedCheckpoints.size === checkpointPages.length;

    if (changed) {
      updateControls();
    }

    if (announce && !certificateWasUnlocked && certificateIsUnlocked) {
      const certDot = document.querySelectorAll(".page-dot")[11];
      if (certDot) {
        certDot.classList.add("is-new");
        window.setTimeout(() => certDot.classList.remove("is-new"), 2600);
      }
    }
  }

  function navigateTo(nextPage) {
    if (animating) {
      if (nextPage !== currentPage && pageCanOpen(nextPage)) {
        pendingPage = nextPage;
      }
      return;
    }

    if (nextPage === currentPage || !pageCanOpen(nextPage)) {
      if (!pageCanOpen(nextPage) && nextPage > currentPage) {
        const lastAvailable = getLastAvailablePage();
        if (currentPage === lastAvailable) {
          const remainingTasks = totalTasks - checkedTasks.size;
          if (remainingTasks > 0) {
            showToast(`還差 ${remainingTasks} 項任務，完成後即可解鎖下一階段`);
          }
        }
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
    pageAnnouncement.textContent = `第 ${currentPage + 1} 頁，共 14 頁`;

    window.setTimeout(() => {
      outgoing.classList.remove("exit-left", "exit-right");
      outgoing.setAttribute("aria-hidden", "true");
      // Hide previous page if it's not a persistent page
      if (previousPage !== 0 && previousPage !== 1 && previousPage !== 2) {
        outgoing.hidden = true;
      }
      animating = false;

      const rewardPages = [3, 5, 7, 9, 11];
      if (rewardPages.includes(currentPage)) {
        playChampion();
        burstFromPageCenter();
        pages[currentPage].classList.add("is-champion");
        window.setTimeout(() => pages[currentPage].classList.remove("is-champion"), 2600);
      }

      if (currentPage === CERTIFICATE_PAGE) {
        championCelebrate();
      }

      const queuedPage = pendingPage;
      pendingPage = null;
      if (queuedPage !== null && queuedPage !== currentPage && pageCanOpen(queuedPage)) {
        navigateTo(queuedPage);
      }
    }, 440);
  }

  function getPreviousPageFrom(current) {
    for (let previousPage = current - 1; previousPage >= 0; previousPage -= 1) {
      if (pageCanOpen(previousPage)) return previousPage;
    }
    return current;
  }

  function goPrevious() {
    const previousPage = getPreviousPageFrom(currentPage);
    if (previousPage !== currentPage) {
      navigateTo(previousPage);
    }
  }

  function getNextPageFrom(current) {
    const taskPages = [2, 4, 6, 8, 10]; // p3, p5, p7, p9, p11
    const rewardPages = [3, 5, 7, 9, 11]; // p4, p6, p8, p10, p12
    
    // From task page
    if (taskPages.includes(current)) {
      const idx = taskPages.indexOf(current);
      const group = checkpointPages[idx];
      if (completedCheckpoints.has(group)) {
        return rewardPages[idx]; // go to reward page
      } else {
        // Skip to next task page, unless it's p11 (last task)
        if (idx < taskPages.length - 1) {
          return taskPages[idx + 1];
        }
        // At p11 and not complete - can't advance
        return current;
      }
    }
    
    // From reward page - always go to next task page
    if (rewardPages.includes(current)) {
      const idx = rewardPages.indexOf(current);
      if (idx < taskPages.length - 1) {
        return taskPages[idx + 1];
      }
      // After p12 (last reward), go to certificate
      return CERTIFICATE_PAGE;
    }
    
    // From certificate page
    if (current === CERTIFICATE_PAGE) {
      return DOWNLOAD_PAGE;
    }
    
    // From other pages (p1, p2), just go next
    return current + 1;
  }

  function goNext() {
    const nextPage = getNextPageFrom(currentPage);
    if (nextPage === currentPage) {
      // At p11 not complete - show message
      if (currentPage === 10 && !completedCheckpoints.has("p11")) {
        showToast("請完成基礎學習技能所有任務才能繼續");
      }
      return;
    }
    if (!pageCanOpen(nextPage)) {
      if (nextPage === CERTIFICATE_PAGE) {
        showToast("請完成所有五個階段任務才能解鎖結業證書");
      }
      return;
    }
    navigateTo(nextPage);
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
    updateProgress();
    checkAndUnlockPages({ announce: true });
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

  downloadButton2.addEventListener("click", () => {
    burstFromElement(downloadButton2, 80, 13);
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
  checkAndUnlockPages({ announce: false });
  updateControls();

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  new ResizeObserver(resizeCanvas).observe(pageStage);

  window.setInterval(updateCountdown, 60 * 60 * 1000);
})();
