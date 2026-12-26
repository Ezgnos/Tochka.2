/* Меню по дням недели: вкладки, категории, поиск, добавление в заказ */
App.ready.then(function () {
  const params = new URLSearchParams(location.search);
  const today = App.todayIndex();
  let day = params.has("day") ? Math.min(6, Math.max(0, +params.get("day") || 0)) : today;
  let cat = params.get("cat") || "all";
  let query = "";
  let data = { categories: [], dishes: [] };
  const cache = {};

  const role = App.roleOf();
  const monday = new Date();
  monday.setDate(monday.getDate() - today);
  const TAGS = { hit: "Хит", fresh: "Новинка", lenten: "Постное" };

  function renderTabs() {
    document.getElementById("day-tabs").innerHTML = App.DAYS.map((name, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const sub = i === today ? "сегодня" : d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
      return '<button class="day-tab' + (i === day ? " active" : "") + '" role="tab" aria-selected="' + (i === day) + '" data-day="' + i + '">' + App.DAYS_SHORT[i] + "<small>" + sub + "</small></button>";
    }).join("");
  }

  function renderChips() {
    const all = [{ code: "all", name: "Всё" }].concat(data.categories);
    document.getElementById("cat-chips").innerHTML = all.map((c) => '<button class="chip' + (c.code === cat ? " active" : "") + '" type="button" data-cat="' + c.code + '">' + App.esc(c.name) + "</button>").join("");
  }

  const tagsFor = (d) => d.tags.map((t) => '<span class="tag">' + (TAGS[t] || App.esc(t)) + "</span>").join("");

  function action(d) {
    if (role === "client") return '<button class="btn sm" type="button" data-add="' + d.id + '">В заказ</button>';
    if (role === "guest") return '<a class="btn ghost sm" href="login.html?next=menu.html">Войти</a>';
    return "";
  }

  function renderList() {
    const q = query.trim().toLowerCase();
    const items = data.dishes.filter((d) => (cat === "all" || d.cat === cat) && (!q || d.name.toLowerCase().includes(q)));
    document.getElementById("menu-count").textContent = App.DAYS[day] + ": " + items.length + " блюд";
    const html = data.categories.map((c) => {
      const list = items.filter((d) => d.cat === c.code);
      if (!list.length) return "";
      return '<section class="menu-cat"><h2>' + App.esc(c.name) + '</h2><div class="dish-grid">' + list.map((d) =>
        '<article class="dish"><div class="dish-pic">' + App.icon(d.cat) + '</div><div class="dish-body">' +
        "<div>" + tagsFor(d) + "</div><h3>" + App.esc(d.name) + '</h3><div class="dish-meta">' + App.esc(d.desc) + " · " + App.esc(d.weight) + "</div>" +
        '<div class="dish-foot"><span class="price">' + App.money(d.price) + "</span>" + action(d) + "</div></div></article>").join("") + "</div></section>";
    }).join("");
    document.getElementById("menu-list").innerHTML = html || '<div class="alert">Ничего не найдено. Измените запрос или категорию.</div>';
  }

  async function loadDay() {
    try {
      if (!cache[day]) cache[day] = await App.api("/menu?day=" + (day + 1));
      data = cache[day];
      renderChips();
      renderList();
    } catch (e) {
      App.showError(document.getElementById("menu-list"), e.message);
    }
  }

  document.getElementById("day-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-day]");
    if (b) { day = +b.dataset.day; renderTabs(); loadDay(); }
  });
  document.getElementById("cat-chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (b) { cat = b.dataset.cat; renderChips(); renderList(); }
  });
  document.getElementById("menu-search").addEventListener("input", (e) => { query = e.target.value; renderList(); });
  document.getElementById("menu-list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (!b) return;
    const dish = data.dishes.find((d) => d.id === +b.dataset.add);
    App.cart.add(dish);
    App.updateBadge();
    App.toast("Добавлено в заказ: " + dish.name);
  });

  renderTabs();
  loadDay();
});
