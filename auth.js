/* Вход и регистрация */
App.ready.then(function () {
  const loginForm = document.getElementById("login-form");
  const regForm = document.getElementById("register-form");
  const alertBox = document.getElementById("auth-alert");

  if (App.currentUser()) { location.replace("index.html"); return; }
  if (!App.isDemo()) document.getElementById("demo-hint").remove();
  if (new URLSearchParams(location.search).has("next")) alertBox.innerHTML = '<div class="alert">Для этого раздела нужно войти в аккаунт.</div>';

  const setErr = (f, name, msg) => { f.querySelector('[data-for="' + name + '"]').textContent = msg || ""; };
  const clear = (f) => f.querySelectorAll(".error-text").forEach((e) => (e.textContent = ""));
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

  document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
    loginForm.hidden = tab.dataset.tab !== "login";
    regForm.hidden = tab.dataset.tab !== "register";
    alertBox.innerHTML = "";
  }));

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(loginForm);
    alertBox.innerHTML = "";
    let ok = true;
    if (!emailOk(loginForm.email.value)) { setErr(loginForm, "email", "Введите корректную почту"); ok = false; }
    if (!loginForm.password.value) { setErr(loginForm, "password", "Введите пароль"); ok = false; }
    if (!ok) return;
    try {
      await App.api("/auth/login", { method: "POST", body: { email: loginForm.email.value, password: loginForm.password.value } });
      location.href = "index.html";
    } catch (err) {
      alertBox.innerHTML = '<div class="alert err">' + App.esc(err.message) + "</div>";
    }
  });

  regForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(regForm);
    alertBox.innerHTML = "";
    let ok = true;
    if (regForm.name.value.trim().length < 2) { setErr(regForm, "name", "Укажите имя и фамилию"); ok = false; }
    if (!emailOk(regForm.email.value)) { setErr(regForm, "email", "Введите корректную почту"); ok = false; }
    if (!/^\+?[0-9\s()-]{10,18}$/.test(regForm.phone.value.trim())) { setErr(regForm, "phone", "Введите телефон полностью"); ok = false; }
    if (regForm.password.value.length < 6) { setErr(regForm, "password", "Минимум 6 символов"); ok = false; }
    if (regForm.password2.value !== regForm.password.value) { setErr(regForm, "password2", "Пароли не совпадают"); ok = false; }
    if (!ok) return;
    try {
      await App.api("/auth/register", { method: "POST", body: { name: regForm.name.value, email: regForm.email.value, phone: regForm.phone.value, password: regForm.password.value } });
      location.href = "index.html";
    } catch (err) {
      alertBox.innerHTML = '<div class="alert err">' + App.esc(err.message) + "</div>";
    }
  });
});
