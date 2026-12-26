/* Оформление заказа (доступно клиенту) */
App.ready.then(function () {
  if (!App.guard(["client"])) return;
  const user = App.currentUser();
  const form = document.getElementById("order-form");
  const alertBox = document.getElementById("cart-alert");
  const rerender = () => { App.updateBadge(); renderList(); renderTotals(); };

  // Слоты времени каждые 15 минут, начиная с ближайшего
  (function slots() {
    const sel = document.getElementById("f-time");
    const now = new Date();
    now.setMinutes(Math.ceil((now.getMinutes() + 20) / 15) * 15, 0, 0);
    let html = "<option>Как можно скорее</option>";
    for (let i = 0; i < 8; i++) {
      const t = new Date(now.getTime() + i * 15 * 60000);
      html += "<option>" + t.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) + "</option>";
    }
    sel.innerHTML = html;
  })();

  form.name.value = user.name;
  form.phone.value = user.phone;
  form.address.value = user.address || "";

  function renderList() {
    const items = App.cart.items();
    const box = document.getElementById("cart-list");
    if (!items.length) {
      box.innerHTML = '<p class="muted">В заказе пока ничего нет.</p><a class="btn" href="menu.html">Перейти к меню</a>';
      return;
    }
    box.innerHTML = items.map((i) =>
      '<div class="cart-row"><div><b>' + App.esc(i.name) + '</b><div class="muted small">' + App.esc(i.weight) + " · " + App.money(i.price) + "</div></div>" +
      '<div class="qty"><button type="button" data-dec="' + i.id + '" aria-label="Меньше">−</button><span>' + i.qty + '</span><button type="button" data-inc="' + i.id + '" aria-label="Больше">+</button></div>' +
      '<span class="price">' + App.money(i.price * i.qty) + '</span><button class="btn danger sm" type="button" data-del="' + i.id + '">Убрать</button></div>'
    ).join("");
  }

  const type = () => form.type.value;
  function renderTotals() {
    const sum = App.cart.total();
    const disc = type() === "takeaway" ? Math.round(sum * 0.05) : 0;
    const fee = type() === "delivery" && sum > 0 && sum < 1500 ? 150 : 0;
    document.getElementById("addr-field").hidden = type() !== "delivery";
    document.getElementById("totals").innerHTML =
      '<div class="total-line"><span>Блюда</span><span>' + App.money(sum) + "</span></div>" +
      (disc ? '<div class="total-line"><span>Скидка за самовывоз 5%</span><span>−' + App.money(disc) + "</span></div>" : "") +
      (fee ? '<div class="total-line"><span>Доставка</span><span>' + App.money(fee) + "</span></div>" : "") +
      '<div class="total-line big"><span>Итого</span><span>' + App.money(sum - disc + fee) + "</span></div>";
  }

  document.getElementById("cart-list").addEventListener("click", (e) => {
    const t = e.target;
    const row = (id) => App.cart.items().find((i) => i.id === id);
    if (t.dataset.inc) App.cart.setQty(+t.dataset.inc, row(+t.dataset.inc).qty + 1);
    if (t.dataset.dec) App.cart.setQty(+t.dataset.dec, row(+t.dataset.dec).qty - 1);
    if (t.dataset.del) App.cart.setQty(+t.dataset.del, 0);
    rerender();
  });
  form.addEventListener("change", renderTotals);

  const setErr = (name, msg) => { form.querySelector('[data-for="' + name + '"]').textContent = msg || ""; };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertBox.innerHTML = "";
    ["name", "phone", "address"].forEach((n) => setErr(n, ""));
    if (!App.cart.items().length) { alertBox.innerHTML = '<div class="alert err">Заказ пуст. Добавьте блюда из меню.</div>'; return; }
    let ok = true;
    if (form.name.value.trim().length < 2) { setErr("name", "Укажите имя"); ok = false; }
    if (!/^\+?[0-9\s()-]{10,18}$/.test(form.phone.value.trim())) { setErr("phone", "Введите телефон в формате +7 900 000-00-00"); ok = false; }
    if (type() === "delivery" && form.address.value.trim().length < 6) { setErr("address", "Укажите адрес доставки"); ok = false; }
    if (!ok) return;

    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const res = await App.api("/orders", {
        method: "POST",
        body: {
          type: type(),
          items: App.cart.items().map((i) => ({ id: i.id, qty: i.qty })),
          name: form.name.value.trim(), phone: form.phone.value.trim(),
          address: form.address.value.trim(), note: form.note.value.trim(),
          time: form.time.selectedOptions[0].textContent, pay: form.pay.value
        }
      });
      App.cart.clear();
      sessionStorage.setItem("bt_flash", "Заказ №" + res.order_id + " принят. Мы начнём готовить его в ближайшее время.");
      location.href = "cabinet.html";
    } catch (err) {
      alertBox.innerHTML = '<div class="alert err">' + App.esc(err.message) + "</div>";
      btn.disabled = false;
    }
  });

  rerender();
});
