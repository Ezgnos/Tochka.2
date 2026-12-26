<?php
declare(strict_types=1);

// Сессии, роли и защита от подделки запросов (CSRF)
final class Auth
{
    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        session_name('bt_sid');
        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => '/',
            'httponly' => true,
            'samesite' => 'Lax',
            'secure'   => self::isHttps(),
        ]);
        session_start();
        if (empty($_SESSION['csrf'])) {
            $_SESSION['csrf'] = bin2hex(random_bytes(32));
        }
    }

    private static function isHttps(): bool
    {
        return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    }

    // Все изменяющие запросы должны содержать токен из /api/session
    public static function checkCsrf(): void
    {
        $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($sent) || !hash_equals($_SESSION['csrf'], $sent)) {
            Http::fail('Сессия устарела. Обновите страницу', 403);
        }
    }

    public static function csrf(): string
    {
        return $_SESSION['csrf'];
    }

    public static function user(): ?array
    {
        $id = $_SESSION['user_id'] ?? null;
        if (!$id) {
            return null;
        }
        $st = Db::pdo()->prepare(
            'SELECT u.id, u.full_name, u.email, u.phone, u.address, r.code AS role
               FROM users u JOIN roles r ON r.id = u.role_id
              WHERE u.id = :id AND u.is_active'
        );
        $st->execute(['id' => $id]);
        $row = $st->fetch();
        if (!$row) {
            unset($_SESSION['user_id']);
            return null;
        }
        return self::present($row);
    }

    public static function present(array $row): array
    {
        return [
            'id'      => (int)$row['id'],
            'name'    => $row['full_name'],
            'email'   => $row['email'],
            'phone'   => $row['phone'],
            'address' => $row['address'] ?? '',
            'role'    => $row['role'],
        ];
    }

    public static function login(int $userId): void
    {
        session_regenerate_id(true);
        $_SESSION['user_id'] = $userId;
        unset($_SESSION['fails'], $_SESSION['lock_until']);
    }

    public static function logout(): void
    {
        $_SESSION = [];
        session_regenerate_id(true);
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }

    // Проверка роли на сервере: клиентские проверки носят только вспомогательный характер
    public static function requireRole(array $roles): array
    {
        $user = self::user();
        if ($user === null) {
            Http::fail('Требуется вход в систему', 401);
        }
        if (!in_array($user['role'], $roles, true)) {
            Http::fail('Недостаточно прав', 403);
        }
        return $user;
    }
}
