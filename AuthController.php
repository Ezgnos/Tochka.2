<?php
declare(strict_types=1);

final class AuthController
{
    private const PHONE_RE = '/^\+?[0-9\s()-]{10,18}$/';
    private const DEMO_EMAILS = [
        'client@borsch-tochka.ru', 'owner1@borsch-tochka.ru', 'owner2@borsch-tochka.ru', 'admin@borsch-tochka.ru',
    ];

    private static function demoEnabled(): bool
    {
        return env('APP_DEMO', '0') === '1';
    }

    // Текущий пользователь и токен защиты от CSRF
    public static function session(array $p = []): void
    {
        Http::json(['user' => Auth::user(), 'csrf' => Auth::csrf(), 'demo' => self::demoEnabled()]);
    }

    public static function login(array $p = []): void
    {
        $in = Http::body();
        if (($_SESSION['lock_until'] ?? 0) > time()) {
            Http::fail('Слишком много попыток входа. Подождите минуту', 429);
        }
        $email = mb_strtolower(Http::str($in, 'email', 120));
        $password = is_string($in['password'] ?? null) ? $in['password'] : '';

        $st = Db::pdo()->prepare('SELECT id, password_hash FROM users WHERE lower(email) = :e AND is_active');
        $st->execute(['e' => $email]);
        $row = $st->fetch();

        if (!$row || !password_verify($password, $row['password_hash'])) {
            $_SESSION['fails'] = ($_SESSION['fails'] ?? 0) + 1;
            if ($_SESSION['fails'] >= 5) {
                $_SESSION['lock_until'] = time() + 60;
                $_SESSION['fails'] = 0;
            }
            Http::fail('Неверная почта или пароль', 401);
        }
        Auth::login((int)$row['id']);
        Http::json(['user' => Auth::user()]);
    }

    public static function register(array $p = []): void
    {
        $in = Http::body();
        $name = Http::str($in, 'name', 120);
        $email = mb_strtolower(Http::str($in, 'email', 120));
        $phone = Http::str($in, 'phone', 20);
        $password = is_string($in['password'] ?? null) ? $in['password'] : '';

        if (mb_strlen($name) < 2) {
            Http::fail('Укажите имя и фамилию', 422);
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Http::fail('Введите корректную почту', 422);
        }
        if (!preg_match(self::PHONE_RE, $phone)) {
            Http::fail('Введите телефон полностью', 422);
        }
        if (strlen($password) < 6 || strlen($password) > 72) {
            Http::fail('Пароль должен быть от 6 до 72 символов', 422);
        }

        $st = Db::pdo()->prepare(
            "INSERT INTO users (role_id, full_name, email, phone, password_hash)
             VALUES ((SELECT id FROM roles WHERE code = 'client'), :n, :e, :p, :h)
             ON CONFLICT (email) DO NOTHING RETURNING id"
        );
        $st->execute(['n' => $name, 'e' => $email, 'p' => $phone, 'h' => password_hash($password, PASSWORD_DEFAULT)]);
        $id = $st->fetchColumn();
        if ($id === false) {
            Http::fail('Пользователь с такой почтой уже зарегистрирован', 409);
        }
        Auth::login((int)$id);
        Http::json(['user' => Auth::user()], 201);
    }

    public static function logout(array $p = []): void
    {
        Auth::logout();
        Http::json(['ok' => true]);
    }

    public static function updateProfile(array $p = []): void
    {
        $user = Auth::requireRole(['client', 'owner', 'admin']);
        $in = Http::body();
        $name = Http::str($in, 'name', 120);
        $phone = Http::str($in, 'phone', 20);
        $address = Http::str($in, 'address', 255);
        if (mb_strlen($name) < 2) {
            Http::fail('Укажите имя', 422);
        }
        if (!preg_match(self::PHONE_RE, $phone)) {
            Http::fail('Введите телефон полностью', 422);
        }
        $st = Db::pdo()->prepare('UPDATE users SET full_name = :n, phone = :p, address = :a WHERE id = :id');
        $st->execute(['n' => $name, 'p' => $phone, 'a' => $address !== '' ? $address : null, 'id' => $user['id']]);
        Http::json(['user' => Auth::user()]);
    }

    // Список учётных записей для страницы «Тестовый профиль»
    private static function demoAccountsList(): array
    {
        $in = implode(',', array_fill(0, count(self::DEMO_EMAILS), '?'));
        $st = Db::pdo()->prepare(
            "SELECT u.id, u.full_name AS name, u.email, r.code AS role
               FROM users u JOIN roles r ON r.id = u.role_id
              WHERE u.email IN ($in)
              ORDER BY CASE r.code WHEN 'client' THEN 1 WHEN 'owner' THEN 2 ELSE 3 END, u.id"
        );
        $st->execute(self::DEMO_EMAILS);
        return array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name'], 'email' => $r['email'], 'role' => $r['role']], $st->fetchAll());
    }

    public static function demoAccounts(array $p = []): void
    {
        if (!self::demoEnabled()) {
            Http::fail('Тестовый профиль отключён', 404);
        }
        Http::json(['accounts' => self::demoAccountsList()]);
    }

    public static function demoLogin(array $p = []): void
    {
        if (!self::demoEnabled()) {
            Http::fail('Тестовый профиль отключён', 404);
        }
        $id = (int)(Http::body()['id'] ?? 0);
        $allowed = array_column(self::demoAccountsList(), 'id');
        if (!in_array($id, $allowed, true)) {
            Http::fail('Учётная запись недоступна', 403);
        }
        Auth::login($id);
        Http::json(['user' => Auth::user()]);
    }
}
