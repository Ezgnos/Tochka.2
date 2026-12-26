/* Администрирование: пользователи, заказы, блюда */
App.ready.then(function () {
  if (!App.guard(["admin"])) return;
  const me = App.currentUser();
  const body = document.getElementById("admin-body");
  let tab = new URLSearchParams(location.search).get("tab") || "users";
  const stClass = { new: "st-new", cooking: "st-cooking", ready: "st-ready", done: "st-done", cancel: "st-cancel" };
  let categories = [];

  // В интерфейсе нельзя удалить администратора и самого себя; то же правило проверяет сервер
  const canDelete = (u) => u.role !== "admin" && u.id !== me.id;

  async function usersView() {
    const { users } = await App.api("/admin/users");
    return '<div id="adm-msg"></div><div class="table-wrap"><table><thead><tr><th>Пользователь</th><th>Почта</th><th>Телефон</th><th>Роль</th><th></th></tr></thead><tbody>' +
      users.map((u) =>
        "<tr><td><b>" + App.esc(u.name) + "</b></td><td>" + App.esc(u.email) + "</td><td>" + App.esc(u.phone) + "</td><td>" +
        (u.role === "admin" ? '<span class="role-chip">Администратор</span>' : '<select data-role="' + u.id + '" aria-label="Роль пользователя"><option value="client"' + (u.role === "client" ? " selected" : "") + '>Клиент</option><option value="owner"' + (u.role === "owner" ? " selected" : "") + ">Владелец</option></select>") +
        '</td><td><button class="btn danger sm" type="button" data-del="' + u.id + '"' + (canDelete(u) ? "" : ' disabled title="Нельзя удалить пользователя своего звания"') + ">Удалить</button></td></tr>").join("") +
      '</tbody></table></div><p class="hint">Администратор в системе один. Пользователя своего звания удалить нельзя.</p>';
  }

  async function ordersView() {
    const { orders } = await App.api("/orders?limit=100");
    return '<div class="table-wrap"><table><thead><tr><th>№</th><th>Клиент</th><th>Время</th><th>Тип</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>' +
      orders.map((o) => "<tr><td>" + o.id + "</td><td>" + App.esc(o.user) + "</td><td>" + App.fmtDate(o.created) + "</td><td>" + App.TYPES[o.type] + "</td><td>" + App.money(o.total) + '</td><td><span class="status ' + stClass[o.status] + '">' + App.STATUSES[o.status] + "</span></td></tr>").join("") + "</tbody></table></div>";
  }

  async function dishesView() {
    const [{ dishes }, menu] = await Promise.all([App.api("/admin/dishes"), App.api("/menu?day=1")]);
    categories = menu.categories;
    return '<form class="card" id="dish-form" novalidate style="margin-bottom:16px"><h2 style="font-size:20px">Добавить блюдо</h2><div class="form-row"><div class="field"><label for="n-name">Название</label><input id="n-name" name="name"><div class="error-text" data-for="name"></div></div>' +
      '<div class="field"><label for="n-cat">Категория</label><select id="n-cat" name="cat">' + categories.map((c) => '<option value="' + c.id + '">' + App.esc(c.name) + "</option>").join("") + "</select></div></div>" +
      '<div class="form-row"><div class="field"><label for="n-price">Цена, ₽</label><input id="n-price" name="price" type="number" min="1"><div class="error-text" data-for="price"></div></div><div class="field"><label for="n-w">Выход</label><input id="n-w" name="weight" placeholder="например, 200 г"></div></div><button class="btn" type="submit">Добавить</button></form>' +
      '<div class="table-wrap"><table><thead><tr><th>Блюдо</th><th>Категория</th><th>Выход</th><th>Цена</th><th>В продаже</th></tr></thead><tbody>' +
      dishes.map((d) => "<tr><td>" + App.esc(d.name) + "</td><td>" + App.esc(d.category) + "</td><td>" + App.esc(d.weight) + "</td><td>" + App.money(d.price) + '</td><td><input type="checkbox" style="width:22px;min-height:22px" data-active="' + d.id + '"' + (d.active ? " checked" : "") + ' aria-label="В продаже: ' + App.esc(d.name) + '"></td></tr>').join("") + "</tbody></table></div>";
  }

  async function render() {
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    try {
      body.innerHTML = tab === "users" ? await usersView() : tab === "orders" ? await ordersView() : await dishesView();
    } catch (e) {
      App.showError(body, e.message);
    }
  }

  document.querySelector(".side-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; render(); } });

  body.addEventListener("click", async (e) => {
    const id = e.target.dataset.del;
    if (!id) return;
    try {
      await App.api("/admin/users/" + id, { method: "DELETE" });
      App.toast("Пользователь удалён");
      render();
    } catch (err) {
      const box = document.getElementById("adm-msg");
      if (box) box.innerHTML = '<div class="alert err">' + App.esc(err.message) + "</div>";
    }
  });

  body.addEventListener("change", async (e) => {
    try {
      if (e.target.dataset.role) {
        await App.api("/admin/users/" + e.target.dataset.role + "/role", { method: "PATCH", body: { role: e.target.value } });
        App.toast("Роль изменена");
      }
      if (e.target.dataset.active) {
        await App.api("/admin/dishes/" + e.target.dataset.active, { method: "PATCH", body: { active: e.target.checked } });
        App.toast(e.target.checked ? "Блюдо в продаже" : "Блюдо снято с продажи");
      }
    } catch (err) {
      App.toast(err.message);
      render();
    }
  });

  body.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const err = (n, m) => (f.querySelector('[data-for="' + n + '"]').textContent = m || "");
    err("name"); err("price");
    let ok = true;
    if (f.name.value.trim().length < 3) { err("name", "Название не короче 3 символов"); ok = false; }
    if (!(+f.price.value > 0)) { err("price", "Укажите цену больше нуля"); ok = false; }
    if (!ok) return;
    try {
      await App.api("/admin/dishes", { method: "POST", body: { name: f.name.value, category_id: +f.cat.value, price: +f.price.value, weight: f.weight.value } });
      App.toast("Блюдо добавлено");
      render();
    } catch (e2) {
      App.toast(e2.message);
    }
  });
  render();
});
