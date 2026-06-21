const header = document.querySelector("[data-header]");
const nav = document.querySelector("[data-nav]");
const navToggle = document.querySelector("[data-nav-toggle]");
const filterButtons = document.querySelectorAll("[data-filter]");
const destinationCards = document.querySelectorAll("[data-category]");
const dayTabs = document.querySelectorAll("[data-day]");
const itinerary = document.querySelector("[data-itinerary]");
const destinationGrid = document.querySelector(".destination-grid");
const packageGrid = document.querySelector(".package-grid");
const journalList = document.querySelector(".journal-list");
const plannerMediaImage = document.querySelector(".planner-media img");
const plannerTitle = document.querySelector("#plans-title");
const plannerDescription = document.querySelector(".planner-content > p:not(.eyebrow)");
const dayTabsHost = document.querySelector(".day-tabs");
const searchForm = document.querySelector("[data-search-form]");
const searchResult = document.querySelector("[data-search-result]");
const newsletter = document.querySelector("[data-newsletter]");
const loginOpenButtons = document.querySelectorAll("[data-login-open]");
const loginLabels = document.querySelectorAll("[data-login-label]");
const authModal = document.querySelector("[data-auth-modal]");
const loginCloseButton = document.querySelector("[data-login-close]");
const loginCloseLinks = document.querySelectorAll("[data-login-close-link]");
const loginForm = document.querySelector("[data-login-form]");
const loginMessage = document.querySelector("[data-login-message]");
const signedOutView = document.querySelector("[data-auth-signed-out]");
const signedInView = document.querySelector("[data-auth-signed-in]");
const accountName = document.querySelector("[data-account-name]");
const logoutButton = document.querySelector("[data-logout]");

const AUTH_STORAGE_KEY = "yeojeong-auth-user";
let currentUser = null;
let activeElementBeforeModal = null;

let plans = {
  1: [
    ["15:00", "피라 체크인", "칼데라 전망 숙소에서 짐을 풀고 첫 산책을 시작합니다."],
    ["18:20", "이아 석양", "혼잡한 전망대 대신 골목 안쪽 테라스를 예약합니다."],
    ["20:30", "해산물 디너", "현지 와인과 함께 느긋한 첫 저녁을 보냅니다."],
  ],
  2: [
    ["09:30", "화산섬 보트", "네아 카메니와 온천 포인트를 여유 있게 둘러봅니다."],
    ["14:00", "피르고스 마을", "조용한 골목과 전망 카페를 중심으로 산책합니다."],
    ["19:00", "와이너리 테이스팅", "아시르티코 품종과 해 질 녘 포도밭 전망을 즐깁니다."],
  ],
  3: [
    ["08:40", "페리사 해변", "검은 모래 해변에서 늦은 아침을 보냅니다."],
    ["12:30", "로컬 타베르나", "해산물과 그릭 샐러드로 가벼운 점심을 예약합니다."],
    ["16:00", "공항 이동", "비행 시간에 맞춰 전용 차량으로 이동합니다."],
  ],
};

const setHeaderState = () => {
  header.classList.toggle("is-scrolled", window.scrollY > 16);
};

const refreshIcons = () => {
  if (window.lucide) {
    window.lucide.createIcons();
  }
};

const htmlEscapes = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => htmlEscapes[char]);

const formatCurrency = (value) => `₩${Number(value || 0).toLocaleString("ko-KR")}`;

const fallbackImage =
  "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=900&q=85";

const imageUrl = (value) => String(value || "").trim() || fallbackImage;

const closeMobileNav = () => {
  nav?.classList.remove("is-open");
  header?.classList.remove("is-open");
  navToggle?.setAttribute("aria-expanded", "false");
};

const renderItinerary = (day) => {
  if (!itinerary || !plans[day]) {
    return;
  }

  itinerary.innerHTML = plans[day]
    .map(
      ([time, title, description]) => `
        <article class="itinerary-item">
          <time>${time}</time>
          <div>
            <h3>${title}</h3>
            <p>${description}</p>
          </div>
        </article>
      `
    )
    .join("");
};

const bindDestinationFilters = () => {
  const buttons = document.querySelectorAll("[data-filter]");
  const cards = document.querySelectorAll("[data-category]");

  buttons.forEach((button) => {
    button.onclick = () => {
      const filter = button.dataset.filter;

      buttons.forEach((item) => item.classList.toggle("is-active", item === button));
      cards.forEach((card) => {
        card.classList.toggle("is-hidden", filter !== "all" && card.dataset.category !== filter);
      });
    };
  });
};

const bindDayTabs = () => {
  document.querySelectorAll("[data-day]").forEach((tab) => {
    tab.onclick = () => {
      document.querySelectorAll("[data-day]").forEach((item) => {
        const isActive = item === tab;
        item.classList.toggle("is-active", isActive);
        item.setAttribute("aria-selected", String(isActive));
      });

      renderItinerary(tab.dataset.day);
    };
  });
};

const bindSaveButtons = () => {
  document.querySelectorAll("[data-save]").forEach((button) => {
    button.onclick = () => {
      const isSaved = button.classList.toggle("is-saved");
      button.setAttribute("aria-pressed", String(isSaved));
    };
  });
};

const renderDestinations = (destinations = []) => {
  if (!destinationGrid || !destinations.length) return;

  destinationGrid.innerHTML = destinations
    .map(
      (destination) => `
        <article class="destination-card" data-category="city">
          <img src="${escapeHtml(imageUrl(destination.imageUrl))}" alt="${escapeHtml(destination.title)}" />
          <div class="card-body">
            <div>
              <p class="card-kicker">${escapeHtml(destination.branchName || "Destination")}</p>
              <h3>${escapeHtml(destination.title)}</h3>
            </div>
            <p>${escapeHtml(destination.body || "관리자 CMS에서 등록한 여행지 콘텐츠입니다.")}</p>
            <span class="price">여행지 가이드</span>
          </div>
        </article>
      `
    )
    .join("");

  bindDestinationFilters();
};

const renderPlanner = (planner) => {
  if (!planner || !planner.itinerary?.length) return;

  plans = planner.itinerary.reduce((items, step, index) => {
    items[index + 1] = [[`DAY ${index + 1}`, step, planner.description || `${planner.title} 추천 일정입니다.`]];
    return items;
  }, {});

  if (plannerMediaImage) {
    plannerMediaImage.src = imageUrl(planner.imageUrl);
    plannerMediaImage.alt = planner.title;
  }

  if (plannerTitle) {
    plannerTitle.textContent = `${planner.title} 추천 일정`;
  }

  if (plannerDescription) {
    plannerDescription.textContent = planner.description || "관리자가 등록한 대표 패키지의 추천 일정을 확인하세요.";
  }

  if (dayTabsHost) {
    dayTabsHost.innerHTML = planner.itinerary
      .map(
        (_, index) => `
          <button class="day-tab ${index === 0 ? "is-active" : ""}" type="button" role="tab" aria-selected="${index === 0}" data-day="${index + 1}">
            ${index + 1}일차
          </button>
        `
      )
      .join("");
  }

  bindDayTabs();
  renderItinerary("1");
};

const renderPackages = (packages = []) => {
  if (!packageGrid || !packages.length) return;

  packageGrid.innerHTML = packages
    .map((item) => {
      const days = item.itinerary?.length ? `${item.itinerary.length}일 추천` : "맞춤 일정";
      return `
        <article class="package-card">
          <div class="package-top">
            <i data-lucide="map"></i>
            <span>${escapeHtml(item.region || "Package")}</span>
          </div>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.description || "관리자가 등록한 여행 패키지입니다.")}</p>
          <div class="package-meta">
            <span>${escapeHtml(days)}</span>
            <strong>${formatCurrency(item.price)}</strong>
          </div>
          <button class="icon-button" type="button" aria-label="${escapeHtml(item.title)} 패키지 저장" data-save>
            <i data-lucide="heart"></i>
          </button>
        </article>
      `;
    })
    .join("");

  bindSaveButtons();
};

const renderGuides = (guides = []) => {
  if (!journalList || !guides.length) return;

  journalList.innerHTML = guides
    .map(
      (guide, index) => `
        <a href="#booking">
          <span>${String(index + 1).padStart(2, "0")}</span>
          <strong>${escapeHtml(guide.title)}</strong>
          <i data-lucide="arrow-up-right"></i>
        </a>
      `
    )
    .join("");
};

const loadPublicContent = async () => {
  try {
    const response = await fetch("/api/public/home", { headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const data = await response.json();

    renderDestinations(data.destinations);
    renderPlanner(data.planner);
    renderPackages(data.packages);
    renderGuides(data.guides);
    refreshIcons();
  } catch {
    // Keep static fallback content if the local CMS API is unavailable.
  }
};

const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
  } catch {
    return null;
  }
};

const storeUser = (user, shouldRemember) => {
  try {
    if (shouldRemember) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // The current browser may block localStorage on local files.
  }
};

const setAuthState = (user) => {
  currentUser = user;
  const label = user ? "내 계정" : "로그인";

  loginLabels.forEach((item) => {
    item.textContent = label;
  });

  if (signedOutView && signedInView) {
    signedOutView.hidden = Boolean(user);
    signedInView.hidden = !user;
  }

  if (accountName) {
    accountName.textContent = user?.name || "여행자";
  }
};

const setLoginMessage = (message, isSuccess = false) => {
  if (!loginMessage) {
    return;
  }

  loginMessage.textContent = message;
  loginMessage.classList.toggle("is-success", isSuccess);
};

const openAuthModal = () => {
  if (!authModal) {
    return;
  }

  activeElementBeforeModal = document.activeElement;
  authModal.hidden = false;
  document.body.classList.add("modal-open");
  closeMobileNav();

  requestAnimationFrame(() => {
    const focusTarget = currentUser ? logoutButton : loginForm?.elements.email;
    focusTarget?.focus();
  });
};

const closeAuthModal = () => {
  if (!authModal) {
    return;
  }

  authModal.hidden = true;
  document.body.classList.remove("modal-open");
  setLoginMessage("");
  activeElementBeforeModal?.focus?.();
};

window.addEventListener("scroll", setHeaderState);
setHeaderState();

navToggle?.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("is-open");
  header.classList.toggle("is-open", isOpen);
  navToggle.setAttribute("aria-expanded", String(isOpen));
});

nav?.addEventListener("click", (event) => {
  if (event.target.closest("a") || event.target.closest("[data-login-open]")) {
    closeMobileNav();
  }
});

loginOpenButtons.forEach((button) => {
  button.addEventListener("click", openAuthModal);
});

loginCloseButton?.addEventListener("click", closeAuthModal);

loginCloseLinks.forEach((link) => {
  link.addEventListener("click", closeAuthModal);
});

authModal?.addEventListener("click", (event) => {
  if (event.target === authModal) {
    closeAuthModal();
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && authModal && !authModal.hidden) {
    closeAuthModal();
  }
});

loginForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  const data = new FormData(loginForm);
  const email = data.get("email")?.toString().trim() || "";
  const password = data.get("password")?.toString() || "";
  const shouldRemember = data.get("remember") === "on";
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(email)) {
    setLoginMessage("올바른 이메일 주소를 입력해주세요.");
    loginForm.elements.email.focus();
    return;
  }

  if (password.length < 6) {
    setLoginMessage("비밀번호는 6자 이상 입력해주세요.");
    loginForm.elements.password.focus();
    return;
  }

  const user = {
    email,
    name: email.split("@")[0],
  };

  storeUser(user, shouldRemember);
  setAuthState(user);
  setLoginMessage("로그인되었습니다.", true);
  loginForm.reset();
});

logoutButton?.addEventListener("click", () => {
  storeUser(null, false);
  setAuthState(null);
  setLoginMessage("로그아웃되었습니다.", true);
  requestAnimationFrame(() => loginForm?.elements.email?.focus());
});

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const filter = button.dataset.filter;

    filterButtons.forEach((item) => item.classList.toggle("is-active", item === button));
    destinationCards.forEach((card) => {
      card.classList.toggle("is-hidden", filter !== "all" && card.dataset.category !== filter);
    });
  });
});

dayTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    dayTabs.forEach((item) => {
      const isActive = item === tab;
      item.classList.toggle("is-active", isActive);
      item.setAttribute("aria-selected", String(isActive));
    });

    renderItinerary(tab.dataset.day);
  });
});

searchForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(searchForm);
  const destination = data.get("destination")?.toString().trim() || "선택한 지역";
  const travelers = data.get("travelers");
  const styleLabels = {
    relax: "휴식",
    food: "미식",
    culture: "문화",
    nature: "자연",
  };
  const style = styleLabels[data.get("style")] || "맞춤";

  searchResult.textContent = `${destination} ${travelers}명 ${style} 여행으로 상담 가능한 일정 6개를 찾았습니다.`;
});

document.querySelectorAll("[data-save]").forEach((button) => {
  button.addEventListener("click", () => {
    const isSaved = button.classList.toggle("is-saved");
    button.setAttribute("aria-pressed", String(isSaved));
  });
});

newsletter?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = newsletter.querySelector("input");
  input.value = "";
  input.placeholder = "신청이 완료되었습니다";
});

window.addEventListener("load", async () => {
  setAuthState(getStoredUser());
  bindDestinationFilters();
  bindDayTabs();
  bindSaveButtons();
  await loadPublicContent();
  refreshIcons();
});
