/* Общая логика сайта: обмен с сервером, роли, шапка и подвал, тема, корзина */
(function () {
  const KEY = { cart: "bt_cart", theme: "bt_theme" };
  const ROLES = { guest: "Гость", client: "Клиент", owner: "Владелец", admin: "Администратор" };
  const STATUSES = { new: "Принят", cooking: "Готовится", ready: "Готов к выдаче", done: "Выдан", cancel: "Отменён" };
  const TYPES = { hall: "В зале", takeaway: "С собой", delivery: "Доставка" };
  const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
  const DAYS_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

  let state = { user: null, csrf: "", demo: false, offline: false };

  class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }

  // Запрос к серверу; изменяющие запросы подписываются токеном CSRF
  async function api(path, opts = {}) {
    const method = opts.method || "GET";
    const init = { method, credentials: "same-origin", headers: { Accept: "application/json" } };
    if (method !== "GET") {
      init.headers["Content-Type"] = "application/json";
      init.headers["X-CSRF-Token"] = state.csrf;
    }
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    let res;
    try {
      res = await fetch("/api" + path, init);
    } catch (e) {
      throw new ApiError("Нет связи с сервером. Проверьте подключение", 0);
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* пустой ответ */ }
    if (!res.ok) throw new ApiError((data && data.error) || "Ошибка сервера", res.status);
    return data;
  }

  const load = (k, def) => { try { const r = localStorage.getItem(k); return r === null ? def : JSON.parse(r); } catch (e) { return def; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* хранилище недоступно */ } };

  const money = (n) => Math.round(n).toLocaleString("ru-RU") + " ₽";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (iso) => {
    const d = new Date(iso);
    return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  };
  const todayIndex = () => (new Date().getDay() + 6) % 7;

  const currentUser = () => state.user;
  const roleOf = () => (state.user ? state.user.role : "guest");

  // Ограничение доступа к странице по роли (окончательная проверка всегда выполняется на сервере)
  function guard(roles) {
    const role = roleOf();
    if (roles.includes(role)) return true;
    const next = location.pathname.split("/").pop();
    location.replace(role === "guest" ? "login.html?next=" + encodeURIComponent(next) : "index.html");
    return false;
  }

  async function logout() {
    try { await api("/auth/logout", { method: "POST" }); } catch (e) { /* сессия уже завершена */ }
    location.href = "index.html";
  }

  // Корзина хранится в браузере; цены при оформлении заказа пересчитывает сервер
  const cart = {
    items: () => load(KEY.cart, []),
    count: () => cart.items().reduce((s, i) => s + i.qty, 0),
    add(dish) {
      const list = cart.items();
      const row = list.find((i) => i.id === dish.id);
      if (row) row.qty += 1; else list.push({ id: dish.id, name: dish.name, price: dish.price, weight: dish.weight || "", qty: 1 });
      save(KEY.cart, list);
    },
    setQty(id, qty) {
      let list = cart.items();
      list = qty <= 0 ? list.filter((i) => i.id !== id) : list.map((i) => (i.id === id ? { ...i, qty } : i));
      save(KEY.cart, list);
    },
    clear: () => save(KEY.cart, []),
    total: () => cart.items().reduce((s, i) => s + i.price * i.qty, 0)
  };

  // Тема оформления
  function applyTheme() { document.documentElement.setAttribute("data-theme", load(KEY.theme, "light")); }
  function toggleTheme() { save(KEY.theme, load(KEY.theme, "light") === "light" ? "dark" : "light"); applyTheme(); }

  // Пиктограммы категорий блюд
  const ICONS = {
    soup: '<path d="M8 30h48a24 22 0 0 1-48 0z"/><path d="M24 22c-3-4 3-6 0-10M34 22c-3-4 3-6 0-10M44 22c-3-4 3-6 0-10"/>',
    hot: '<circle cx="32" cy="32" r="14"/><circle cx="32" cy="32" r="8"/><path d="M8 10v14a4 4 0 0 0 8 0V10M12 10v44M56 10c-6 4-7 14-5 24h5M56 10v44"/>',
    side: '<path d="M8 48c6-24 42-24 48 0z"/><path d="M24 36h.1M34 32h.1M42 38h.1M30 42h.1"/>',
    salad: '<path d="M8 34h48a24 20 0 0 1-48 0z"/><path d="M18 34c0-10 8-14 14-20 6 6 14 10 14 20"/>',
    bake: '<path d="M8 42c0-17 10-26 24-26s24 9 24 26z"/><path d="M8 42h48v6H8z"/><path d="M22 28l4 4M34 24l4 4"/>',
    drink: '<path d="M12 22h32v16a16 16 0 0 1-32 0z"/><path d="M44 26h4a6 6 0 0 1 0 12h-4"/><path d="M22 14c-2-3 2-4 0-8M32 14c-2-3 2-4 0-8"/>',
    dessert: '<path d="M6 46l52-16v20H6z"/><path d="M6 46l52-16"/><path d="M32 34v-8M32 20v-2"/>'
  };
  const icon = (cat) => '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[cat] || "") + "</svg>";

  function navFor(role) {
    const base = [{ k: "home", t: "Главная", h: "index.html" }, { k: "menu", t: "Меню", h: "menu.html" }];
    if (role === "client") base.push({ k: "cabinet", t: "Мои заказы", h: "cabinet.html" });
    if (role === "owner") base.push({ k: "owner", t: "Кабинет владельца", h: "owner.html" });
    if (role === "admin") base.push({ k: "admin", t: "Администрирование", h: "admin.html" });
    base.push({ k: "contacts", t: "Контакты", h: "index.html#contacts" });
    return base;
  }

  function renderHeader() {
    const host = document.getElementById("site-header");
    if (!host) return;
    const active = document.body.dataset.page;
    const u = state.user;
    const role = roleOf();
    let links = navFor(role).map((l) => '<a href="' + l.h + '"' + (l.k === active ? ' class="active" aria-current="page"' : "") + ">" + l.t + "</a>").join("");
    if (u) links += '<a href="#" id="logout-nav" class="nav-logout">Выйти</a>';
    const cartLink = role === "client" ? '<a class="btn ghost sm cart-link" href="cart.html">Заказ<span class="badge" id="cart-badge">' + cart.count() + "</span></a>" : "";
    const account = u
      ? '<span class="role-chip">' + ROLES[u.role] + '</span><button class="btn ghost sm" id="logout-btn" type="button">Выйти</button>'
      : '<a class="btn sm" href="login.html">Войти</a>';
    host.innerHTML =
      '<div class="container header-bar">' +
      '<a class="logo" href="index.html"><span class="logo-mark">Б</span><span class="logo-text">Борщ и точка</span></a>' +
      '<nav class="nav" id="main-nav" aria-label="Основное меню">' + links + "</nav>" +
      '<div class="header-tools">' + cartLink + account +
      '<button class="icon-btn" id="theme-btn" type="button" aria-label="Сменить тему оформления" title="Сменить тему"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg></button>' +
      '<button class="icon-btn burger" id="burger" type="button" aria-label="Открыть меню" aria-expanded="false"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' +
      "</div></div>";

    document.getElementById("theme-btn").addEventListener("click", toggleTheme);
    const burger = document.getElementById("burger");
    burger.addEventListener("click", () => {
      const open = document.getElementById("main-nav").classList.toggle("open");
      burger.setAttribute("aria-expanded", String(open));
    });
    const doOut = (e) => { e.preventDefault(); logout(); };
    ["logout-btn", "logout-nav"].forEach((id) => { const el = document.getElementById(id); if (el) el.addEventListener("click", doOut); });
  }

  function renderFooter() {
    const host = document.getElementById("site-footer");
    if (!host) return;
    host.innerHTML =
      '<div class="container"><div class="footer-grid">' +
      '<div><a class="logo" href="index.html"><span class="logo-mark">Б</span><span class="logo-text">Борщ и точка</span></a>' +
      '<p class="muted" style="margin-top:12px">Домашняя кухня каждый день. Меню меняется по дням недели, заказ можно оформить заранее и забрать без очереди.</p></div>' +
      '<div><h4>Разделы</h4><ul><li><a href="index.html">Главная</a></li><li><a href="menu.html">Меню на неделю</a></li><li><a href="login.html">Вход и регистрация</a></li>' + (state.demo ? '<li><a href="test-profile.html">Тестовый профиль</a></li>' : "") + "</ul></div>" +
      '<div><h4>Информация</h4><ul><li><a href="index.html#how">Как сделать заказ</a></li><li><a href="index.html#delivery">Доставка и оплата</a></li><li><a href="index.html#contacts">Контакты</a></li><li>Пн–Пт: 8:00–21:00</li><li>Сб–Вс: 10:00–22:00</li></ul></div>' +
      '<div><h4>Связь</h4><ul><li><a href="tel:88005553535">8-800-555-35-35</a></li><li><a href="mailto:vkusno@borsch-tochka.ru">vkusno@borsch-tochka.ru</a></li><li>г. Челябинск, пр. Ленина, 35</li><li class="muted small">Звонок по России бесплатный</li></ul></div>' +
      '</div><div class="footer-bottom"><span>© 2026 «Борщ и точка». Все права защищены.</span><span>Доставка по Челябинску от 40 минут</span></div></div>';
  }

  function toast(text) {
    const old = document.querySelector(".toast");
    if (old) old.remove();
    const el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  const updateBadge = () => { const b = document.getElementById("cart-badge"); if (b) b.textContent = cart.count(); };

  // Сообщение об ошибке на странице
  function showError(el, message) {
    if (el) el.innerHTML = '<div class="alert err">' + esc(message) + "</div>";
  }

  applyTheme();

  // Готовность: загружено состояние сессии и построены шапка и подвал
  const ready = new Promise((resolve) => {
    const start = async () => {
      try {
        const s = await api("/session");
        state = { user: s.user, csrf: s.csrf, demo: !!s.demo, offline: false };
      } catch (e) {
        state.offline = true;
      }
      renderHeader();
      renderFooter();
      if (state.offline) {
        const main = document.querySelector("main");
        if (main) main.insertAdjacentHTML("afterbegin", '<div class="container" style="padding-top:16px"><div class="alert err">Сервер недоступен. Попробуйте обновить страницу позже.</div></div>');
      }
      resolve();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  });

  window.App = {
    ready, api, ApiError, ROLES, STATUSES, TYPES, DAYS, DAYS_SHORT,
    money, esc, fmtDate, todayIndex, currentUser, roleOf, guard, logout, cart, icon, toast, updateBadge, showError,
    isDemo: () => state.demo
  };
})();
