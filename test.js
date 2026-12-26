/* Тестовый профиль: описание ролей и быстрый вход (только если включён режим демонстрации) */
App.ready.then(async function () {
  const box = document.getElementById("role-cards");
  const INFO = {
    guest: ["Смотреть меню на любой день недели", "Искать блюда и фильтровать по категориям", "Читать контакты, условия доставки и оплаты", "Заказы недоступны: нужен вход"],
    client: ["Всё, что доступно гостю", "Оформлять заказы: в зале, с собой, доставка", "Следить за статусом заказов", "Повторять прошлые заказы, хранить адрес"],
    owner: ["Видеть выручку, средний чек и популярные блюда", "Контролировать остатки на складе", "Менять статусы заказов", "Владельцев может быть несколько"],
    admin: ["Управлять пользователями и ролями", "Видеть все заказы и менять их статусы", "Включать и отключать блюда, добавлять позиции", "Администратор в системе один"]
  };
  let accounts;
  try {
    accounts = (await App.api("/demo/accounts")).accounts;
  } catch (e) {
    box.innerHTML = '<div class="alert err" style="grid-column:1/-1">Тестовый профиль отключён на этом сервере.</div>';
    return;
  }
  const cards = [{ role: "guest", name: "Гость", sub: "Без входа" }].concat(accounts.map((a) => ({ role: a.role, name: a.name, sub: a.email, id: a.id })));
  box.innerHTML = cards.map((c) =>
    '<div class="card role-card"><div class="head"><h3>' + App.ROLES[c.role] + '</h3><span class="role-chip">' + App.esc(c.sub) + "</span></div>" +
    "<p><b>" + App.esc(c.name) + "</b></p><ul>" + INFO[c.role].map((t) => "<li>" + t + "</li>").join("") + "</ul>" +
    '<button class="btn" type="button" data-role="' + c.role + '"' + (c.id ? ' data-id="' + c.id + '"' : "") + ">" + (c.id ? "Войти как " + App.ROLES[c.role].toLowerCase() : "Смотреть как гость") + "</button></div>"
  ).join("");

  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-role]");
    if (!b) return;
    try {
      if (b.dataset.id) await App.api("/auth/demo-login", { method: "POST", body: { id: +b.dataset.id } });
      else if (App.currentUser()) await App.api("/auth/logout", { method: "POST" });
      location.href = "index.html";
    } catch (err) {
      App.toast(err.message);
    }
  });
});
