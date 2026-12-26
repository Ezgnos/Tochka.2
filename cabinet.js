/* Личный кабинет клиента: история заказов и личные данные */
App.ready.then(function () {
  if (!App.guard(["client"])) return;
  const user = App.currentUser();
  document.getElementById("cab-title").textContent = "Здравствуйте, " + user.name.split(" ")[0];
  document.getElementById("cab-sub").textContent = "Заказы и личные данные";

  const flash = sessionStorage.getItem("bt_flash");
  if (flash) {
    sessionStorage.removeItem("bt_flash");
    document.getElementById("cab-title").insertAdjacentHTML("beforebegin", '<div class="alert okk">' + App.esc(flash) + "</div>");
  }

  const stClass = { new: "st-new", cooking: "st-cooking", ready: "st-ready", done: "st-done", cancel: "st-cancel" };
  const box = document.getElementById("cab-orders");
  let orders = [];

  function render() {
    if (!orders.length) { box.innerHTML = '<div class="card"><p class="muted">Заказов пока нет.</p><a class="btn" href="menu.html">Выбрать блюда</a></div>'; return; }
    box.innerHTML = orders.map((o) =>
      '<article class="card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
      "<b>Заказ №" + o.id + '</b><span class="status ' + stClass[o.status] + '">' + App.STATUSES[o.status] + "</span></div>" +
      '<p class="muted small" style="margin:4px 0 8px">' + App.fmtDate(o.created) + " · " + App.TYPES[o.type] + "</p>" +
      '<ul class="list-plain">' + o.items.map((i) => "<li><span>" + App.esc(i.name) + " × " + i.qty + "</span><span>" + App.money(i.price * i.qty) + "</span></li>").join("") + "</ul>" +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap"><b>Итого: ' + App.money(o.total) + "</b><span>" +
      '<button class="btn ghost sm" type="button" data-repeat="' + o.id + '">Повторить</button> ' +
      (o.status === "new" ? '<button class="btn danger sm" type="button" data-cancel="' + o.id + '">Отменить</button>' : "") + "</span></div></article>"
    ).join("");
  }

  async function loadOrders() {
    try {
      orders = (await App.api("/orders/my")).orders;
      render();
    } catch (e) {
      App.showError(box, e.message);
    }
  }

  box.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.dataset.repeat) {
      const o = orders.find((x) => x.id === +t.dataset.repeat);
      o.items.forEach((i) => { for (let k = 0; k < i.qty; k++) App.cart.add({ id: i.dish_id, name: i.name, price: i.price, weight: "" }); });
      location.href = "cart.html";
    }
    if (t.dataset.cancel) {
      try {
        await App.api("/orders/" + t.dataset.cancel + "/cancel", { method: "POST" });
        App.toast("Заказ отменён");
      } catch (err) {
        App.toast(err.message);
      }
      loadOrders();
    }
  });

  const form = document.getElementById("profile-form");
  form.name.value = user.name; form.email.value = user.email; form.phone.value = user.phone; form.address.value = user.address || "";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (n, m) => (form.querySelector('[data-for="' + n + '"]').textContent = m || "");
    err("name"); err("phone");
    let ok = true;
    if (form.name.value.trim().length < 2) { err("name", "Укажите имя"); ok = false; }
    if (!/^\+?[0-9\s()-]{10,18}$/.test(form.phone.value.trim())) { err("phone", "Введите телефон полностью"); ok = false; }
    if (!ok) return;
    try {
      await App.api("/profile", { method: "PATCH", body: { name: form.name.value, phone: form.phone.value, address: form.address.value } });
      App.toast("Данные сохранены");
    } catch (e2) {
      App.toast(e2.message);
    }
  });
  loadOrders();
});
