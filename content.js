(() => {
  if (window.__fhvContentLoaded) return;
  window.__fhvContentLoaded = true;

  const DAYS = [
    { key: "Mon", label: "Mon (T2)" },
    { key: "Tue", label: "Tue (T3)" },
    { key: "Wed", label: "Wed (T4)" },
    { key: "Thu", label: "Thu (T5)" },
    { key: "Fri", label: "Fri (T6)" },
    { key: "Sat", label: "Sat (T7)" },
    { key: "Sun", label: "Sun (CN)" },
  ];

  const DEFAULT_SLOT_TIMES = {
    1: "7:00-9:15",
    2: "9:30-11:45",
    3: "12:30-14:45",
    4: "15:00-17:15",
    5: "17:30-19:45",
    6: "20:00-22:15",
    7: "17:45-19:15",
    8: "19:30-21:00",
  };

  // Pastel palette matching FUFLEX style
  const PALETTE = [
    { bg: "#c7d2fe", border: "#818cf8" }, // Indigo
    { bg: "#bbf7d0", border: "#4ade80" }, // Green
    { bg: "#a5f3fc", border: "#22d3ee" }, // Cyan
    { bg: "#fbcfe8", border: "#f472b6" }, // Pink
    { bg: "#e9d5ff", border: "#c084fc" }, // Purple
    { bg: "#fed7aa", border: "#fb923c" }, // Orange
    { bg: "#fecaca", border: "#f87171" }, // Coral
    { bg: "#fde68a", border: "#fbbf24" }, // Amber
    { bg: "#bfdbfe", border: "#60a5fa" }, // Sky
    { bg: "#99f6e4", border: "#2dd4bf" }, // Teal
  ];

  const STORAGE_COLLAPSED_KEY = "fhv_timetable_collapsed";
  const STORAGE_TPL_KEY = "fhv_default_template_id";
  const STORAGE_CUSTOM_KEY = "fhv_custom_reasons";

  const REASON_TEMPLATES = window.FHV_REASON_TEMPLATES || [];

  const state = {
    subjects: [], // [{ id, name }]
    courses: [], // [{ id, name, subjectId, subjectName, description, sessions: [{ day, slot, time, room, lecturer }] }]
    selectedSubjectFilter: "ALL",
    searchQuery: "",
    enabledDays: new Set(DAYS.map((d) => d.key)),
    enabledSlots: new Set([1, 2, 3, 4, 5, 6, 7, 8]),
    maxSlot: 6,
    loading: false,
    loadedOnce: false,
    collapsed: localStorage.getItem(STORAGE_COLLAPSED_KEY) === "1",
    selectedCourseId: "",
    activeReasonTemplateId: REASON_TEMPLATES[0] ? REASON_TEMPLATES[0].id : "",
    customReasons: {},
    lastAutoFilledReason: "",
    statusText: "",
    statusType: "info", // info | success | warn
  };

  let rootEl = null;
  let statusTimer = null;

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function getCourseColor(courseKey) {
    return PALETTE[hashString(courseKey) % PALETTE.length];
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Parse FAP 2.0 course description into session objects.
   * Handles:
   * - Single slot per day:
   *   "Mon: Slot: 4 - Time: (15:00-17:15) - RoomNo: NVH 405 - Lecture: phuongnt316 "
   * - Multiple slots per day (comma-separated, subsequent slots omit "Slot:"):
   *   "Wed: Slot: 1 - Time: (7:00-9:15) - RoomNo: NVH 414 - Lecture: TrinhVLB ,2 - Time: (9:30-11:45) - RoomNo: NVH 414 - Lecture: TrinhVLB "
   * - Evening slots (Slot 7, Slot 8)
   */
  function parseScheduleDescription(description) {
    if (!description || typeof description !== "string") return [];
    const sessions = [];
    const lines = description
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    for (const line of lines) {
      const dayMatch = line.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s*:\s*(.+)$/i);
      if (!dayMatch) continue;

      const rawDay = dayMatch[1];
      const day = rawDay.charAt(0).toUpperCase() + rawDay.slice(1, 3).toLowerCase();
      const rest = dayMatch[2];

      const slotRegex =
        /(?:Slot\s*:\s*|,\s*)(\d+)\s*-\s*Time\s*:\s*\(([^)]*)\)\s*-\s*RoomNo\s*:\s*(.*?)\s*-\s*Lecture\s*:\s*([^,\n]+)/gi;

      let matchedAny = false;
      let m;
      while ((m = slotRegex.exec(rest)) !== null) {
        matchedAny = true;
        const slotNum = parseInt(m[1], 10);
        if (!Number.isNaN(slotNum)) {
          sessions.push({
            day,
            slot: slotNum,
            time: (m[2] || "").trim(),
            room: (m[3] || "").trim(),
            lecturer: (m[4] || "").trim(),
          });
        }
      }

      // Fallback parser if room or lecturer is missing
      if (!matchedAny) {
        const fallbackSlot = rest.match(/Slot\s*:\s*(\d+)/i);
        if (fallbackSlot) {
          const slotNum = parseInt(fallbackSlot[1], 10);
          const timeM = rest.match(/Time\s*:\s*\(([^)]*)\)/i);
          const roomM = rest.match(/RoomNo\s*:\s*([^-,\n]+)/i);
          const lectM = rest.match(/Lecture\s*:\s*([^,\n]+)/i);
          sessions.push({
            day,
            slot: slotNum,
            time: timeM ? timeM[1].trim() : "",
            room: roomM ? roomM[1].trim() : "",
            lecturer: lectM ? lectM[1].trim() : "",
          });
        }
      }
    }

    return sessions;
  }

  function getForm() {
    return document.getElementById("test-create-app-form");
  }

  function getSubjectSelect() {
    const form = getForm();
    return form ? form.querySelector('select[name="subjectId"]') : null;
  }

  function getCourseSelect() {
    const form = getForm();
    return form ? form.querySelector('select[name="courseId"]') : null;
  }

  function getOpenCoursesEndpoint() {
    const form = getForm();
    return (
      (form && form.dataset && form.dataset.formSchemaOpenCoursesUrl) ||
      "/Application/GetFormSchemaOpenCoursesBySubject"
    );
  }

  function readSubjectsFromDom() {
    const select = getSubjectSelect();
    if (!select) return [];
    const list = [];
    for (const opt of select.options) {
      const id = (opt.value || "").trim();
      const name = (opt.textContent || "").trim();
      if (!id) continue;
      list.push({ id, name });
    }
    return list;
  }

  async function fetchCoursesForSubject(subject) {
    const baseUrl = getOpenCoursesEndpoint();
    const sep = baseUrl.includes("?") ? "&" : "?";
    const url = `${baseUrl}${sep}subjectId=${encodeURIComponent(subject.id)}`;

    const res = await fetch(url, {
      method: "GET",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return data.map((item) => {
      const description = item.description || "";
      const sessions = parseScheduleDescription(description);
      return {
        id: String(item.value || ""),
        name: String(item.label || "").trim(),
        subjectId: subject.id,
        subjectName: subject.name,
        description,
        sessions,
      };
    });
  }

  async function fetchAllCourses() {
    const subjects = readSubjectsFromDom();
    state.subjects = subjects;

    if (subjects.length === 0) {
      state.courses = [];
      render();
      return;
    }

    state.loading = true;
    setStatus(`Đang tải lịch học vượt cho ${subjects.length} môn...`, "info", false);
    render();

    const allCourses = [];
    const concurrency = 4;
    let index = 0;
    let failedCount = 0;

    async function worker() {
      while (index < subjects.length) {
        const current = subjects[index++];
        try {
          const items = await fetchCoursesForSubject(current);
          allCourses.push(...items);
        } catch (err) {
          failedCount++;
          console.warn("[FAP Học Vượt] Lỗi tải môn", current.name, err);
        }
      }
    }

    const workers = Array.from({ length: Math.min(concurrency, subjects.length) }, () => worker());
    await Promise.all(workers);

    let maxSlot = 6;
    for (const c of allCourses) {
      for (const s of c.sessions) {
        if (s.slot > maxSlot) maxSlot = s.slot;
      }
    }

    state.courses = allCourses;
    state.maxSlot = maxSlot;
    for (let sl = 1; sl <= maxSlot; sl++) {
      if (!state.loadedOnce) {
        state.enabledSlots.add(sl);
      }
    }
    state.loading = false;
    state.loadedOnce = true;

    // Sync currently selected course/subject if any
    const subjSelect = getSubjectSelect();
    const courseSelect = getCourseSelect();
    if (courseSelect && courseSelect.value) {
      state.selectedCourseId = courseSelect.value;
    }
    if (
      subjSelect &&
      subjSelect.value &&
      state.selectedSubjectFilter === "ALL" &&
      subjects.some((s) => s.id === subjSelect.value)
    ) {
      state.selectedSubjectFilter = subjSelect.value;
    }

    if (failedCount > 0) {
      setStatus(
        `Đã tải ${allCourses.length} lớp (${failedCount} môn không tải được, bấm Làm mới để thử lại).`,
        "warn",
        true
      );
    } else {
      setStatus("", "info", false);
    }

    render();
  }

  function setStatus(text, type = "info", autoHide = false) {
    state.statusText = text;
    state.statusType = type;
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    if (autoHide && text) {
      statusTimer = setTimeout(() => {
        state.statusText = "";
        updateStatusBar();
      }, 4500);
    }
  }

  function updateStatusBar() {
    if (!rootEl) return;
    const bar = rootEl.querySelector(".fhv-status-bar");
    if (!bar) return;
    if (!state.statusText) {
      bar.className = "fhv-status-bar fhv-hidden";
      bar.textContent = "";
      return;
    }
    const cls =
      state.statusType === "success"
        ? "fhv-status-success"
        : state.statusType === "warn"
        ? "fhv-status-warn"
        : "";
    bar.className = `fhv-status-bar ${cls}`;
    bar.textContent = state.statusText;
  }

  function getFilteredCourses() {
    const q = state.searchQuery.trim().toLowerCase();

    return state.courses.filter((course) => {
      if (state.selectedSubjectFilter !== "ALL" && course.subjectId !== state.selectedSubjectFilter) {
        return false;
      }

      // If any session falls into a disabled day or disabled slot, hide the entire course
      // so students can easily avoid busy days/slots.
      if (course.sessions.length > 0) {
        for (const s of course.sessions) {
          if (!state.enabledDays.has(s.day) || !state.enabledSlots.has(s.slot)) {
            return false;
          }
        }
      }

      if (q) {
        const hay = [
          course.name,
          course.subjectName,
          ...course.sessions.map((s) => `${s.room} ${s.lecturer} ${s.day} slot ${s.slot}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }

  function getPageTitle() {
    const heading = document.querySelector(".page-title, h4.page-title, h3, h4");
    const txt = heading ? heading.textContent.trim() : "";
    return txt || "Đăng ký học vượt kỳ";
  }

  function buildGridHtml(filteredCourses) {
    if (state.loading && !state.loadedOnce) {
      return `<div class="fhv-empty-state">Đang tải dữ liệu lịch học từ FAP...</div>`;
    }

    if (state.courses.length === 0) {
      return `<div class="fhv-empty-state">Hiện không tìm thấy lớp mở nào cho các môn trong danh sách.</div>`;
    }

    // Build cell map: `${day}_${slot}` -> array of { course, session }
    const cellMap = new Map();
    const slotTimeMap = new Map();

    for (const course of filteredCourses) {
      for (const session of course.sessions) {
        const key = `${session.day}_${session.slot}`;
        if (!cellMap.has(key)) cellMap.set(key, []);
        cellMap.get(key).push({ course, session });
        if (session.time && !slotTimeMap.has(session.slot)) {
          slotTimeMap.set(session.slot, session.time);
        }
      }
    }

    const slots = [];
    for (let sl = 1; sl <= state.maxSlot; sl++) slots.push(sl);

    const showSubjectTag = state.selectedSubjectFilter === "ALL";

    let thead = `<thead><tr><th class="fhv-corner-th">Slot / Thứ</th>`;
    for (const d of DAYS) {
      const enabled = state.enabledDays.has(d.key);
      thead += `<th class="fhv-day-th ${enabled ? "" : "fhv-disabled-filter"}" data-day="${d.key}" title="Bấm để ${
        enabled ? "ẩn" : "hiện"
      } các lớp học vào ${d.label}">${enabled ? "✓" : "✕"} ${d.label}</th>`;
    }
    thead += `</tr></thead>`;

    let tbody = `<tbody>`;
    for (const sl of slots) {
      const slotEnabled = state.enabledSlots.has(sl);
      const timeHint = slotTimeMap.get(sl) || DEFAULT_SLOT_TIMES[sl] || "";

      tbody += `<tr>`;
      tbody += `<th class="fhv-slot-th ${slotEnabled ? "" : "fhv-disabled-filter"}" data-slot="${sl}" title="Bấm để ${
        slotEnabled ? "ẩn" : "hiện"
      } các lớp học ở Slot ${sl}">${slotEnabled ? "✓" : "✕"} Slot ${sl}${
        timeHint ? `<span class="fhv-slot-time">${escapeHtml(timeHint)}</span>` : ""
      }</th>`;

      for (const d of DAYS) {
        const dayEnabled = state.enabledDays.has(d.key);
        const muted = !dayEnabled || !slotEnabled;
        const entries = cellMap.get(`${d.key}_${sl}`) || [];

        tbody += `<td class="fhv-cell ${muted ? "fhv-cell-muted" : ""}">`;
        if (entries.length > 0) {
          tbody += `<div class="fhv-cell-stack">`;
          for (const { course, session } of entries) {
            const color = getCourseColor(`${course.subjectName}_${course.name}`);
            const isSelected = state.selectedCourseId && state.selectedCourseId === course.id;
            const tooltip = [
              `Môn: ${course.subjectName}`,
              `Lớp: ${course.name}`,
              `Lịch: ${session.day} - Slot ${session.slot}${session.time ? ` (${session.time})` : ""}`,
              session.room ? `Phòng: ${session.room}` : "",
              session.lecturer ? `GV: ${session.lecturer}` : "",
              "Bấm để chọn nhanh vào đơn đăng ký",
            ]
              .filter(Boolean)
              .join("\n");

            tbody += `
              <div class="fhv-card ${isSelected ? "fhv-selected" : ""}"
                   data-course-id="${escapeHtml(course.id)}"
                   data-subject-id="${escapeHtml(course.subjectId)}"
                   data-course-name="${escapeHtml(course.name)}"
                   data-subject-name="${escapeHtml(course.subjectName)}"
                   title="${escapeHtml(tooltip)}"
                   style="--fhv-bg:${color.bg}; --fhv-border:${color.border};">
                <div class="fhv-card-head">
                  <span class="fhv-card-name">${escapeHtml(course.name)}</span>
                  ${showSubjectTag ? `<span class="fhv-card-subj">${escapeHtml(course.subjectName)}</span>` : ""}
                </div>
                <div class="fhv-card-meta">
                  ${session.room ? `<span class="fhv-card-room">${escapeHtml(session.room)}</span>` : ""}
                  ${session.room && session.lecturer ? `<span>•</span>` : ""}
                  ${session.lecturer ? `<span class="fhv-card-lect">${escapeHtml(session.lecturer)}</span>` : ""}
                </div>
                ${isSelected ? `<div class="fhv-card-selected-tag">✓ Đang chọn</div>` : ""}
              </div>
            `;
          }
          tbody += `</div>`;
        }
        tbody += `</td>`;
      }

      tbody += `</tr>`;
    }
    tbody += `</tbody>`;

    return `<div class="fhv-table-wrap"><table class="fhv-table">${thead}${tbody}</table></div>`;
  }

  function render() {
    if (!rootEl) return;

    const totalCount = state.courses.length;
    const filteredCourses = getFilteredCourses();

    // Count per subject
    const subjectCounts = new Map();
    for (const s of state.subjects) subjectCounts.set(s.id, 0);
    for (const c of state.courses) {
      subjectCounts.set(c.subjectId, (subjectCounts.get(c.subjectId) || 0) + 1);
    }

    const pillsHtml = [
      `<button type="button" class="fhv-subject-pill ${
        state.selectedSubjectFilter === "ALL" ? "fhv-active" : ""
      }" data-subj="ALL">Tất cả (${totalCount})</button>`,
      ...state.subjects.map((s) => {
        const cnt = subjectCounts.get(s.id) || 0;
        const active = state.selectedSubjectFilter === s.id ? "fhv-active" : "";
        const emptyCls = cnt === 0 ? "fhv-empty-subject" : "";
        return `<button type="button" class="fhv-subject-pill ${active} ${emptyCls}" data-subj="${escapeHtml(
          s.id
        )}">${escapeHtml(s.name)} (${cnt})</button>`;
      }),
    ].join("");

    const hasDisabledFilters =
      state.enabledDays.size < DAYS.length ||
      Array.from({ length: state.maxSlot }, (_, i) => i + 1).some((sl) => !state.enabledSlots.has(sl)) ||
      state.searchQuery.trim().length > 0;

    const statusCls =
      state.statusType === "success"
        ? "fhv-status-success"
        : state.statusType === "warn"
        ? "fhv-status-warn"
        : "";

    rootEl.innerHTML = `
      <div class="fhv-shell">
        <div class="fhv-header">
          <div class="fhv-header-left">
            <span class="fhv-brand-badge">FAP HỌC VƯỢT</span>
            <span class="fhv-title">${escapeHtml(getPageTitle())}</span>
          </div>
          <div class="fhv-header-right">
            <button type="button" class="fhv-btn" data-action="toggle-collapse">
              ${state.collapsed ? "Hiện lịch TKB theo môn" : "Ẩn lịch TKB theo môn"}
            </button>
          </div>
        </div>

        <div class="fhv-body ${state.collapsed ? "fhv-collapsed" : ""}">
          <div class="fhv-toolbar">
            <div class="fhv-toolbar-left">
              <span class="fhv-section-label">Lịch các lớp có thể đăng ký</span>
              <span class="fhv-count-pill">${filteredCourses.length}/${totalCount} lớp</span>
            </div>
            <div class="fhv-toolbar-right">
              <input type="text"
                     class="fhv-search-input"
                     placeholder="Tìm lớp / GV / phòng..."
                     value="${escapeHtml(state.searchQuery)}" />
              <button type="button" class="fhv-btn" data-action="refresh" ${state.loading ? "disabled" : ""}>
                ${state.loading ? "Đang tải..." : "Làm mới"}
              </button>
            </div>
          </div>

          <div class="fhv-subjects-bar">
            <span class="fhv-filter-label">Lọc theo môn:</span>
            ${pillsHtml}
          </div>

          <div class="fhv-status-bar ${state.statusText ? statusCls : "fhv-hidden"}">
            ${escapeHtml(state.statusText)}
          </div>

          ${buildGridHtml(filteredCourses)}

          <div class="fhv-hint-row">
            <span>Mẹo: Bấm vào <b>Thứ</b> hoặc <b>Slot</b> để ẩn các lớp trùng lịch bận • Bấm vào <b>thẻ lớp</b> để chọn nhanh vào đơn bên dưới.</span>
            ${
              hasDisabledFilters
                ? `<button type="button" class="fhv-reset-link" data-action="reset-filters">Đặt lại bộ lọc</button>`
                : ""
            }
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    if (!rootEl) return;

    const toggleBtn = rootEl.querySelector('[data-action="toggle-collapse"]');
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        state.collapsed = !state.collapsed;
        localStorage.setItem(STORAGE_COLLAPSED_KEY, state.collapsed ? "1" : "0");
        render();
      });
    }

    const refreshBtn = rootEl.querySelector('[data-action="refresh"]');
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        fetchAllCourses();
      });
    }

    const resetBtn = rootEl.querySelector('[data-action="reset-filters"]');
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.searchQuery = "";
        state.enabledDays = new Set(DAYS.map((d) => d.key));
        state.enabledSlots = new Set(Array.from({ length: state.maxSlot }, (_, i) => i + 1));
        render();
      });
    }

    const searchInput = rootEl.querySelector(".fhv-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        const val = e.target.value;
        const pos = e.target.selectionStart;
        state.searchQuery = val;
        render();
        const newInput = rootEl.querySelector(".fhv-search-input");
        if (newInput) {
          newInput.focus();
          if (typeof pos === "number") {
            newInput.setSelectionRange(pos, pos);
          }
        }
      });
    }

    rootEl.querySelectorAll(".fhv-subject-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedSubjectFilter = btn.dataset.subj || "ALL";
        render();
      });
    });

    rootEl.querySelectorAll(".fhv-day-th").forEach((th) => {
      th.addEventListener("click", () => {
        const day = th.dataset.day;
        if (!day) return;
        if (state.enabledDays.has(day)) {
          state.enabledDays.delete(day);
        } else {
          state.enabledDays.add(day);
        }
        render();
      });
    });

    rootEl.querySelectorAll(".fhv-slot-th").forEach((th) => {
      th.addEventListener("click", () => {
        const sl = parseInt(th.dataset.slot, 10);
        if (Number.isNaN(sl)) return;
        if (state.enabledSlots.has(sl)) {
          state.enabledSlots.delete(sl);
        } else {
          state.enabledSlots.add(sl);
        }
        render();
      });
    });

    const table = rootEl.querySelector(".fhv-table");
    const cards = rootEl.querySelectorAll(".fhv-card");

    cards.forEach((card) => {
      const courseId = card.dataset.courseId;

      card.addEventListener("mouseenter", () => {
        if (!table || !courseId) return;
        table.classList.add("fhv-has-hover");
        table.querySelectorAll(`.fhv-card[data-course-id="${CSS.escape(courseId)}"]`).forEach((el) => {
          el.classList.add("fhv-hovered");
        });
      });

      card.addEventListener("mouseleave", () => {
        if (!table) return;
        table.classList.remove("fhv-has-hover");
        table.querySelectorAll(".fhv-card.fhv-hovered").forEach((el) => {
          el.classList.remove("fhv-hovered");
        });
      });

      card.addEventListener("click", () => {
        const subjectId = card.dataset.subjectId;
        const courseName = card.dataset.courseName;
        const subjectName = card.dataset.subjectName;
        if (!subjectId || !courseId) return;

        state.selectedCourseId = courseId;
        setStatus(`Đang chọn lớp ${courseName} (${subjectName}) vào form...`, "info", false);
        render();

        window.dispatchEvent(
          new CustomEvent("fhv-select-class", {
            detail: { subjectId, courseId },
          })
        );
      });
    });
  }

  function getSelectedSubjectAndCourseNames() {
    let subjectName = "";
    let courseName = "";

    const course = state.courses.find((c) => c.id && c.id === state.selectedCourseId);
    if (course) {
      subjectName = course.subjectName || "";
      courseName = course.name || "";
    }

    if (!subjectName) {
      const subjSelect = getSubjectSelect();
      if (subjSelect && subjSelect.value) {
        const opt = subjSelect.options[subjSelect.selectedIndex];
        if (opt) subjectName = opt.textContent.trim();
      }
    }

    if (!courseName) {
      const courseSelect = getCourseSelect();
      if (courseSelect && courseSelect.value) {
        const opt = courseSelect.options[courseSelect.selectedIndex];
        if (opt) courseName = opt.textContent.trim();
      }
    }

    return { subjectName, courseName };
  }

  function findReasonTextarea(form) {
    const root = form || document;
    const direct = root.querySelector(
      'textarea#Reason, textarea#reason, textarea[name="Reason" i], textarea[name="purpose" i], textarea[name="note" i], textarea[placeholder*="lý do" i]'
    );
    if (direct) return direct;

    const labels = root.querySelectorAll("label, .form-label");
    for (const lbl of labels) {
      if (/lý\s*do/i.test(lbl.textContent || "")) {
        const forId = lbl.getAttribute("for");
        if (forId) {
          const el = document.getElementById(forId);
          if (el && el.tagName === "TEXTAREA") return el;
        }
        const container = lbl.closest(".form-group, .mb-3, .col, div");
        const ta = container && container.querySelector("textarea");
        if (ta) return ta;
      }
    }

    return root.querySelector("textarea");
  }

  function applyReasonTemplate(tplId, { focusInput = false } = {}) {
    const form = getForm();
    const reasonInput = findReasonTextarea(form);
    const tpl = REASON_TEMPLATES.find((t) => t.id === tplId);
    if (!reasonInput || !tpl) return;

    const { subjectName, courseName } = getSelectedSubjectAndCourseNames();
    const customText = state.customReasons && state.customReasons[tpl.id];
    const text =
      typeof customText === "string" && customText.trim().length > 0
        ? customText
        : tpl.build(subjectName, courseName);

    state.activeReasonTemplateId = tpl.id;
    state.lastAutoFilledReason = text;

    reasonInput.value = text;
    reasonInput.dispatchEvent(new Event("input", { bubbles: true }));
    reasonInput.dispatchEvent(new Event("change", { bubbles: true }));
    if (focusInput) {
      reasonInput.focus();
    }
  }

  function refreshAutoFilledReasonIfUntouched() {
    if (!state.lastAutoFilledReason) return;
    const reasonInput = findReasonTextarea(getForm());
    if (!reasonInput) return;
    if (reasonInput.value === state.lastAutoFilledReason) {
      applyReasonTemplate(state.activeReasonTemplateId, { focusInput: false });
    }
  }

  function mountReasonTemplates() {
    if (document.getElementById("fhv-reason-box")) return;
    const form = getForm();
    if (!form) return;

    const reasonInput = findReasonTextarea(form);
    if (!reasonInput || !reasonInput.parentElement) return;

    const box = document.createElement("div");
    box.id = "fhv-reason-box";
    box.className = "fhv-reason-box";
    box.innerHTML = `
      <div class="fhv-reason-row">
        <label class="fhv-reason-label" for="fhv-reason-select">Mẫu lý do học vượt:</label>
        <select id="fhv-reason-select" class="fhv-reason-select">
          ${REASON_TEMPLATES.map(
            (tpl) =>
              `<option value="${escapeHtml(tpl.id)}" ${
                tpl.id === state.activeReasonTemplateId ? "selected" : ""
              }>${escapeHtml(tpl.label)}</option>`
          ).join("")}
        </select>
        <button type="button" class="fhv-btn fhv-reason-fill-btn" data-action="fill-reason">Điền lý do</button>
      </div>
    `;

    reasonInput.insertAdjacentElement("afterend", box);

    const selectEl = box.querySelector("#fhv-reason-select");
    const fillBtn = box.querySelector('[data-action="fill-reason"]');

    if (selectEl) {
      selectEl.addEventListener("change", () => {
        applyReasonTemplate(selectEl.value, { focusInput: false });
      });
    }

    if (fillBtn) {
      fillBtn.addEventListener("click", () => {
        const selectedId = selectEl ? selectEl.value : state.activeReasonTemplateId;
        applyReasonTemplate(selectedId, { focusInput: true });
      });
    }
  }

  function mountUi() {
    mountReasonTemplates();
    if (document.getElementById("fhv-root")) return;
    const form = getForm();
    if (!form) return;

    const formCard = form.closest(".card");
    rootEl = document.createElement("div");
    rootEl.id = "fhv-root";

    if (formCard && formCard.parentElement) {
      formCard.parentElement.insertBefore(rootEl, formCard);
    } else {
      form.parentElement.insertBefore(rootEl, form);
    }

    render();
  }

  function bindFormSync() {
    window.addEventListener("fhv-select-class-done", (e) => {
      const detail = e.detail || {};
      const course = state.courses.find((c) => c.id === detail.courseId);
      if (detail.ok && course) {
        state.selectedCourseId = course.id;
        refreshAutoFilledReasonIfUntouched();
        setStatus(
          `Đã chọn sẵn môn ${course.subjectName} — lớp ${course.name} vào form đăng ký bên dưới!`,
          "success",
          true
        );
      } else {
        setStatus("Không thể tự chọn lớp trên form (lớp có thể đã đầy hoặc hết hạn). Hãy kiểm tra lại.", "warn", true);
      }
      render();
    });

    // Listen to manual changes on FAP form dropdowns
    document.addEventListener("change", (e) => {
      const target = e.target;
      if (!target || target.tagName !== "SELECT") return;
      if (target.name === "subjectId") {
        refreshAutoFilledReasonIfUntouched();
      }
      if (target.name === "courseId") {
        if (state.selectedCourseId !== target.value) {
          state.selectedCourseId = target.value || "";
          render();
        }
        refreshAutoFilledReasonIfUntouched();
      }
    });
  }

  function waitForSubjectsReady() {
    const checkAndStart = () => {
      const subjectSelect = getSubjectSelect();
      if (!subjectSelect) return false;
      mountReasonTemplates();
      const subjects = readSubjectsFromDom();
      if (subjects.length > 0) {
        mountUi();
        fetchAllCourses();
        return true;
      }
      return false;
    };

    if (checkAndStart()) return;

    const observer = new MutationObserver(() => {
      if (checkAndStart()) {
        observer.disconnect();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    // Safety stop after 25s
    setTimeout(() => observer.disconnect(), 25000);
  }

  function syncReasonPrefsFromStorage() {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;

    const applyLoaded = (tplId, customMap) => {
      if (typeof tplId === "string" && REASON_TEMPLATES.some((t) => t.id === tplId)) {
        state.activeReasonTemplateId = tplId;
        const selectEl = document.getElementById("fhv-reason-select");
        if (selectEl) selectEl.value = tplId;
      }
      if (customMap && typeof customMap === "object") {
        state.customReasons = { ...customMap };
      }
    };

    chrome.storage.local.get([STORAGE_TPL_KEY, STORAGE_CUSTOM_KEY], (res) => {
      if (!res) return;
      applyLoaded(res[STORAGE_TPL_KEY], res[STORAGE_CUSTOM_KEY]);
    });

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local") return;
        const nextTpl = changes[STORAGE_TPL_KEY] ? changes[STORAGE_TPL_KEY].newValue : undefined;
        const nextCustom = changes[STORAGE_CUSTOM_KEY] ? changes[STORAGE_CUSTOM_KEY].newValue : undefined;
        applyLoaded(nextTpl, nextCustom);
        refreshAutoFilledReasonIfUntouched();
      });
    }
  }

  syncReasonPrefsFromStorage();
  bindFormSync();
  waitForSubjectsReady();
})();
