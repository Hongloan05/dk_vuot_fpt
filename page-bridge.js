(() => {
  if (window.__fhvPageBridgeLoaded) return;
  window.__fhvPageBridgeLoaded = true;

  function setSelectValue(selectEl, value) {
    if (!selectEl) return false;
    const $ = window.jQuery || window.$;
    if ($) {
      const $el = $(selectEl);
      if ($el.val() !== value) {
        $el.val(value).trigger("change");
      } else {
        $el.trigger("change.select2");
      }
      return true;
    }
    selectEl.value = value;
    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function waitForCourseOption(courseValue, timeoutMs = 8000) {
    return new Promise((resolve) => {
      const start = Date.now();
      const check = () => {
        const courseSelect = document.querySelector('#test-create-app-form select[name="courseId"]');
        if (courseSelect) {
          const found = Array.from(courseSelect.options).some((opt) => opt.value === courseValue);
          if (found) {
            resolve(courseSelect);
            return;
          }
        }
        if (Date.now() - start >= timeoutMs) {
          resolve(null);
          return;
        }
        setTimeout(check, 120);
      };
      check();
    });
  }

  window.addEventListener("fhv-select-class", async (event) => {
    const detail = event.detail || {};
    const { subjectId, courseId } = detail;
    const form = document.getElementById("test-create-app-form");
    if (!form) return;

    const subjectSelect = form.querySelector('select[name="subjectId"]');
    const currentCourseSelect = form.querySelector('select[name="courseId"]');

    if (subjectSelect && subjectId && subjectSelect.value !== subjectId) {
      setSelectValue(subjectSelect, subjectId);
      const readyCourseSelect = await waitForCourseOption(courseId);
      if (readyCourseSelect && courseId) {
        setSelectValue(readyCourseSelect, courseId);
        window.dispatchEvent(
          new CustomEvent("fhv-select-class-done", {
            detail: { ok: true, subjectId, courseId },
          })
        );
      } else {
        window.dispatchEvent(
          new CustomEvent("fhv-select-class-done", {
            detail: { ok: false, subjectId, courseId },
          })
        );
      }
      return;
    }

    if (currentCourseSelect && courseId) {
      const hasOption = Array.from(currentCourseSelect.options).some((o) => o.value === courseId);
      if (hasOption) {
        setSelectValue(currentCourseSelect, courseId);
        window.dispatchEvent(
          new CustomEvent("fhv-select-class-done", {
            detail: { ok: true, subjectId, courseId },
          })
        );
      } else {
        const readyCourseSelect = await waitForCourseOption(courseId);
        if (readyCourseSelect) {
          setSelectValue(readyCourseSelect, courseId);
          window.dispatchEvent(
            new CustomEvent("fhv-select-class-done", {
              detail: { ok: true, subjectId, courseId },
            })
          );
        }
      }
    }
  });
})();
