window.FHV_REASON_TEMPLATES = [
  {
    id: "reduce-load",
    label: "Mẫu 1: Tối ưu thời khóa biểu & giảm tải các kỳ sau",
    build: (subj, cls) =>
      `Em xin đăng ký học vượt${subj ? ` môn ${subj}` : ""}${
        cls ? ` (${cls})` : ""
      } để giảm tải các kỳ sau và phù hợp thời khóa biểu hiện tại.`,
  },
  {
    id: "schedule-fit",
    label: "Mẫu 2: Kỳ này còn trống lịch & tận dụng thời gian",
    build: (subj, cls) =>
      `Kỳ này em còn trống lịch, không trùng TKB nên xin đăng ký học vượt${subj ? ` môn ${subj}` : ""}${
        cls ? ` (${cls})` : ""
      } để tận dụng thời gian.`,
  },
  {
    id: "ojt-capstone",
    label: "Mẫu 3: Chuẩn bị thời gian cho kỳ OJT / Đồ án",
    build: (subj, cls) =>
      `Em xin đăng ký học vượt${subj ? ` môn ${subj}` : ""}${
        cls ? ` (${cls})` : ""
      } để giảm số môn các kỳ tới, tập trung cho kỳ OJT và đồ án tốt nghiệp.`,
  },
  {
    id: "early-progress",
    label: "Mẫu 4: Đẩy nhanh tiến độ học tập đúng hạn",
    build: (subj, cls) =>
      `Em xin đăng ký học vượt${subj ? ` môn ${subj}` : ""}${
        cls ? ` (${cls})` : ""
      } nhằm chủ động đẩy nhanh tiến độ và hoàn thành chương trình đúng hạn.`,
  },
  {
    id: "foundation-prep",
    label: "Mẫu 5: Học sớm kiến thức nền tảng cho kỳ sau",
    build: (subj, cls) =>
      `Em xin đăng ký học vượt${subj ? ` môn ${subj}` : ""}${
        cls ? ` (${cls})` : ""
      } để sớm nắm kiến thức nền tảng phục vụ các môn chuyên ngành kỳ sau.`,
  },
];
