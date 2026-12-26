/* Кабинет владельца: показатели, выручка, склад, заказы */
App.ready.then(async function () {
  if (!App.guard(["owner"])) return;
  const user = App.currentUser();
  document.getElementById("own-sub").textContent = user.name + ", кафе «Борщ и точка»";

  let stats, orders;
  try {
    [stats, orders] = await Promise.all([App.api("/owner/stats"), App.api("/orders?limit=8")]);
  } catch (e) {
    App.showError(document.querySelector("main .container"), e.message);
    return;
  }

  const k = stats.kpi;
  document.getElementById("own-kpis").innerHTML = [
    ["Выручка за неделю", App.money(k.weekRevenue)],
    ["Заказов сегодня", k.ordersToday],
    ["Средний чек", App.money(k.avgCheck)],
    ["Заканчиваются продукты", k.lowStock + " поз."]
  ].map((x) => '<div class="kpi"><span>' + x[0] + "</span><b>" + x[1] + "</b></div>").join("");

  const max = Math.max(1, ...stats.week);
  document.getElementById("own-bars").innerHTML = stats.week.map((v, i) =>
    '<div class="bar' + (i === stats.todayIdx ? " today" : "") + '"><b>' + Math.round(v / 1000) + ' т</b><i style="height:' + Math.round((v / max) * 82) + '%"></i><span>' + App.DAYS_SHORT[i] + "</span></div>").join("");

  document.getElementById("own-top").innerHTML = stats.top.map((t) => "<li><span>" + App.esc(t.name) + "</span><b>" + t.sold + " шт.</b></li>").join("");

  document.getElementById("own-stock").innerHTML = stats.stock.map((s) => {
    const pct = Math.min(100, Math.round((s.qty / (s.min * 2)) * 100));
    const low = s.qty < s.min;
    return '<li style="display:block"><div style="display:flex;justify-content:space-between"><span>' + App.esc(s.name) + "</span><b" + (low ? ' style="color:var(--bad)"' : "") + ">" + s.qty + " " + App.esc(s.unit) + (low ? " · мало" : "") + '</b></div><div class="meter' + (low ? " low" : "") + '"><i style="width:' + pct + '%"></i></div></li>';
  }).join("");

  const tbody = document.getElementById("own-orders");
  tbody.innerHTML = orders.orders.map((o) =>
    "<tr><td>" + o.id + "</td><td>" + App.fmtDate(o.created) + "</td><td>" + App.TYPES[o.type] + "</td><td>" + App.money(o.total) + "</td><td>" +
    '<select data-order="' + o.id + '" aria-label="Статус заказа ' + o.id + '">' + Object.keys(App.STATUSES).map((s) => '<option value="' + s + '"' + (s === o.status ? " selected" : "") + ">" + App.STATUSES[s] + "</option>").join("") + "</select></td></tr>").join("");

  tbody.addEventListener("change", async (e) => {
    try {
      await App.api("/orders/" + e.target.dataset.order + "/status", { method: "PATCH", body: { status: e.target.value } });
      App.toast("Статус заказа обновлён");
    } catch (err) {
      App.toast(err.message);
    }
  });
});
