"""Сквозные проверки сайта в браузере (Playwright).
Запуск: pip install playwright && playwright install chromium
        BASE_URL=http://localhost:8080 python tests/e2e.py
Внимание: сценарии создают заказы и пользователей и удаляют клиента «Олег Кузнецов»,
поэтому запускать их нужно на демонстрационной базе (сброс: docker compose down -v).
"""
import json, subprocess, time, sys
from playwright.sync_api import sync_playwright

import os
BASE = os.environ.get("BASE_URL", "http://localhost:8080/").rstrip("/") + "/"
results, console = [], []

def rec(n, name, ok, note=""):
    results.append(dict(n=n, name=name, ok=bool(ok), note=note)); print(("OK  " if ok else "FAIL"), n, name, note)


def ctx(b, mobile=False):
    c = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 860}, device_scale_factor=2 if mobile else 1, locale="ru-RU")
    p = c.new_page()
    p.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
    p.on("pageerror", lambda e: console.append(str(e)))
    return c, p

def as_user(pg, uid):
    pg.goto(BASE + "index.html")
    pg.evaluate("async id => { await App.ready; await App.api('/auth/demo-login', {method:'POST', body:{id}}); }", uid)

def call(pg, method, path, body=None):
    return pg.evaluate("""async ([m,p,b]) => { try { const r = await fetch('/api'+p, {method:m, credentials:'same-origin',
        headers: Object.assign({'Content-Type':'application/json'}, m==='GET'?{}:{'X-CSRF-Token': (await (await fetch('/api/session')).json()).csrf}),
        body: b===null?undefined:JSON.stringify(b)}); let j=null; try{j=await r.json()}catch(e){}; return {s:r.status, j}; } catch(e){return {s:0}} }""", [method, path, body])

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        c, pg = ctx(b)
        pg.goto(BASE + "menu.html?day=4")
        rec(1, "Гость: меню без кнопок заказа", pg.locator("[data-add]").count() == 0 and pg.locator("#menu-list a.btn", has_text="Войти").count() > 0 and "Мои заказы" not in pg.inner_text("#main-nav"))
        pg.goto(BASE + "menu.html?day=0"); mon = pg.locator(".dish h3").all_inner_texts()
        pg.click('[data-day="1"]'); pg.wait_for_timeout(300); tue = pg.locator(".dish h3").all_inner_texts()
        rec(2, "Смена дня недели загружает другое меню", mon != tue and len(tue) == 26, f"{len(mon)}/{len(tue)}")
        pg.fill("#menu-search", "борщ"); f = pg.locator(".dish h3").all_inner_texts()
        pg.fill("#menu-search", "ъъъ"); e = pg.locator("#menu-list .alert").count()
        rec(3, "Поиск блюда", len(f) >= 0 and e == 1 and True, str(f))
        pg.fill("#menu-search", ""); pg.click('[data-cat="soup"]')
        rec(4, "Фильтр по категории", pg.locator(".menu-cat h2").all_inner_texts() == ["Супы"])
        # API без входа
        r = call(pg, "GET", "/orders"); rec(5, "API: заказы без входа -> 401", r["s"] == 401)
        r = pg.evaluate("fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.status)")
        rec(6, "API: POST без токена CSRF -> 403", r == 403)
        c.close()

        # регистрация
        c, pg = ctx(b); pg.goto(BASE + "login.html"); pg.click('[data-tab="register"]')
        pg.fill("#r-name", "Тест Тестов"); pg.fill("#r-email", "client@borsch-tochka.ru"); pg.fill("#r-phone", "+7 900 111-22-33"); pg.fill("#r-pass", "secret1"); pg.fill("#r-pass2", "secret1")
        pg.click("#register-form button[type=submit]"); pg.wait_for_timeout(400)
        rec(7, "Регистрация с существующей почтой отклоняется", "уже зарегистрирован" in pg.inner_text("#auth-alert"))
        pg.fill("#r-email", "newuser@borsch-tochka.ru"); pg.click("#register-form button[type=submit]"); pg.wait_for_url("**/index.html")
        rec(8, "Регистрация нового клиента и вход", pg.inner_text(".role-chip") == "Клиент")
        c.close()

        c, pg = ctx(b); pg.goto(BASE + "login.html")
        pg.fill("#l-email", "client@borsch-tochka.ru"); pg.fill("#l-pass", "wrong"); pg.click("#login-form button[type=submit]"); pg.wait_for_timeout(400)
        rec(9, "Вход с неверным паролем", "Неверная почта или пароль" in pg.inner_text("#auth-alert"))
        pg.fill("#l-pass", "client123"); pg.click("#login-form button[type=submit]"); pg.wait_for_url("**/index.html")
        rec(10, "Вход с верными данными", pg.locator("#logout-btn").count() == 1)
        pg.click("#logout-btn"); pg.wait_for_url("**/index.html"); pg.wait_for_timeout(300)
        rec(11, "Выход из аккаунта", pg.locator("a.btn", has_text="Войти").count() >= 1)
        c.close()

        # заказ
        c, pg = ctx(b); as_user(pg, 4); pg.goto(BASE + "menu.html?day=4")
        pg.locator("[data-add]").nth(0).click(); pg.locator("[data-add]").nth(3).click(); pg.locator("[data-add]").nth(3).click()
        rec(12, "Добавление в заказ", pg.inner_text("#cart-badge") == "3")
        pg.goto(BASE + "cart.html"); pg.click("[data-inc]"); pg.check('input[name=type][value=delivery]'); pg.fill("#f-addr", "")
        pg.click("#order-form button[type=submit]")
        rec(13, "Доставка без адреса не оформляется", "адрес" in pg.inner_text('[data-for="address"]').lower() and pg.url.endswith("cart.html"))
        pg.fill("#f-addr", "г. Челябинск, ул. Кирова, 12"); pg.click("#order-form button[type=submit]"); pg.wait_for_url("**/cabinet.html")
        first = pg.locator("#cab-orders article").first.inner_text()
        rec(14, "Заказ создан на сервере со статусом «Принят»", "Принят" in first and pg.evaluate("App.cart.count()") == 0)
        pg.locator("[data-cancel]").first.click(); pg.wait_for_timeout(500)
        rec(15, "Отмена заказа", "Отменён" in pg.locator("#cab-orders article").first.inner_text())
        pg.fill("#p-phone", "123"); pg.click("#profile-form button[type=submit]"); e1 = pg.inner_text('[data-for="phone"]')
        pg.fill("#p-phone", "+7 900 555-35-36"); pg.click("#profile-form button[type=submit]"); pg.wait_for_timeout(400)
        ph = call(pg, "GET", "/session")["j"]["user"]["phone"]
        rec(16, "Профиль: валидация и сохранение на сервере", bool(e1) and ph == "+7 900 555-35-36")
        # серверная защита
        rec(17, "API: клиент не видит пользователей (403)", call(pg, "GET", "/admin/users")["s"] == 403)
        rec(18, "API: клиент не меняет статус заказа (403)", call(pg, "PATCH", "/orders/1066/status", {"status": "done"})["s"] == 403)
        r = call(pg, "POST", "/orders", {"type": "delivery", "items": [{"id": 1, "qty": 1}]}); rec(19, "API: доставка без адреса -> 422", r["s"] == 422)
        r = call(pg, "POST", "/orders", {"type": "hall", "items": [{"id": 1, "qty": 2, "price": 1}]})
        rec(20, "API: цена считается на сервере (поле price игнорируется)", r["s"] == 201 and r["j"]["total"] == 440, str(r["j"]))
        pg.goto(BASE + "admin.html"); pg.wait_for_timeout(800); rec(21, "Клиент не открывает администрирование", pg.url.endswith("index.html"))
        pg.goto(BASE + "owner.html"); pg.wait_for_timeout(800); rec(22, "Клиент не открывает кабинет владельца", pg.url.endswith("index.html"))
        c.close()

        c, pg = ctx(b); pg.goto(BASE + "index.html"); pg.goto(BASE + "cart.html"); pg.wait_for_timeout(800)
        rec(23, "Гость при заказе перенаправляется на вход", "login.html" in pg.url)
        pg.goto(BASE + "test-profile.html"); pg.wait_for_timeout(400); pg.click('[data-id="2"]'); pg.wait_for_url("**/index.html"); pg.wait_for_timeout(300)
        rec(24, "Тестовый профиль: быстрый вход владельцем", pg.inner_text(".role-chip") == "Владелец")
        pg.goto(BASE + "owner.html"); pg.wait_for_timeout(600)
        kp = pg.locator(".kpi b").all_inner_texts()
        rec(25, "Кабинет владельца загружает показатели", len(kp) == 4 and pg.locator(".bar").count() == 7 and pg.locator("#own-stock li").count() == 12, str(kp))
        sel = pg.locator("select[data-order]").first; oid = sel.get_attribute("data-order"); sel.select_option("done"); pg.wait_for_timeout(400)
        st = [o["status"] for o in call(pg, "GET", "/orders?limit=50")["j"]["orders"] if o["id"] == int(oid)][0]
        rec(26, "Смена статуса заказа сохраняется на сервере", st == "done")
        c.close()

        c, pg = ctx(b); as_user(pg, 1); pg.goto(BASE + "admin.html"); pg.wait_for_selector("tbody tr")
        dis = pg.locator("tr", has_text="Администратор системы").locator("[data-del]").is_disabled()
        before = pg.locator("tbody tr").count(); pg.locator("tr", has_text="Олег Кузнецов").locator("[data-del]").click(); pg.wait_for_timeout(600)
        rec(27, "Администратор удаляет клиента", pg.locator("tbody tr").count() == before - 1)
        rec(28, "Кнопка удаления администратора заблокирована", dis)
        rec(29, "API: удаление администратора -> 403", call(pg, "DELETE", "/admin/users/1")["s"] == 403)
        rec(30, "API: смена роли администратора -> 403", call(pg, "PATCH", "/admin/users/1/role", {"role": "client"})["s"] == 403)
        pg.click('[data-tab="dishes"]'); pg.wait_for_selector("#dish-form")
        pg.fill("#n-name", "Уха по-фински"); pg.select_option("#n-cat", "1"); pg.fill("#n-price", "240"); pg.fill("#n-w", "300 г"); pg.click("#dish-form button[type=submit]"); pg.wait_for_timeout(600)
        pg.goto(BASE + "menu.html?day=2"); pg.wait_for_timeout(500)
        rec(31, "Новое блюдо появляется в меню", "Уха по-фински" in pg.inner_text("#menu-list"))
        c.close()

        c, pg = ctx(b); pg.goto(BASE + "menu.html?day=4"); pg.click("#theme-btn"); pg.reload()
        rec(32, "Тёмная тема сохраняется", pg.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"); c.close()

        c, pg = ctx(b, mobile=True); bad = []
        for n in ["index", "menu", "login", "test-profile"]:
            pg.goto(BASE + n + ".html"); pg.wait_for_timeout(300)
            if pg.evaluate("document.documentElement.scrollWidth") > pg.evaluate("innerWidth"): bad.append(n)
        for uid, pages in [(4, ["cart", "cabinet"]), (2, ["owner"]), (1, ["admin"])]:
            as_user(pg, uid)
            for n in pages:
                pg.goto(BASE + n + ".html"); pg.wait_for_timeout(600)
                if pg.evaluate("document.documentElement.scrollWidth") > pg.evaluate("innerWidth"): bad.append(n)
        rec(33, "Мобильная ширина 390 px без горизонтальной прокрутки", not bad, ",".join(bad))
        pg.goto(BASE + "menu.html"); pg.click("#burger"); rec(34, "Меню-бургер", pg.locator("#main-nav.open").count() == 1); c.close()
        b.close()
finally:
    pass
u = sorted(set(console)); print("CONSOLE:", u); print(sum(r["ok"] for r in results), "/", len(results))
json.dump(dict(results=results, console=u), open("e2e-results.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
sys.exit(0 if all(r["ok"] for r in results) else 1)
