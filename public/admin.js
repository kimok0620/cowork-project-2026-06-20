const loginScreen = document.querySelector("[data-login-screen]");
const adminShell = document.querySelector("[data-admin-shell]");
const loginForm = document.querySelector("[data-admin-login-form]");
const loginMessage = document.querySelector("[data-login-message]");
const navHost = document.querySelector("[data-admin-nav]");
const viewHost = document.querySelector("[data-view-host]");
const viewTitle = document.querySelector("[data-view-title]");
const currentUserLabel = document.querySelector("[data-current-user]");
const currentRoleLabel = document.querySelector("[data-current-role]");
const currentScopeLabel = document.querySelector("[data-current-scope]");
const logoutButton = document.querySelector("[data-logout]");
const menuToggle = document.querySelector("[data-menu-toggle]");
const sidebar = document.querySelector(".sidebar");
const modal = document.querySelector("[data-modal]");
const modalBody = document.querySelector("[data-modal-body]");
const modalClose = document.querySelector("[data-modal-close]");

const TOKEN_KEY = "yeojeong-admin-token";

const state = {
  token: localStorage.getItem(TOKEN_KEY) || "",
  user: null,
  branches: [],
  currentView: "dashboard",
  cache: {},
};

const menus = [
  { id: "dashboard", label: "대시보드", icon: "layout-dashboard", group: "사이트 관리" },
  { id: "packages", label: "여행 상품 관리", icon: "map", resource: "travel.package", action: "read", group: "사이트 관리" },
  { id: "pages", label: "여행지/콘텐츠", icon: "file-pen-line", resource: "cms.page", action: "read", group: "콘텐츠 관리" },
  { id: "banners", label: "배너 관리", icon: "image", resource: "cms.banner", action: "read", group: "콘텐츠 관리" },
  { id: "media", label: "미디어 관리", icon: "images", resource: "media", action: "read", group: "콘텐츠 관리" },
  { id: "bookings", label: "예약 관리", icon: "calendar-check", resource: "booking", action: "read", group: "운영 관리" },
  { id: "customers", label: "고객 관리", icon: "users", resource: "customer", action: "read", group: "운영 관리" },
  { id: "payments", label: "결제/정산", icon: "credit-card", resource: "payment", action: "read", group: "운영 관리" },
  { id: "users", label: "관리자 관리", icon: "shield", resource: "admin.user", action: "read", group: "환경 설정" },
  { id: "roles", label: "역할/권한 관리", icon: "key-round", resource: "rbac.role", action: "read", group: "환경 설정" },
  { id: "audit", label: "감사 로그", icon: "file-search", resource: "audit_log", action: "read", group: "환경 설정" },
  { id: "security", label: "보안관리", icon: "shield-check", resource: "security", action: "read", group: "환경 설정" },
];

const statusLabels = {
  draft: "초안",
  review_requested: "검수 요청",
  approved: "승인",
  published: "게시",
  unpublished: "게시 중지",
  archived: "보관",
  pending: "예약 대기",
  confirmed: "예약 확정",
  paid: "결제 완료",
  cancel_requested: "취소 요청",
  cancelled: "취소",
  completed: "완료",
  active: "활성",
  inactive: "비활성",
  locked: "잠김",
};

const roleNames = {
  super_admin: "최고 관리자",
  content_manager: "콘텐츠 매니저",
  content_editor: "콘텐츠 작성자",
  booking_manager: "예약 담당자",
  finance_manager: "정산 담당자",
  support_agent: "상담 담당자",
};

const refreshIcons = () => {
  if (window.lucide) {
    window.lucide.createIcons();
  }
};

const formatCurrency = (value) => `₩${Number(value).toLocaleString("ko-KR")}`;

const parseList = (value) => {
  try {
    return value ? JSON.parse(value) : [];
  } catch {
    return [];
  }
};

const branchName = (branchId) => {
  if (!branchId) {
    return "전체";
  }
  return state.branches.find((branch) => branch.id === Number(branchId))?.name || "알 수 없음";
};

const statusBadge = (status) => `<span class="status status-${status}">${statusLabels[status] || status}</span>`;

const api = async (path, options = {}) => {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const response = await fetch(`/api/admin${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));

  if (response.status === 401) {
    clearSession();
    throw new Error(payload.message || "인증이 필요합니다.");
  }

  if (!response.ok) {
    throw new Error(payload.message || "요청을 처리하지 못했습니다.");
  }

  return payload;
};

const allowedImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const validateImageFile = (file) => {
  if (!allowedImageTypes.includes(file.type)) {
    return "jpg, png, webp, gif 이미지만 업로드할 수 있습니다.";
  }
  if (file.size > 5 * 1024 * 1024) {
    return "이미지는 5MB 이하만 업로드할 수 있습니다.";
  }
  return "";
};

const htmlEscapes = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => htmlEscapes[char]);

const formatFileSize = (bytes) => {
  if (!Number.isFinite(bytes)) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
};

const formatFileDate = (timestamp) =>
  new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));

const imageFormatName = (file) => {
  const byType = {
    "image/jpeg": "JPG",
    "image/png": "PNG",
    "image/webp": "WEBP",
    "image/gif": "GIF",
  };
  return byType[file.type] || (file.name.split(".").pop() || "파일").toUpperCase();
};

const selectedFilesSummary = (files) => {
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  return `${files.length}개 선택 · 총 ${formatFileSize(totalSize)}`;
};

const setFileInputFiles = (input, files) => {
  const transfer = new DataTransfer();
  files.forEach((file) => transfer.items.add(file));
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
};

const removeFileFromInput = (input, index) => {
  const files = [...input.files];
  files.splice(index, 1);
  setFileInputFiles(input, files);
};

const updateUploadDropzone = (dropzone, files) => {
  if (!dropzone) return;
  const summary = dropzone.querySelector("[data-upload-summary]");
  const selection = dropzone.querySelector("[data-upload-selection]");
  const hasFiles = files.length > 0;

  dropzone.classList.toggle("has-files", hasFiles);

  if (summary) {
    summary.textContent = hasFiles ? selectedFilesSummary(files) : dropzone.dataset.emptyText || "이미지 파일을 선택하세요";
  }

  if (selection) {
    selection.textContent = hasFiles
      ? [...new Set(files.map(imageFormatName))].join(", ")
      : dropzone.dataset.hint || "JPG, PNG, WEBP, GIF · 파일당 최대 5MB";
  }
};

const bindUploadDropzone = (form, inputName, onFilesChanged) => {
  const input = form.elements[inputName];
  const dropzone = form.querySelector(`[data-upload-dropzone="${inputName}"]`);
  if (!input || !dropzone) return;

  const sync = () => {
    const files = [...input.files];
    updateUploadDropzone(dropzone, files);
    onFilesChanged(files);
  };

  input.addEventListener("change", sync);

  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    dropzone.addEventListener(eventName, () => {
      dropzone.classList.remove("is-dragover");
    });
  });

  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    const droppedFiles = [...event.dataTransfer.files];
    const files = input.multiple ? droppedFiles : droppedFiles.slice(0, 1);
    setFileInputFiles(input, files);
  });

  sync();
};

const createImageUploadTask = (file, title = "", onProgress = () => {}) => {
  const xhr = new XMLHttpRequest();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("title", title || file.name);

  const promise = new Promise((resolve, reject) => {
    xhr.open("POST", "/api/admin/media/upload");
    if (state.token) {
      xhr.setRequestHeader("Authorization", `Bearer ${state.token}`);
    }

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      let payload = {};
      try {
        payload = JSON.parse(xhr.responseText || "{}");
      } catch {
        payload = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve(payload);
        return;
      }
      reject(new Error(payload.message || "업로드에 실패했습니다."));
    });

    xhr.addEventListener("error", () => reject(new Error("네트워크 오류로 업로드에 실패했습니다.")));
    xhr.addEventListener("abort", () => reject(new Error("업로드가 취소되었습니다.")));
    xhr.send(formData);
  });

  return {
    abort: () => xhr.abort(),
    promise,
  };
};

const renderUploadQueue = (container, files) => {
  container.innerHTML = files
    .map((file, index) => {
      const error = validateImageFile(file);
      const safeName = escapeHtml(file.name);
      const previewUrl = URL.createObjectURL(file);
      return `
        <article class="upload-item ${error ? "is-error" : ""}" data-upload-row="${index}">
          <div class="upload-preview">
            <img src="${previewUrl}" alt="${safeName}" />
          </div>
          <div class="upload-info">
            <div class="upload-info-head">
              <strong title="${safeName}">${safeName}</strong>
              <span>${imageFormatName(file)}</span>
            </div>
            <dl class="upload-meta">
              <div><dt>용량</dt><dd>${formatFileSize(file.size)}</dd></div>
              <div><dt>수정일</dt><dd>${formatFileDate(file.lastModified)}</dd></div>
              <div><dt>검증</dt><dd>${error ? "확인 필요" : "업로드 가능"}</dd></div>
            </dl>
            <div class="upload-progress-row">
              <progress max="100" value="0"></progress>
              <span data-upload-percent>0%</span>
            </div>
            <small>${error || "대기 중"}</small>
          </div>
          <button class="icon-button" type="button" aria-label="업로드 취소" data-upload-cancel="${index}">
            <i data-lucide="x"></i>
          </button>
        </article>
      `;
    })
    .join("");
  refreshIcons();
};

const updateUploadRow = (container, index, { progress, status, state: rowState }) => {
  const row = container.querySelector(`[data-upload-row="${index}"]`);
  if (!row) return;
  const progressEl = row.querySelector("progress");
  const percentEl = row.querySelector("[data-upload-percent]");
  const statusEl = row.querySelector("small");
  if (progress != null) {
    progressEl.value = progress;
    if (percentEl) percentEl.textContent = `${progress}%`;
  }
  if (status) statusEl.textContent = status;
  row.classList.toggle("is-success", rowState === "success");
  row.classList.toggle("is-error", rowState === "error");
  row.classList.toggle("is-uploading", rowState === "uploading");
};

const appendTextareaLines = (textarea, lines) => {
  const current = textarea.value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  textarea.value = [...current, ...lines].join("\n");
};

const clearSession = () => {
  state.token = "";
  state.user = null;
  state.cache = {};
  localStorage.removeItem(TOKEN_KEY);
  adminShell.hidden = true;
  loginScreen.hidden = false;
};

const saveSession = ({ token, user, branches }) => {
  state.token = token;
  state.user = user;
  state.branches = branches || [];
  localStorage.setItem(TOKEN_KEY, token);
};

const can = (resource, action, target = null) => {
  if (!state.user || state.user.status !== "active") {
    return false;
  }

  return state.user.permissions.some((permission) => {
    if (permission.resource !== resource || permission.action !== action) {
      return false;
    }

    if (!target) {
      return true;
    }

    if (permission.scope === "all") {
      return true;
    }

    if (permission.scope === "own" && Number(target.createdBy) === Number(state.user.id)) {
      return true;
    }

    if (
      permission.scope === "branch" &&
      target.branchId != null &&
      Number(permission.branchId) === Number(target.branchId)
    ) {
      return true;
    }

    return false;
  });
};

const showMessage = (message) => {
  viewHost.innerHTML = `<section class="section-panel"><p class="empty-state">${message}</p></section>`;
};

const openModal = (html) => {
  modalBody.innerHTML = html;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  refreshIcons();
};

const closeModal = () => {
  modal.hidden = true;
  modalBody.innerHTML = "";
  document.body.classList.remove("modal-open");
};

const renderShell = async () => {
  loginScreen.hidden = true;
  adminShell.hidden = false;

  const roles = state.user.roles.map((role) => role.name || roleNames[role.code] || role.code).join(", ");
  const scopes = state.user.roles.map((role) => role.branchName || branchName(role.branchId)).join(", ");

  currentUserLabel.textContent = state.user.name;
  currentRoleLabel.textContent = roles;
  currentScopeLabel.textContent = scopes;

  renderNavigation();
  await renderCurrentView();
};

const renderNavigation = () => {
  const visibleMenus = menus.filter((menu) => !menu.resource || can(menu.resource, menu.action));

  if (!visibleMenus.some((menu) => menu.id === state.currentView)) {
    state.currentView = "dashboard";
  }

  let currentGroup = "";
  navHost.innerHTML = visibleMenus
    .map((menu) => {
      const groupLabel =
        menu.group !== currentGroup
          ? `<p class="nav-section">${menu.group}</p>`
          : "";
      currentGroup = menu.group;

      return `
        ${groupLabel}
        <button type="button" class="${state.currentView === menu.id ? "is-active" : ""}" data-view="${menu.id}">
          <i data-lucide="${menu.icon}"></i>
          <span>${menu.label}</span>
        </button>
      `;
    })
    .join("");

  refreshIcons();
};

const renderCurrentView = async () => {
  const menu = menus.find((item) => item.id === state.currentView);
  viewTitle.textContent = menu?.label || "대시보드";
  sidebar.classList.remove("is-open");
  viewHost.innerHTML = `<section class="section-panel"><p class="empty-state">불러오는 중입니다.</p></section>`;

  try {
    const renderers = {
    dashboard: renderDashboard,
    packages: renderPackages,
    pages: renderPages,
    banners: renderBanners,
    media: renderMedia,
    bookings: renderBookings,
      customers: renderCustomers,
      payments: renderPayments,
      users: renderUsers,
      roles: renderRoles,
      audit: renderAudit,
      security: renderSecurity,
    };
    viewHost.innerHTML = await renderers[state.currentView]();
    refreshIcons();
  } catch (error) {
    showMessage(error.message);
  }
};

const renderDashboard = async () => {
  const { stats, logs } = await api("/dashboard");

  return `
    <section class="stat-grid" aria-label="주요 지표">
      <article class="stat-card">
        <span>관리 상품</span>
        <strong>${stats.packages}</strong>
        <small>${stats.publishedPackages}개 게시 중</small>
      </article>
      <article class="stat-card">
        <span>예약</span>
        <strong>${stats.bookings}</strong>
        <small>${stats.pendingBookings}개 대기</small>
      </article>
      <article class="stat-card">
        <span>고객</span>
        <strong>${stats.customers}</strong>
        <small>${stats.canReadSensitive ? "민감정보 조회 가능" : "마스킹 적용"}</small>
      </article>
      <article class="stat-card">
        <span>감사 로그</span>
        <strong>${stats.auditLogs}</strong>
        <small>최근 운영 기록</small>
      </article>
    </section>

    <section class="quick-grid">
      <article class="section-panel">
        <div class="section-header">
          <div>
            <h2>처리 순서</h2>
            <p>로그인, 권한, 메뉴, 업무, 기록 순서로 연결됩니다.</p>
          </div>
        </div>
        <div class="timeline">
          <div class="timeline-item"><time>1단계</time><p>관리자 로그인과 계정 상태 확인</p></div>
          <div class="timeline-item"><time>2단계</time><p>역할과 권한 로드 후 메뉴 구성</p></div>
          <div class="timeline-item"><time>3단계</time><p>상품, 예약, 고객 데이터의 scope 검사</p></div>
          <div class="timeline-item"><time>4단계</time><p>상태 변경과 민감 액션 감사 로그 기록</p></div>
        </div>
      </article>

      <article class="section-panel">
        <div class="section-header">
          <div>
            <h2>최근 감사 로그</h2>
            <p>권한 변경, 상품 게시, 예약 취소 같은 작업을 추적합니다.</p>
          </div>
        </div>
        ${
          logs.length
            ? `<div class="timeline">${logs
                .map(
                  (log) => `
                    <div class="timeline-item">
                      <time>${new Date(log.createdAt).toLocaleString("ko-KR")}</time>
                      <p><strong>${log.actor}</strong> · ${log.action} · #${log.resourceId || "-"}</p>
                    </div>
                  `
                )
                .join("")}</div>`
            : `<p class="empty-state">아직 기록된 감사 로그가 없습니다.</p>`
        }
      </article>
    </section>
  `;
};

const renderPackages = async () => {
  const { packages } = await api("/packages");
  state.cache.packages = packages;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>여행 상품 CMS</h2>
          <p>초안 작성, 검수 요청, 승인, 게시까지 상태 기반으로 관리합니다.</p>
        </div>
        ${
          can("travel.package", "create")
            ? `<button class="primary-button" type="button" data-action="package-create"><i data-lucide="plus"></i><span>상품 생성</span></button>`
            : ""
        }
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>상품</th>
              <th>지점</th>
              <th>가격</th>
              <th>상태</th>
              <th>수정일</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              packages.length
                ? packages.map(renderPackageRow).join("")
                : `<tr><td colspan="6"><p class="empty-state">조회 가능한 상품이 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderPackageRow = (item) => {
  const actions = [];
  const bookingCount = Number(item.bookingCount || 0);

  actions.push(`<button class="secondary-button" data-action="package-detail" data-id="${item.id}">상세</button>`);
  if (can("travel.package", "update_content", item)) {
    actions.push(`<button class="secondary-button" data-action="package-edit" data-id="${item.id}">내용 수정</button>`);
  }
  if (can("travel.package", "update_price", item)) {
    actions.push(`<button class="secondary-button" data-action="package-price" data-id="${item.id}">가격 수정</button>`);
  }
  if (item.status === "draft" && can("travel.package", "request_review", item)) {
    actions.push(`<button class="chip-button" data-action="package-status" data-id="${item.id}" data-next="review_requested">검수 요청</button>`);
  }
  if (item.status === "review_requested" && can("travel.package", "approve", item)) {
    actions.push(`<button class="chip-button" data-action="package-status" data-id="${item.id}" data-next="approved">승인</button>`);
  }
  if (item.status === "approved" && can("travel.package", "publish", item)) {
    actions.push(`<button class="chip-button" data-action="package-status" data-id="${item.id}" data-next="published">게시</button>`);
  }
  if (item.status === "published" && can("travel.package", "unpublish", item)) {
    actions.push(`<button class="chip-button" data-action="package-status" data-id="${item.id}" data-next="unpublished">중지</button>`);
  }
  if (can("travel.package", "delete", item)) {
    if (bookingCount > 0) {
      actions.push(`<button class="danger-button" type="button" disabled title="예약 ${bookingCount}건이 있어 삭제할 수 없습니다.">예약 있음</button>`);
    } else {
      actions.push(`<button class="danger-button" data-action="package-delete" data-id="${item.id}">삭제</button>`);
    }
  }

  return `
    <tr>
      <td>
        <div class="item-cell">
          <img src="${item.thumbnail}" alt="${item.title}" />
          <div>
            <strong>${item.title}</strong>
            <span>${item.region} · 작성자 ${item.createdByName || `#${item.createdBy}`}</span>
          </div>
        </div>
      </td>
      <td>${item.branchName || branchName(item.branchId)}</td>
      <td>${formatCurrency(item.price)}</td>
      <td>${statusBadge(item.status)}</td>
      <td>${item.updatedAt}</td>
      <td><div class="action-row">${actions.join("") || `<span class="customer-mask">권한 없음</span>`}</div></td>
    </tr>
  `;
};

const renderPages = async () => {
  const { pages } = await api("/pages");
  state.cache.pages = pages;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>여행지/콘텐츠 CMS</h2>
          <p>여행지 가이드와 운영 콘텐츠를 작성, 수정, 게시합니다.</p>
        </div>
        ${can("cms.page", "create") ? `<button class="primary-button" type="button" data-action="page-create"><i data-lucide="plus"></i><span>콘텐츠 생성</span></button>` : ""}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>콘텐츠</th>
              <th>유형</th>
              <th>지점</th>
              <th>상태</th>
              <th>수정일</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              pages.length
                ? pages.map(renderPageRow).join("")
                : `<tr><td colspan="6"><p class="empty-state">조회 가능한 콘텐츠가 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderPageRow = (page) => {
  const actions = [];
  if (can("cms.page", "update", page)) {
    actions.push(`<button class="secondary-button" data-action="page-edit" data-id="${page.id}">수정</button>`);
  }
  if (["draft", "review_requested"].includes(page.status) && can("cms.page", "publish", page)) {
    actions.push(`<button class="chip-button" data-action="page-status" data-id="${page.id}" data-next="published">게시</button>`);
  }
  if (page.status === "published" && can("cms.page", "publish", page)) {
    actions.push(`<button class="chip-button" data-action="page-status" data-id="${page.id}" data-next="archived">보관</button>`);
  }
  if (can("cms.page", "delete", page)) {
    actions.push(`<button class="danger-button" data-action="page-delete" data-id="${page.id}">삭제</button>`);
  }

  return `
    <tr>
      <td><strong>${page.title}</strong><br /><span class="customer-mask">${page.body || ""}</span></td>
      <td>${page.type}</td>
      <td>${page.branchName || branchName(page.branchId)}</td>
      <td>${statusBadge(page.status)}</td>
      <td>${page.updatedAt}</td>
      <td><div class="action-row">${actions.join("") || `<span class="customer-mask">권한 없음</span>`}</div></td>
    </tr>
  `;
};

const renderBanners = async () => {
  const { banners } = await api("/banners");
  state.cache.banners = banners;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>배너 관리</h2>
          <p>홈, 상품 영역 등 CMS 배너를 관리합니다.</p>
        </div>
        ${can("cms.banner", "create") ? `<button class="primary-button" type="button" data-action="banner-create"><i data-lucide="plus"></i><span>배너 생성</span></button>` : ""}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>배너</th>
              <th>위치</th>
              <th>링크</th>
              <th>상태</th>
              <th>수정일</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              banners.length
                ? banners.map(renderBannerRow).join("")
                : `<tr><td colspan="6"><p class="empty-state">등록된 배너가 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderBannerRow = (banner) => {
  const actions = [];
  if (can("cms.banner", "update")) {
    actions.push(`<button class="secondary-button" data-action="banner-edit" data-id="${banner.id}">수정</button>`);
  }
  if (banner.status !== "published" && can("cms.banner", "publish")) {
    actions.push(`<button class="chip-button" data-action="banner-status" data-id="${banner.id}" data-next="published">게시</button>`);
  }
  if (banner.status === "published" && can("cms.banner", "update")) {
    actions.push(`<button class="chip-button" data-action="banner-status" data-id="${banner.id}" data-next="archived">보관</button>`);
  }
  if (can("cms.banner", "delete")) {
    actions.push(`<button class="danger-button" data-action="banner-delete" data-id="${banner.id}">삭제</button>`);
  }

  return `
    <tr>
      <td>
        <div class="item-cell">
          <img src="${banner.imageUrl}" alt="${banner.title}" />
          <div><strong>${banner.title}</strong><span>${banner.imageUrl}</span></div>
        </div>
      </td>
      <td>${banner.placement}</td>
      <td>${banner.linkUrl || "-"}</td>
      <td>${statusBadge(banner.status)}</td>
      <td>${banner.updatedAt}</td>
      <td><div class="action-row">${actions.join("") || `<span class="customer-mask">권한 없음</span>`}</div></td>
    </tr>
  `;
};

const renderMedia = async () => {
  const { media } = await api("/media");
  state.cache.media = media;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>미디어 관리</h2>
          <p>이미지 URL 기반 미디어 자산을 업로드하고 삭제합니다.</p>
        </div>
        ${can("media", "upload") ? `<button class="primary-button" type="button" data-action="media-upload"><i data-lucide="upload"></i><span>미디어 등록</span></button>` : ""}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>미디어</th>
              <th>타입</th>
              <th>크기</th>
              <th>등록일</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              media.length
                ? media
                    .map(
                      (asset) => `
                        <tr>
                          <td><div class="item-cell"><img src="${asset.url}" alt="${asset.title}" /><div><strong>${asset.title}</strong><span>${asset.url}</span></div></div></td>
                          <td>${asset.mimeType}</td>
                          <td>${Number(asset.sizeBytes).toLocaleString("ko-KR")} bytes</td>
                          <td>${new Date(asset.createdAt).toLocaleDateString("ko-KR")}</td>
                          <td><div class="action-row">${can("media", "delete", asset) ? `<button class="danger-button" data-action="media-delete" data-id="${asset.id}">삭제</button>` : `<span class="customer-mask">권한 없음</span>`}</div></td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="5"><p class="empty-state">등록된 미디어가 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderBookings = async () => {
  const { bookings } = await api("/bookings");
  state.cache.bookings = bookings;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>예약 관리</h2>
          <p>예약 상태 변경, 취소, 내보내기 권한을 분리합니다.</p>
        </div>
        ${can("booking", "export") ? `<button class="secondary-button" type="button" data-action="booking-export"><i data-lucide="download"></i><span>내보내기</span></button>` : ""}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>예약번호</th>
              <th>고객</th>
              <th>상품</th>
              <th>출발일</th>
              <th>금액</th>
              <th>상태</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              bookings.length
                ? bookings.map(renderBookingRow).join("")
                : `<tr><td colspan="7"><p class="empty-state">조회 가능한 예약이 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderBookingRow = (booking) => {
  const actions = [];

  actions.push(`<button class="secondary-button" data-action="booking-detail" data-id="${booking.id}">상세</button>`);
  if (booking.status === "pending" && can("booking", "update_status", booking)) {
    actions.push(`<button class="chip-button" data-action="booking-status" data-id="${booking.id}" data-next="confirmed">확정</button>`);
  }
  if (booking.status === "confirmed" && can("booking", "update_status", booking)) {
    actions.push(`<button class="chip-button" data-action="booking-status" data-id="${booking.id}" data-next="paid">결제 완료</button>`);
  }
  if (["pending", "confirmed", "cancel_requested"].includes(booking.status) && can("booking", "cancel", booking)) {
    actions.push(`<button class="danger-button" data-action="booking-status" data-id="${booking.id}" data-next="cancelled">취소</button>`);
  }
  if (booking.status === "paid" && can("payment", "refund", booking)) {
    actions.push(`<button class="danger-button" data-action="payment-refund" data-id="${booking.id}">환불</button>`);
  }

  return `
    <tr>
      <td>#${booking.id}</td>
      <td>${booking.customerName}</td>
      <td>${booking.packageTitle}</td>
      <td>${booking.travelDate}</td>
      <td>${formatCurrency(booking.amount)}</td>
      <td>${statusBadge(booking.status)}</td>
      <td><div class="action-row">${actions.join("") || `<span class="customer-mask">처리 가능 액션 없음</span>`}</div></td>
    </tr>
  `;
};

const renderCustomers = async () => {
  const { customers, canReadSensitive } = await api("/customers");
  state.cache.customers = customers;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>고객 관리</h2>
          <p>민감정보 권한이 없으면 서버 응답에서 연락처, 이메일, 여권번호를 마스킹합니다.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>고객</th>
              <th>연락처</th>
              <th>이메일</th>
              <th>여권번호</th>
              <th>생년월일</th>
              <th>지점</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              customers.length
                ? customers
                    .map(
                      (customer) => `
                        <tr>
                          <td><strong>${customer.name}</strong></td>
                          <td class="${canReadSensitive ? "" : "customer-mask"}">${customer.phone}</td>
                          <td class="${canReadSensitive ? "" : "customer-mask"}">${customer.email}</td>
                          <td class="customer-mask">${customer.passportNo || "권한 없음"}</td>
                          <td>${customer.birthDate || "권한 없음"}</td>
                          <td>${customer.branchName || branchName(customer.branchId)}</td>
                          <td><div class="action-row">${can("customer", "update", customer) ? `<button class="secondary-button" data-action="customer-edit" data-id="${customer.id}">수정</button>` : `<span class="customer-mask">권한 없음</span>`}</div></td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="7"><p class="empty-state">조회 가능한 고객이 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderPayments = async () => {
  const { payments } = await api("/payments");
  const settlementsPayload = can("settlement", "read") ? await api("/settlements") : { settlements: [] };
  const settlements = settlementsPayload.settlements || [];

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>결제/정산</h2>
          <p>환불 권한은 예약 조회 권한과 별도로 검사합니다.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>결제번호</th>
              <th>예약번호</th>
              <th>고객</th>
              <th>결제금액</th>
              <th>상태</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              payments.length
                ? payments
                    .map(
                      (payment) => `
                        <tr>
                          <td>PAY-${payment.id}</td>
                          <td>#${payment.id}</td>
                          <td>${payment.customerName}</td>
                          <td>${formatCurrency(payment.amount)}</td>
                          <td>${statusBadge(payment.status)}</td>
                          <td><div class="action-row">${can("payment", "refund", payment) ? `<button class="danger-button" data-action="payment-refund" data-id="${payment.id}">환불 처리</button>` : `<span class="customer-mask">권한 없음</span>`}</div></td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="6"><p class="empty-state">조회 가능한 결제 건이 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>정산 목록</h2>
          <p>지점별 월 정산 금액과 환불 차감을 확인합니다.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>기간</th>
              <th>지점</th>
              <th>매출</th>
              <th>환불</th>
              <th>정산액</th>
              <th>상태</th>
            </tr>
          </thead>
          <tbody>
            ${
              settlements.length
                ? settlements
                    .map(
                      (settlement) => `
                        <tr>
                          <td>${settlement.period}</td>
                          <td>${settlement.branchName || branchName(settlement.branchId)}</td>
                          <td>${formatCurrency(settlement.grossAmount)}</td>
                          <td>${formatCurrency(settlement.refundAmount)}</td>
                          <td><strong>${formatCurrency(settlement.netAmount)}</strong></td>
                          <td>${statusBadge(settlement.status)}</td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="6"><p class="empty-state">조회 가능한 정산 데이터가 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderUsers = async () => {
  const { users } = await api("/users");
  state.cache.users = users;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>관리자 관리</h2>
          <p>계정 상태와 역할 부여는 권한 상승 위험이 있어 별도 권한으로 분리합니다.</p>
        </div>
        ${can("admin.user", "invite") ? `<button class="primary-button" type="button" data-action="user-invite"><i data-lucide="user-plus"></i><span>관리자 초대</span></button>` : ""}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>관리자</th>
              <th>역할</th>
              <th>범위</th>
              <th>상태</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${users
              .map(
                (user) => `
                  <tr>
                    <td><strong>${user.name}</strong><br /><span class="customer-mask">${user.email}</span></td>
                    <td>${user.roles.map((role) => role.name || roleNames[role.code] || role.code).join(", ")}</td>
                    <td>${user.roles.map((role) => role.branchName || branchName(role.branchId)).join(", ")}</td>
                    <td>${statusBadge(user.status)}</td>
                    <td>
                      <div class="action-row">
                        ${can("rbac.permission", "assign") ? `<button class="secondary-button" data-action="user-role" data-id="${user.id}">역할 변경</button>` : ""}
                        ${can("admin.user", "disable") && Number(user.id) !== Number(state.user.id) ? `<button class="danger-button" data-action="user-disable" data-id="${user.id}">비활성화</button>` : ""}
                      </div>
                    </td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderRoles = async () => {
  const { roles } = await api("/roles");
  state.cache.roles = roles;

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>역할/권한 관리</h2>
          <p>역할은 직무 기준, 권한은 실제 액션 기준으로 관리합니다.</p>
        </div>
      </div>
      <div class="role-grid">
        ${roles
          .map(
            (role) => `
              <article class="role-box">
                <div>
                  <h3>${role.name}</h3>
                  <p>${role.description || ""}</p>
                </div>
                <div class="permission-list">
                  ${role.permissions
                    .slice(0, 12)
                    .map((permission) => `<span class="permission-pill">${permission.resource}.${permission.action} <b>${permission.scope}</b></span>`)
                    .join("")}
                </div>
                ${can("rbac.permission", "assign") ? `<button class="secondary-button" type="button" data-action="role-permissions" data-id="${role.id}">권한 편집</button>` : ""}
              </article>
            `
          )
          .join("")}
      </div>
    </section>
  `;
};

const renderAudit = async () => {
  const { logs } = await api("/audit-logs");

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>감사 로그</h2>
          <p>상품 상태 변경, 예약 취소, 환불, 권한 변경 기록을 확인합니다.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>시간</th>
              <th>관리자</th>
              <th>액션</th>
              <th>리소스</th>
              <th>대상</th>
              <th>변경</th>
            </tr>
          </thead>
          <tbody>
            ${
              logs.length
                ? logs
                    .map(
                      (log) => `
                        <tr>
                          <td>${new Date(log.createdAt).toLocaleString("ko-KR")}</td>
                          <td>${log.actor}</td>
                          <td><span class="permission-pill">${log.action}</span></td>
                          <td>${log.resource}</td>
                          <td>#${log.resourceId || "-"}</td>
                          <td class="customer-mask">${log.beforeData || "null"} -> ${log.afterData || "null"}</td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="6"><p class="empty-state">감사 로그가 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const renderSecurity = async () => {
  const payload = await api("/security");
  const { score, level, stats, settings, controls, sessions, lockedUsers, passwordUsers, events } = payload;
  const controlLabels = {
    good: "양호",
    warning: "주의",
    danger: "위험",
  };

  return `
    <section class="security-hero">
      <div>
        <p class="eyebrow">Security posture</p>
        <h2>보안 상태 ${level}</h2>
        <p>로그인, 세션, 권한, 감사 이벤트를 기준으로 관리자 보안 상태를 추적합니다.</p>
      </div>
      <div class="security-score" aria-label="보안 점수">
        <strong>${score}</strong>
        <span>/ 100</span>
      </div>
    </section>

    <section class="stat-grid" aria-label="보안 지표">
      <article class="stat-card">
        <span>활성 세션</span>
        <strong>${stats.activeSessions}</strong>
        <small>만료 전 관리자 세션</small>
      </article>
      <article class="stat-card">
        <span>실패 로그인</span>
        <strong>${stats.failedLogins24h}</strong>
        <small>최근 24시간</small>
      </article>
      <article class="stat-card">
        <span>잠긴 계정</span>
        <strong>${stats.lockedUsers}</strong>
        <small>로그인 실패 제한</small>
      </article>
      <article class="stat-card">
        <span>교체 필요</span>
        <strong>${stats.passwordResetUsers}</strong>
        <small>초기/임시 비밀번호</small>
      </article>
    </section>

    <section class="security-grid">
      <article class="section-panel">
        <div class="section-header">
          <div>
            <h2>보안 점검</h2>
            <p>현재 구현된 방어 기능의 상태입니다.</p>
          </div>
        </div>
        <div class="security-control-list">
          ${controls
            .map(
              (control) => `
                <div class="security-control security-${control.status}">
                  <div>
                    <strong>${escapeHtml(control.label)}</strong>
                    <span>${escapeHtml(control.detail)}</span>
                  </div>
                  <b>${controlLabels[control.status] || control.status}</b>
                </div>
              `
            )
            .join("")}
        </div>
      </article>

      <article class="section-panel">
        <div class="section-header">
          <div>
            <h2>보안 정책</h2>
            <p>로그인 제한, 세션 만료, 비밀번호 기준을 조정합니다.</p>
          </div>
        </div>
        <form class="security-settings" data-security-settings-form>
          <label class="field">
            <span>세션 만료(분)</span>
            <input name="sessionTimeoutMinutes" type="number" min="15" max="720" value="${settings.sessionTimeoutMinutes}" ${can("security", "update") ? "" : "disabled"} />
          </label>
          <label class="field">
            <span>실패 허용 횟수</span>
            <input name="loginMaxFailures" type="number" min="3" max="10" value="${settings.loginMaxFailures}" ${can("security", "update") ? "" : "disabled"} />
          </label>
          <label class="field">
            <span>잠금 시간(분)</span>
            <input name="lockoutMinutes" type="number" min="5" max="120" value="${settings.lockoutMinutes}" ${can("security", "update") ? "" : "disabled"} />
          </label>
          <label class="field">
            <span>비밀번호 최소 길이</span>
            <input name="passwordMinLength" type="number" min="12" max="128" value="${settings.passwordMinLength}" ${can("security", "update") ? "" : "disabled"} />
          </label>
          <label class="field field-wide">
            <span>관리자 IP 허용 목록</span>
            <input name="ipAllowlist" value="${escapeHtml(settings.ipAllowlist)}" placeholder="비워두면 전체 허용" ${can("security", "update") ? "" : "disabled"} />
          </label>
          <label class="toggle-row">
            <input name="mfaRequired" type="checkbox" ${settings.mfaRequired ? "checked" : ""} ${can("security", "update") ? "" : "disabled"} />
            <span>MFA 필수 정책 표시</span>
          </label>
          ${can("security", "update") ? `<button class="primary-button" type="submit"><i data-lucide="save"></i><span>정책 저장</span></button>` : ""}
          <p class="form-message" data-security-settings-message></p>
        </form>
      </article>
    </section>

    <section class="security-grid">
      <article class="section-panel">
        <div class="section-header">
          <div>
            <h2>내 비밀번호 변경</h2>
            <p>변경 후 다른 기기의 세션은 자동 종료됩니다.</p>
          </div>
        </div>
        <form class="security-settings" data-password-form>
          <label class="field">
            <span>현재 비밀번호</span>
            <input name="currentPassword" type="password" autocomplete="current-password" required />
          </label>
          <label class="field">
            <span>새 비밀번호</span>
            <input name="newPassword" type="password" autocomplete="new-password" required />
          </label>
          <label class="field">
            <span>새 비밀번호 확인</span>
            <input name="confirmPassword" type="password" autocomplete="new-password" required />
          </label>
          <button class="primary-button" type="submit"><i data-lucide="key-round"></i><span>비밀번호 변경</span></button>
          <p class="form-message" data-password-message>${state.user.passwordResetRequired ? "초기 또는 임시 비밀번호를 교체해야 합니다." : ""}</p>
        </form>
      </article>

      <article class="section-panel">
        <div class="section-header">
          <div>
            <h2>잠긴 계정</h2>
            <p>로그인 실패 제한으로 잠긴 계정입니다.</p>
          </div>
        </div>
        <div class="table-wrap compact-table">
          <table>
            <thead>
              <tr>
                <th>관리자</th>
                <th>실패</th>
                <th>잠금 만료</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              ${
                lockedUsers.length
                  ? lockedUsers
                      .map(
                        (item) => `
                          <tr>
                            <td><strong>${escapeHtml(item.name)}</strong><br /><span class="customer-mask">${escapeHtml(item.email)}</span></td>
                            <td>${item.failedLoginCount}</td>
                            <td>${item.lockedUntil ? new Date(item.lockedUntil).toLocaleString("ko-KR") : "-"}</td>
                            <td>${can("security", "update") ? `<button class="secondary-button" data-action="security-user-unlock" data-id="${item.id}">잠금 해제</button>` : "-"}</td>
                          </tr>
                        `
                      )
                      .join("")
                  : `<tr><td colspan="4"><p class="empty-state">잠긴 계정이 없습니다.</p></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </article>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>비밀번호 조치 필요</h2>
          <p>이전 해시 또는 초기/임시 비밀번호 상태인 관리자 계정입니다.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>관리자</th>
              <th>상태</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              passwordUsers.length
                ? passwordUsers
                    .map(
                      (item) => `
                        <tr>
                          <td><strong>${escapeHtml(item.name)}</strong><br /><span class="customer-mask">${escapeHtml(item.email)}</span></td>
                          <td>
                            <div class="permission-list">
                              ${item.weakHash ? `<span class="permission-pill">이전 해시</span>` : ""}
                              ${item.passwordResetRequired ? `<span class="permission-pill">교체 필요</span>` : ""}
                            </div>
                          </td>
                          <td>
                            ${
                              Number(item.id) === Number(state.user.id)
                                ? `<span class="permission-pill">내 비밀번호 변경 사용</span>`
                                : can("security", "update")
                                  ? `<button class="secondary-button" data-action="security-password-reset" data-id="${item.id}">임시 비밀번호 재발급</button>`
                                  : "-"
                            }
                          </td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="3"><p class="empty-state">비밀번호 조치가 필요한 계정이 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>활성 세션</h2>
          <p>현재 유효한 관리자 로그인 세션입니다.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>관리자</th>
              <th>IP</th>
              <th>마지막 활동</th>
              <th>만료</th>
              <th>액션</th>
            </tr>
          </thead>
          <tbody>
            ${
              sessions.length
                ? sessions
                    .map(
                      (session) => `
                        <tr>
                          <td><strong>${escapeHtml(session.userName)}</strong><br /><span class="customer-mask">${escapeHtml(session.email)}</span></td>
                          <td>${escapeHtml(session.ipAddress || "-")}</td>
                          <td>${new Date(session.lastSeenAt).toLocaleString("ko-KR")}</td>
                          <td>${new Date(session.expiresAt).toLocaleString("ko-KR")}</td>
                          <td>
                            ${
                              session.isCurrent
                                ? `<span class="permission-pill">현재 세션</span>`
                                : can("security", "update")
                                  ? `<button class="danger-button" data-action="security-session-revoke" data-id="${session.id}">종료</button>`
                                  : "-"
                            }
                          </td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="5"><p class="empty-state">활성 세션이 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h2>보안 이벤트</h2>
          <p>로그인, 권한, 민감정보 접근, 환불 및 내보내기 이벤트입니다.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>시간</th>
              <th>관리자</th>
              <th>액션</th>
              <th>리소스</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            ${
              events.length
                ? events
                    .map(
                      (event) => `
                        <tr>
                          <td>${new Date(event.createdAt).toLocaleString("ko-KR")}</td>
                          <td>${escapeHtml(event.actor)}</td>
                          <td><span class="permission-pill">${escapeHtml(event.action)}</span></td>
                          <td>${escapeHtml(event.resource)} #${event.resourceId || "-"}</td>
                          <td>${escapeHtml(event.ipAddress || "-")}</td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="5"><p class="empty-state">보안 이벤트가 없습니다.</p></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
};

const showPackageForm = (id = null) => {
  const item = id ? state.cache.packages?.find((row) => Number(row.id) === Number(id)) : null;

  openModal(`
    <form data-package-form>
      <div class="modal-title">
        <p class="eyebrow">Travel package</p>
        <h2>${item ? "상품 내용 수정" : "상품 생성"}</h2>
      </div>
      <input type="hidden" name="thumbnail" value="" />
      <div class="form-grid">
        <label class="field">
          <span>상품명</span>
          <input name="title" value="${item?.title || ""}" required />
        </label>
        <label class="field">
          <span>지역</span>
          <input name="region" value="${item?.region || ""}" required />
        </label>
        <label class="field">
          <span>가격</span>
          <input name="price" type="number" min="0" step="10000" value="${item?.price || 1200000}" required />
        </label>
        <label class="field">
          <span>지점</span>
          <select name="branchId">
            ${state.branches.map((branch) => `<option value="${branch.id}" ${Number(item?.branchId) === Number(branch.id) ? "selected" : ""}>${branch.name}</option>`).join("")}
          </select>
        </label>
        <label class="field span-2">
          <span>상세 설명</span>
          <textarea name="description">${item?.description || ""}</textarea>
        </label>
        <label class="field span-2">
          <span>일정표</span>
          <textarea name="itinerary">${parseList(item?.itineraryJson).join("\n")}</textarea>
        </label>
        <label class="field span-2">
          <span>갤러리 이미지 URL</span>
          <textarea name="gallery">${parseList(item?.galleryJson).join("\n")}</textarea>
        </label>
        <label class="upload-dropzone span-2" data-upload-dropzone="galleryFiles" data-empty-text="갤러리 이미지를 선택하세요" data-hint="JPG, PNG, WEBP, GIF · 파일당 최대 5MB">
          <input class="upload-input" name="galleryFiles" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple />
          <span class="upload-dropzone-icon"><i data-lucide="image-plus"></i></span>
          <span class="upload-dropzone-copy">
            <strong>파일 선택 또는 드래그 앤 드롭</strong>
            <span data-upload-summary>갤러리 이미지를 선택하세요</span>
            <small data-upload-selection>선택하면 파일명, 형식, 용량, 상태를 바로 확인할 수 있습니다.</small>
          </span>
          <span class="upload-dropzone-action">파일 선택</span>
        </label>
        <div class="upload-tools span-2">
          <button class="secondary-button" type="button" data-upload-gallery>
            <i data-lucide="upload"></i>
            <span>선택 파일 업로드</span>
          </button>
          <p data-upload-status>선택한 이미지 정보를 확인한 뒤 업로드하면 URL이 자동 추가됩니다.</p>
        </div>
        <div class="upload-queue span-2" data-upload-queue></div>
      </div>
      <button class="primary-button" type="submit"><i data-lucide="save"></i><span>저장</span></button>
    </form>
  `);

  const form = modalBody.querySelector("[data-package-form]");
  const uploadButton = form.querySelector("[data-upload-gallery]");
  const uploadStatus = form.querySelector("[data-upload-status]");
  const uploadQueue = form.querySelector("[data-upload-queue]");
  const activeUploads = new Map();

  const uploadPackageFiles = async (files) => {
    renderUploadQueue(uploadQueue, files);

    const validationErrors = files
      .map((file, index) => ({ index, message: validateImageFile(file) }))
      .filter((item) => item.message);

    validationErrors.forEach((item) => {
      updateUploadRow(uploadQueue, item.index, { status: item.message, state: "error" });
    });

    if (validationErrors.length) {
      throw new Error(validationErrors[0].message);
    }

    const uploaded = [];
    for (const [index, file] of files.entries()) {
      updateUploadRow(uploadQueue, index, { progress: 1, status: "업로드 준비 중", state: "uploading" });
      const task = createImageUploadTask(file, `${form.elements.title.value || "gallery"} ${file.name}`, (progress) => {
        updateUploadRow(uploadQueue, index, { progress, status: `${progress}% 업로드 중`, state: "uploading" });
      });
      activeUploads.set(index, task);
      const result = await task.promise;
      activeUploads.delete(index);
      updateUploadRow(uploadQueue, index, { progress: 100, status: "업로드 완료", state: "success" });
      uploaded.push(result.url);
    }

    return uploaded;
  };

  bindUploadDropzone(form, "galleryFiles", (files) => {
    if (files.length) {
      renderUploadQueue(uploadQueue, files);
      uploadStatus.textContent = `${selectedFilesSummary(files)} · 업로드 전 파일 정보를 확인하세요.`;
    } else {
      uploadQueue.innerHTML = "";
      uploadStatus.textContent = "선택한 이미지 정보를 확인한 뒤 업로드하면 URL이 자동 추가됩니다.";
    }
  });

  uploadQueue.addEventListener("click", (event) => {
    const cancelButton = event.target.closest("[data-upload-cancel]");
    if (!cancelButton) return;
    const index = Number(cancelButton.dataset.uploadCancel);
    if (activeUploads.has(index)) {
      activeUploads.get(index).abort();
      return;
    }
    removeFileFromInput(form.elements.galleryFiles, index);
  });

  uploadButton.addEventListener("click", async () => {
    const files = [...form.elements.galleryFiles.files];
    if (!files.length) {
      uploadStatus.textContent = "업로드할 이미지를 선택해주세요.";
      return;
    }

    uploadButton.disabled = true;
    uploadStatus.textContent = "이미지를 업로드하는 중입니다.";

    try {
      const uploaded = await uploadPackageFiles(files);
      appendTextareaLines(form.elements.gallery, uploaded);
      if (uploaded[0]) {
        form.elements.thumbnail.value = uploaded[0];
      }
      form.elements.galleryFiles.value = "";
      updateUploadDropzone(form.querySelector('[data-upload-dropzone="galleryFiles"]'), []);
      uploadStatus.textContent = `${uploaded.length}개 이미지 URL을 추가했습니다.`;
    } catch (error) {
      uploadStatus.textContent = error.message;
      activeUploads.forEach((task) => task.abort());
    } finally {
      activeUploads.clear();
      uploadButton.disabled = false;
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    const selectedFiles = [...form.elements.galleryFiles.files];

    try {
      submitButton.disabled = true;
      uploadButton.disabled = true;

      let uploaded = [];
      if (selectedFiles.length) {
        uploadStatus.textContent = "선택한 이미지를 저장 전에 업로드하는 중입니다.";
        uploaded = await uploadPackageFiles(selectedFiles);
      }

      const data = Object.fromEntries(new FormData(form).entries());
      const galleryLines = String(data.gallery || "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const uploadedThumbnail = String(data.thumbnail || "").trim();
      delete data.galleryFiles;

      if (uploaded.length) {
        data.gallery = [...uploaded, ...galleryLines].join("\n");
        data.thumbnail = uploaded[0];
      } else {
        data.gallery = galleryLines.join("\n");
        data.thumbnail = uploadedThumbnail || galleryLines[0] || "";
      }

      data.price = Number(data.price);
      data.branchId = Number(data.branchId);

      if (item) {
        await api(`/packages/${item.id}/content`, {
          method: "PATCH",
          body: JSON.stringify(data),
        });
      } else {
        await api("/packages", {
          method: "POST",
          body: JSON.stringify(data),
        });
      }
      closeModal();
      await renderCurrentView();
    } catch (error) {
      uploadStatus.textContent = error.message;
      alert(error.message);
    } finally {
      activeUploads.clear();
      uploadButton.disabled = false;
      submitButton.disabled = false;
    }
  });
};

const showPriceForm = (id) => {
  const item = state.cache.packages?.find((row) => Number(row.id) === Number(id));
  if (!item) return;

  openModal(`
    <form data-price-form>
      <div class="modal-title">
        <p class="eyebrow">Price control</p>
        <h2>가격 수정</h2>
      </div>
      <label class="field">
        <span>${item.title}</span>
        <input name="price" type="number" min="0" step="10000" value="${item.price}" required />
      </label>
      <button class="primary-button" type="submit"><i data-lucide="save"></i><span>저장</span></button>
    </form>
  `);

  modalBody.querySelector("[data-price-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const price = Number(new FormData(event.currentTarget).get("price"));
    try {
      await api(`/packages/${item.id}/price`, {
        method: "PATCH",
        body: JSON.stringify({ price }),
      });
      closeModal();
      await renderCurrentView();
    } catch (error) {
      alert(error.message);
    }
  });
};

const showPackageDetail = async (id) => {
  const { package: item } = await api(`/packages/${id}`);
  openModal(`
    <div class="modal-content">
      <div class="modal-title">
        <p class="eyebrow">Package detail</p>
        <h2>${item.title}</h2>
        <p>${item.description || ""}</p>
      </div>
      <div class="permission-list">
        <span class="permission-pill">${item.region}</span>
        <span class="permission-pill">${formatCurrency(item.price)}</span>
        <span class="permission-pill">${statusLabels[item.status] || item.status}</span>
      </div>
      <div>
        <h3>일정표</h3>
        <div class="timeline">
          ${item.itinerary.map((step, index) => `<div class="timeline-item"><time>${index + 1}일차</time><p>${step}</p></div>`).join("")}
        </div>
      </div>
      <div>
        <h3>이미지</h3>
        <div class="permission-list">${item.gallery.map((url) => `<span class="permission-pill">${url}</span>`).join("")}</div>
      </div>
    </div>
  `);
};

const showPageForm = (id = null) => {
  const page = id ? state.cache.pages?.find((item) => Number(item.id) === Number(id)) : null;

  openModal(`
    <form data-page-form>
      <div class="modal-title">
        <p class="eyebrow">CMS page</p>
        <h2>${page ? "콘텐츠 수정" : "콘텐츠 생성"}</h2>
      </div>
      <div class="form-grid">
        <label class="field">
          <span>제목</span>
          <input name="title" value="${page?.title || ""}" required />
        </label>
        <label class="field">
          <span>유형</span>
          <select name="type">
            <option value="destination" ${page?.type === "destination" ? "selected" : ""}>여행지</option>
            <option value="guide" ${page?.type === "guide" ? "selected" : ""}>가이드</option>
            <option value="notice" ${page?.type === "notice" ? "selected" : ""}>공지</option>
          </select>
        </label>
        <label class="field span-2">
          <span>지점</span>
          <select name="branchId">
            ${state.branches.map((branch) => `<option value="${branch.id}" ${Number(page?.branchId) === Number(branch.id) ? "selected" : ""}>${branch.name}</option>`).join("")}
          </select>
        </label>
        <label class="field span-2">
          <span>대표 이미지 URL</span>
          <input name="imageUrl" value="${page?.imageUrl || ""}" placeholder="https:// 또는 /uploads/ 이미지 경로" />
        </label>
        <label class="field span-2">
          <span>본문</span>
          <textarea name="body">${page?.body || ""}</textarea>
        </label>
      </div>
      <button class="primary-button" type="submit"><i data-lucide="save"></i><span>저장</span></button>
    </form>
  `);

  modalBody.querySelector("[data-page-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    data.branchId = Number(data.branchId);
    try {
      if (page) {
        await api(`/pages/${page.id}`, { method: "PATCH", body: JSON.stringify(data) });
      } else {
        await api("/pages", { method: "POST", body: JSON.stringify(data) });
      }
      closeModal();
      await renderCurrentView();
    } catch (error) {
      alert(error.message);
    }
  });
};

const showBannerForm = (id = null) => {
  const banner = id ? state.cache.banners?.find((item) => Number(item.id) === Number(id)) : null;

  openModal(`
    <form data-banner-form>
      <div class="modal-title">
        <p class="eyebrow">Banner</p>
        <h2>${banner ? "배너 수정" : "배너 생성"}</h2>
      </div>
      <div class="form-grid">
        <label class="field">
          <span>제목</span>
          <input name="title" value="${banner?.title || ""}" required />
        </label>
        <label class="field">
          <span>위치</span>
          <select name="placement">
            <option value="home_hero" ${banner?.placement === "home_hero" ? "selected" : ""}>홈 히어로</option>
            <option value="package_top" ${banner?.placement === "package_top" ? "selected" : ""}>상품 상단</option>
            <option value="sidebar" ${banner?.placement === "sidebar" ? "selected" : ""}>사이드바</option>
          </select>
        </label>
        <label class="field span-2">
          <span>이미지 URL</span>
          <input name="imageUrl" value="${banner?.imageUrl || ""}" required />
        </label>
        <label class="field span-2">
          <span>링크 URL</span>
          <input name="linkUrl" value="${banner?.linkUrl || ""}" />
        </label>
      </div>
      <button class="primary-button" type="submit"><i data-lucide="save"></i><span>저장</span></button>
    </form>
  `);

  modalBody.querySelector("[data-banner-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      if (banner) {
        await api(`/banners/${banner.id}`, { method: "PATCH", body: JSON.stringify(data) });
      } else {
        await api("/banners", { method: "POST", body: JSON.stringify(data) });
      }
      closeModal();
      await renderCurrentView();
    } catch (error) {
      alert(error.message);
    }
  });
};

const showMediaForm = () => {
  openModal(`
    <form data-media-form>
      <div class="modal-title">
        <p class="eyebrow">Media</p>
        <h2>미디어 등록</h2>
      </div>
      <div class="form-grid">
        <label class="field span-2">
          <span>제목</span>
          <input name="title" required />
        </label>
        <label class="field span-2">
          <span>이미지 URL</span>
          <input name="url" />
        </label>
        <label class="upload-dropzone span-2" data-upload-dropzone="imageFile" data-empty-text="미디어 이미지를 선택하세요" data-hint="JPG, PNG, WEBP, GIF · 최대 5MB">
          <input class="upload-input" name="imageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" />
          <span class="upload-dropzone-icon"><i data-lucide="image-up"></i></span>
          <span class="upload-dropzone-copy">
            <strong>미디어 파일 선택</strong>
            <span data-upload-summary>미디어 이미지를 선택하세요</span>
            <small data-upload-selection>선택하면 파일명, 형식, 용량, 상태를 바로 확인할 수 있습니다.</small>
          </span>
          <span class="upload-dropzone-action">파일 선택</span>
        </label>
        <div class="upload-queue span-2" data-upload-queue></div>
      </div>
      <p class="form-message" data-media-upload-status>URL 입력 또는 파일 업로드 중 하나를 사용할 수 있습니다.</p>
      <button class="primary-button" type="submit"><i data-lucide="upload"></i><span>등록</span></button>
    </form>
  `);

  const form = modalBody.querySelector("[data-media-form]");
  const status = form.querySelector("[data-media-upload-status]");
  const uploadQueue = form.querySelector("[data-upload-queue]");
  const submitButton = form.querySelector('button[type="submit"]');
  let activeUpload = null;

  bindUploadDropzone(form, "imageFile", (files) => {
    if (files.length) {
      renderUploadQueue(uploadQueue, files);
      status.textContent = `${selectedFilesSummary(files)} · 등록하면 업로드가 시작됩니다.`;
    } else {
      uploadQueue.innerHTML = "";
      status.textContent = "URL 입력 또는 파일 업로드 중 하나를 사용할 수 있습니다.";
    }
  });

  uploadQueue.addEventListener("click", (event) => {
    const cancelButton = event.target.closest("[data-upload-cancel]");
    if (!cancelButton) return;
    activeUpload?.abort();
    removeFileFromInput(form.elements.imageFile, Number(cancelButton.dataset.uploadCancel));
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const file = form.elements.imageFile.files[0];

    try {
      if (file) {
        const validationError = validateImageFile(file);
        if (validationError) {
          renderUploadQueue(uploadQueue, [file]);
          updateUploadRow(uploadQueue, 0, { status: validationError, state: "error" });
          status.textContent = validationError;
          return;
        }

        submitButton.disabled = true;
        renderUploadQueue(uploadQueue, [file]);
        updateUploadRow(uploadQueue, 0, { progress: 1, status: "업로드 준비 중", state: "uploading" });
        status.textContent = "이미지를 업로드하는 중입니다.";

        activeUpload = createImageUploadTask(file, data.title || file.name, (progress) => {
          updateUploadRow(uploadQueue, 0, { progress, status: `${progress}% 업로드 중`, state: "uploading" });
        });
        await activeUpload.promise;
        updateUploadRow(uploadQueue, 0, { progress: 100, status: "업로드 완료", state: "success" });
      } else {
        if (!data.url) {
          status.textContent = "이미지 URL을 입력하거나 파일을 선택해주세요.";
          return;
        }
        submitButton.disabled = true;
        data.mimeType = "image/jpeg";
        data.sizeBytes = 180000;
        await api("/media", { method: "POST", body: JSON.stringify(data) });
      }
      closeModal();
      await renderCurrentView();
    } catch (error) {
      status.textContent = error.message;
      if (file) {
        updateUploadRow(uploadQueue, 0, { status: error.message, state: "error" });
      }
    } finally {
      activeUpload = null;
      submitButton.disabled = false;
    }
  });
};

const showCustomerForm = (id) => {
  const customer = state.cache.customers?.find((item) => Number(item.id) === Number(id));
  if (!customer) return;

  openModal(`
    <form data-customer-form>
      <div class="modal-title">
        <p class="eyebrow">Customer</p>
        <h2>고객 정보 수정</h2>
      </div>
      <div class="form-grid">
        <label class="field"><span>이름</span><input name="name" value="${customer.name}" required /></label>
        <label class="field"><span>연락처</span><input name="phone" value="${customer.phone}" required /></label>
        <label class="field span-2"><span>이메일</span><input name="email" value="${customer.email}" required /></label>
        <label class="field span-2">
          <span>지점</span>
          <select name="branchId">
            ${state.branches.map((branch) => `<option value="${branch.id}" ${Number(customer.branchId) === Number(branch.id) ? "selected" : ""}>${branch.name}</option>`).join("")}
          </select>
        </label>
      </div>
      <button class="primary-button" type="submit"><i data-lucide="save"></i><span>저장</span></button>
    </form>
  `);

  modalBody.querySelector("[data-customer-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    data.branchId = Number(data.branchId);
    try {
      await api(`/customers/${customer.id}`, { method: "PATCH", body: JSON.stringify(data) });
      closeModal();
      await renderCurrentView();
    } catch (error) {
      alert(error.message);
    }
  });
};

const showBookingDetail = async (id) => {
  const { booking } = await api(`/bookings/${id}`);
  openModal(`
    <div class="modal-content">
      <div class="modal-title">
        <p class="eyebrow">Booking detail</p>
        <h2>예약 #${booking.id}</h2>
      </div>
      <div class="timeline">
        <div class="timeline-item"><time>고객</time><p>${booking.customerName}</p></div>
        <div class="timeline-item"><time>상품</time><p>${booking.packageTitle}</p></div>
        <div class="timeline-item"><time>출발일</time><p>${booking.travelDate}</p></div>
        <div class="timeline-item"><time>금액</time><p>${formatCurrency(booking.amount)}</p></div>
        <div class="timeline-item"><time>상태</time><p>${statusLabels[booking.status] || booking.status}</p></div>
      </div>
    </div>
  `);
};

const showRoleForm = (id) => {
  const user = state.cache.users?.find((item) => Number(item.id) === Number(id));
  if (!user) return;
  const assigned = user.roles[0] || {};

  openModal(`
    <form data-role-form>
      <div class="modal-title">
        <p class="eyebrow">Role assignment</p>
        <h2>${user.name} 역할 변경</h2>
      </div>
      <div class="form-grid">
        <label class="field">
          <span>역할</span>
          <select name="roleCode">
            ${Object.entries(roleNames).map(([code, label]) => `<option value="${code}" ${assigned.code === code ? "selected" : ""}>${label}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span>지점</span>
          <select name="branchId">
            <option value="">전체</option>
            ${state.branches.map((branch) => `<option value="${branch.id}" ${Number(assigned.branchId) === Number(branch.id) ? "selected" : ""}>${branch.name}</option>`).join("")}
          </select>
        </label>
      </div>
      <button class="primary-button" type="submit"><i data-lucide="save"></i><span>저장</span></button>
    </form>
  `);

  modalBody.querySelector("[data-role-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    data.branchId = data.branchId ? Number(data.branchId) : null;

    try {
      await api(`/users/${user.id}/role`, {
        method: "PATCH",
        body: JSON.stringify(data),
      });
      closeModal();
      if (Number(user.id) === Number(state.user.id)) {
        const me = await api("/me");
        state.user = me.user;
        state.branches = me.branches;
        renderNavigation();
      }
      await renderCurrentView();
    } catch (error) {
      alert(error.message);
    }
  });
};

const showRolePermissionForm = async (id) => {
  const role = state.cache.roles?.find((item) => Number(item.id) === Number(id));
  if (!role) return;
  const { permissions } = await api("/permissions");
  const key = (permission) => `${permission.resource}.${permission.action}`;
  const assigned = new Map(role.permissions.map((permission) => [key(permission), permission.scope]));

  openModal(`
    <form data-role-permission-form>
      <div class="modal-title">
        <p class="eyebrow">RBAC</p>
        <h2>${role.name} 권한 편집</h2>
      </div>
      <div class="permission-editor">
        ${permissions
          .map((permission) => {
            const permissionKey = key(permission);
            const checked = assigned.has(permissionKey);
            const scope = assigned.get(permissionKey) || "all";
            return `
              <label class="permission-row">
                <input type="checkbox" name="permission" value="${permissionKey}" ${checked ? "checked" : ""} />
                <span>${permissionKey}</span>
                <select name="scope:${permissionKey}">
                  <option value="own" ${scope === "own" ? "selected" : ""}>own</option>
                  <option value="branch" ${scope === "branch" ? "selected" : ""}>branch</option>
                  <option value="all" ${scope === "all" ? "selected" : ""}>all</option>
                </select>
              </label>
            `;
          })
          .join("")}
      </div>
      <button class="primary-button" type="submit"><i data-lucide="save"></i><span>권한 저장</span></button>
    </form>
  `);

  modalBody.querySelector("[data-role-permission-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selected = form.getAll("permission").map((permissionKey) => {
      const [resource, ...actionParts] = permissionKey.split(".");
      const resourceParts = permissionKey.split(".");
      const action = resourceParts.pop();
      return {
        resource: resourceParts.join("."),
        action,
        scope: form.get(`scope:${permissionKey}`),
      };
    });

    try {
      await api(`/roles/${role.id}/permissions`, {
        method: "PATCH",
        body: JSON.stringify({ permissions: selected }),
      });
      closeModal();
      if (state.user.roles.some((item) => Number(item.id) === Number(role.id))) {
        const me = await api("/me");
        state.user = me.user;
        state.branches = me.branches;
      }
      await renderCurrentView();
    } catch (error) {
      alert(error.message);
    }
  });
};

const showInviteForm = () => {
  openModal(`
    <form data-invite-form>
      <div class="modal-title">
        <p class="eyebrow">Invite</p>
        <h2>관리자 초대</h2>
      </div>
      <div class="form-grid">
        <label class="field">
          <span>이름</span>
          <input name="name" required />
        </label>
        <label class="field">
          <span>이메일</span>
          <input name="email" type="email" required />
        </label>
        <label class="field">
          <span>역할</span>
          <select name="roleCode">
            ${Object.entries(roleNames).map(([code, label]) => `<option value="${code}">${label}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span>지점</span>
          <select name="branchId">
            <option value="">전체</option>
            ${state.branches.map((branch) => `<option value="${branch.id}">${branch.name}</option>`).join("")}
          </select>
        </label>
      </div>
      <button class="primary-button" type="submit"><i data-lucide="send"></i><span>초대</span></button>
      <p class="form-message">초대 시 임시 비밀번호가 1회 표시됩니다.</p>
    </form>
  `);

  modalBody.querySelector("[data-invite-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    data.branchId = data.branchId ? Number(data.branchId) : null;
    try {
      const payload = await api("/users/invite", { method: "POST", body: JSON.stringify(data) });
      closeModal();
      await renderCurrentView();
      alert(`임시 비밀번호: ${payload.temporaryPassword}`);
    } catch (error) {
      alert(error.message);
    }
  });
};

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "";
  const body = Object.fromEntries(new FormData(loginForm).entries());

  try {
    const payload = await api("/login", {
      method: "POST",
      body: JSON.stringify(body),
    });
    saveSession(payload);
    state.currentView = "dashboard";
    await renderShell();
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});

document.querySelectorAll("[data-demo-account]").forEach((button) => {
  button.addEventListener("click", () => {
    loginForm.elements.email.value = button.dataset.demoAccount;
    loginForm.elements.password.value = "";
    loginMessage.textContent = "";
  });
});

navHost.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-view]");
  if (!button) return;
  state.currentView = button.dataset.view;
  renderNavigation();
  await renderCurrentView();
});

viewHost.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;

  const action = target.dataset.action;
  const id = Number(target.dataset.id);

  try {
    if (action === "package-detail") await showPackageDetail(id);
    if (action === "package-create") showPackageForm();
    if (action === "package-edit") showPackageForm(id);
    if (action === "package-price") showPriceForm(id);
    if (action === "package-status") {
      await api(`/packages/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status: target.dataset.next }),
      });
      await renderCurrentView();
    }
    if (action === "package-delete") {
      await api(`/packages/${id}`, { method: "DELETE" });
      await renderCurrentView();
    }
    if (action === "page-create") showPageForm();
    if (action === "page-edit") showPageForm(id);
    if (action === "page-status") {
      await api(`/pages/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status: target.dataset.next }),
      });
      await renderCurrentView();
    }
    if (action === "page-delete") {
      await api(`/pages/${id}`, { method: "DELETE" });
      await renderCurrentView();
    }
    if (action === "banner-create") showBannerForm();
    if (action === "banner-edit") showBannerForm(id);
    if (action === "banner-status") {
      await api(`/banners/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status: target.dataset.next }),
      });
      await renderCurrentView();
    }
    if (action === "banner-delete") {
      await api(`/banners/${id}`, { method: "DELETE" });
      await renderCurrentView();
    }
    if (action === "media-upload") showMediaForm();
    if (action === "media-delete") {
      await api(`/media/${id}`, { method: "DELETE" });
      await renderCurrentView();
    }
    if (action === "booking-detail") await showBookingDetail(id);
    if (action === "booking-status") {
      await api(`/bookings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: target.dataset.next }),
      });
      await renderCurrentView();
    }
    if (action === "booking-export") {
      const exported = await api("/bookings/export", { method: "POST" });
      const blob = new Blob([exported.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = exported.filename;
      link.click();
      URL.revokeObjectURL(url);
      state.currentView = "audit";
      renderNavigation();
      await renderCurrentView();
    }
    if (action === "payment-refund") {
      await api(`/payments/${id}/refund`, { method: "POST" });
      await renderCurrentView();
    }
    if (action === "customer-edit") showCustomerForm(id);
    if (action === "user-role") showRoleForm(id);
    if (action === "user-disable") {
      await api(`/users/${id}/disable`, { method: "POST" });
      await renderCurrentView();
    }
    if (action === "user-invite") {
      showInviteForm();
    }
    if (action === "role-permissions") await showRolePermissionForm(id);
    if (action === "security-session-revoke") {
      await api(`/security/sessions/${id}/revoke`, { method: "POST" });
      await renderCurrentView();
    }
    if (action === "security-user-unlock") {
      await api(`/security/users/${id}/unlock`, { method: "POST" });
      await renderCurrentView();
    }
    if (action === "security-password-reset") {
      const payload = await api(`/security/users/${id}/reset-password`, { method: "POST" });
      await renderCurrentView();
      alert(`임시 비밀번호: ${payload.temporaryPassword}`);
    }
  } catch (error) {
    alert(error.message);
  }
});

viewHost.addEventListener("submit", async (event) => {
  const settingsForm = event.target.closest("[data-security-settings-form]");
  const passwordForm = event.target.closest("[data-password-form]");

  if (!settingsForm && !passwordForm) {
    return;
  }

  event.preventDefault();

  if (settingsForm) {
    const message = settingsForm.querySelector("[data-security-settings-message]");
    const form = new FormData(settingsForm);
    const payload = {
      sessionTimeoutMinutes: Number(form.get("sessionTimeoutMinutes")),
      loginMaxFailures: Number(form.get("loginMaxFailures")),
      lockoutMinutes: Number(form.get("lockoutMinutes")),
      passwordMinLength: Number(form.get("passwordMinLength")),
      ipAllowlist: form.get("ipAllowlist"),
      mfaRequired: form.has("mfaRequired"),
    };

    try {
      await api("/security/settings", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await renderCurrentView();
    } catch (error) {
      if (message) message.textContent = error.message;
    }
  }

  if (passwordForm) {
    const message = passwordForm.querySelector("[data-password-message]");
    const form = new FormData(passwordForm);
    const newPassword = String(form.get("newPassword") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");

    if (newPassword !== confirmPassword) {
      if (message) message.textContent = "새 비밀번호 확인이 일치하지 않습니다.";
      return;
    }

    try {
      await api("/me/password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: form.get("currentPassword"),
          newPassword,
        }),
      });
      state.user.passwordResetRequired = 0;
      passwordForm.reset();
      if (message) message.textContent = "비밀번호가 변경되었습니다.";
    } catch (error) {
      if (message) message.textContent = error.message;
    }
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await api("/logout", { method: "POST" });
  } catch {}
  clearSession();
});

menuToggle.addEventListener("click", () => {
  sidebar.classList.toggle("is-open");
});

modalClose.addEventListener("click", closeModal);

modal.addEventListener("click", (event) => {
  if (event.target === modal) {
    closeModal();
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.hidden) {
    closeModal();
  }
});

window.addEventListener("load", async () => {
  refreshIcons();
  if (!state.token) {
    loginScreen.hidden = false;
    adminShell.hidden = true;
    return;
  }

  try {
    const payload = await api("/me");
    state.user = payload.user;
    state.branches = payload.branches;
    await renderShell();
  } catch {
    clearSession();
  }
});
