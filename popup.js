(() => {
  const templates = window.FHV_REASON_TEMPLATES || [];
  const selectEl = document.getElementById("reason-select");
  const textareaEl = document.getElementById("reason-preview");
  const resetBtn = document.getElementById("reset-btn");
  const saveIndicator = document.getElementById("save-indicator");

  if (!selectEl || !textareaEl || templates.length === 0) return;

  const STORAGE_TPL_KEY = "fhv_default_template_id";
  const STORAGE_CUSTOM_KEY = "fhv_custom_reasons";

  let selectedId = templates[0].id;
  let customReasons = {};
  let saveTimer = null;

  function showSaved() {
    if (!saveIndicator) return;
    saveIndicator.textContent = "Đã lưu";
    saveIndicator.classList.add("visible");
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveIndicator.classList.remove("visible");
    }, 1500);
  }

  function getTemplateById(id) {
    return templates.find((t) => t.id === id) || templates[0];
  }

  function getDefaultText(id) {
    const tpl = getTemplateById(id);
    return tpl ? tpl.build("", "") : "";
  }

  function renderSelect() {
    selectEl.innerHTML = templates
      .map((t) => `<option value="${t.id}">${t.label}</option>`)
      .join("");
    selectEl.value = selectedId;
  }

  function renderTextarea() {
    const defaultText = getDefaultText(selectedId);
    const customText = customReasons[selectedId];
    const hasCustom = typeof customText === "string" && customText.trim().length > 0 && customText !== defaultText;

    textareaEl.value = hasCustom ? customText : defaultText;
    if (resetBtn) {
      resetBtn.hidden = !hasCustom;
    }
  }

  function persist() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set(
        {
          [STORAGE_TPL_KEY]: selectedId,
          [STORAGE_CUSTOM_KEY]: customReasons,
        },
        () => showSaved()
      );
    }
  }

  selectEl.addEventListener("change", () => {
    selectedId = selectEl.value;
    renderTextarea();
    persist();
  });

  textareaEl.addEventListener("input", () => {
    const val = textareaEl.value;
    const defaultText = getDefaultText(selectedId);
    if (!val.trim() || val === defaultText) {
      delete customReasons[selectedId];
      if (resetBtn) resetBtn.hidden = true;
    } else {
      customReasons[selectedId] = val;
      if (resetBtn) resetBtn.hidden = false;
    }
    persist();
  });

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      delete customReasons[selectedId];
      renderTextarea();
      persist();
    });
  }

  function init() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([STORAGE_TPL_KEY, STORAGE_CUSTOM_KEY], (res) => {
        if (res && typeof res[STORAGE_TPL_KEY] === "string" && templates.some((t) => t.id === res[STORAGE_TPL_KEY])) {
          selectedId = res[STORAGE_TPL_KEY];
        }
        if (res && res[STORAGE_CUSTOM_KEY] && typeof res[STORAGE_CUSTOM_KEY] === "object") {
          customReasons = { ...res[STORAGE_CUSTOM_KEY] };
        }
        renderSelect();
        renderTextarea();
      });
    } else {
      renderSelect();
      renderTextarea();
    }
  }

  init();
})();
