(() => {
  "use strict";

  const STORAGE_KEY = "school-ready-checklist-v1";
  const SCHOOL_MONTH_INDEX = 7;
  const SCHOOL_DAY = 31;

  const taskGroups = {
    p3: [
      "早睡早起，恢復規律作息",
      "縮短使用3C產品的時間",
      "每天安排一段安靜閱讀的時間",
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
      "提早上床睡覺",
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

  let currentPage = 0;
  let checkedTasks = loadCheckedTasks();
  let unlocked = checkedTasks.size === totalTasks;
  let animating = false;
  let hintTimer = 0;
  let toastTimer = 0;
  let pointerStart = null;
  let wheelLocked = false;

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
    pageAnnouncement.textContent = `第 ${currentPage + 1} 頁，共 6 頁`;

    window.setTimeout(() => {
      outgoing.classList.remove("exit-left", "exit-right");
      outgoing.setAttribute("aria-hidden", "true");
      if (previousPage !== 5 || !unlocked) {
        outgoing.hidden = previousPage === 5;
      }
      animating = false;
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

    saveCheckedTasks();
    updateProgress({ announceUnlock: true });
  }

  startButton.addEventListener("click", () => {
    navigateTo(1);
    window.setTimeout(showSwipeHint, 520);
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

  window.setInterval(updateCountdown, 60 * 60 * 1000);
})();
