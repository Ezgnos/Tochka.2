/* Главная: блок «Сегодня в меню» */
App.ready.then(async function () {
  const day = App.todayIndex();
  document.getElementById("today-date").textContent = App.DAYS[day] + ", " + new Date().toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  const list = document.getElementById("today-list");
  try {
    const data = await App.api("/menu?day=" + (day + 1));
    const rows = ["soup", "hot", "salad", "bake", "drink"].map((c) => data.dishes.find((d) => d.cat === c)).filter(Boolean);
    list.innerHTML = rows.map((d) => "<li><span>" + App.esc(d.name) + "</span><b>" + App.money(d.price) + "</b></li>").join("");
  } catch (e) {
    list.innerHTML = "<li><span>Меню временно недоступно</span></li>";
  }
});
