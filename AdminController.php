<?php
declare(strict_types=1);

final class AdminController
{
    public static function users(array $p = []): void
    {
        Auth::requireRole(['admin']);
        $rows = Db::pdo()->query(
            "SELECT u.id, u.full_name AS name, u.email, u.phone, r.code AS role
               FROM users u JOIN roles r ON r.id = u.role_id
              ORDER BY CASE r.code WHEN 'admin' THEN 1 WHEN 'owner' THEN 2 ELSE 3 END, u.id"
        )->fetchAll();
        Http::json(['users' => array_map(fn($r) => [
            'id' => (int)$r['id'], 'name' => $r['name'], 'email' => $r['email'], 'phone' => $r['phone'], 'role' => $r['role'],
        ], $rows)]);
    }

    // Загрузка пользователя, над которым выполняется действие; проверка правил званий
    private static function target(array $p, array $me): array
    {
        $st = Db::pdo()->prepare('SELECT u.id, r.code AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = :id');
        $st->execute(['id' => (int)$p['id']]);
        $row = $st->fetch();
        if (!$row) {
            Http::fail('Пользователь не найден', 404);
        }
        if ($row['role'] === 'admin' || (int)$row['id'] === $me['id']) {
            Http::fail('Нельзя изменить или удалить пользователя своего звания', 403);
        }
        return $row;
    }

    public static function setRole(array $p): void
    {
        $me = Auth::requireRole(['admin']);
        $target = self::target($p, $me);
        $role = Http::str(Http::body(), 'role', 10);
        if (!in_array($role, ['client', 'owner'], true)) {
            Http::fail('Допустимые роли: клиент или владелец', 422);
        }
        $pdo = Db::pdo();
        $pdo->beginTransaction();
        $pdo->prepare('UPDATE users SET role_id = (SELECT id FROM roles WHERE code = :r) WHERE id = :id')
            ->execute(['r' => $role, 'id' => (int)$target['id']]);
        if ($role === 'owner') {
            $pdo->prepare('INSERT INTO establishment_owners (establishment_id, user_id) VALUES (1, :id) ON CONFLICT DO NOTHING')
                ->execute(['id' => (int)$target['id']]);
        } else {
            $pdo->prepare('DELETE FROM establishment_owners WHERE user_id = :id')->execute(['id' => (int)$target['id']]);
        }
        $pdo->commit();
        Http::json(['ok' => true]);
    }

    public static function deleteUser(array $p): void
    {
        $me = Auth::requireRole(['admin']);
        $target = self::target($p, $me);
        Db::pdo()->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => (int)$target['id']]);
        Http::json(['ok' => true]);
    }

    public static function dishes(array $p = []): void
    {
        Auth::requireRole(['admin']);
        $rows = Db::pdo()->query(
            'SELECT d.id, d.name, c.name AS category, d.weight, d.price, d.is_active
               FROM dishes d JOIN dish_categories c ON c.id = d.category_id
              ORDER BY c.sort_order, d.id'
        )->fetchAll();
        Http::json(['dishes' => array_map(fn($r) => [
            'id' => (int)$r['id'], 'name' => $r['name'], 'category' => $r['category'],
            'weight' => $r['weight'] ?? '', 'price' => (float)$r['price'], 'active' => in_array($r['is_active'], [true, 't', 'true', 1, '1'], true),
        ], $rows)]);
    }

    // Новое блюдо сразу включается в меню на все дни недели
    public static function addDish(array $p = []): void
    {
        Auth::requireRole(['admin']);
        $in = Http::body();
        $name = Http::str($in, 'name', 120);
        $weight = Http::str($in, 'weight', 20);
        $category = (int)($in['category_id'] ?? 0);
        $price = (float)($in['price'] ?? 0);
        if (mb_strlen($name) < 3) {
            Http::fail('Название не короче 3 символов', 422);
        }
        if ($price <= 0 || $price > 100000) {
            Http::fail('Укажите цену больше нуля', 422);
        }
        $pdo = Db::pdo();
        $cat = $pdo->prepare('SELECT 1 FROM dish_categories WHERE id = :id');
        $cat->execute(['id' => $category]);
        if (!$cat->fetchColumn()) {
            Http::fail('Выберите категорию', 422);
        }
        $pdo->beginTransaction();
        $st = $pdo->prepare(
            "INSERT INTO dishes (establishment_id, category_id, name, description, weight, price)
             VALUES (1, :c, :n, 'Новая позиция', :w, :p) RETURNING id"
        );
        $st->execute(['c' => $category, 'n' => $name, 'w' => $weight !== '' ? $weight : null, 'p' => $price]);
        $id = (int)$st->fetchColumn();
        $pdo->prepare('INSERT INTO menu_items (dish_id, weekday) SELECT CAST(:id AS INTEGER), g FROM generate_series(1, 7) AS g')
            ->execute(['id' => $id]);
        $pdo->commit();
        Http::json(['id' => $id], 201);
    }

    public static function setDish(array $p): void
    {
        Auth::requireRole(['admin']);
        $active = Http::body()['active'] ?? null;
        if (!is_bool($active)) {
            Http::fail('Не указан признак «в продаже»', 422);
        }
        $st = Db::pdo()->prepare('UPDATE dishes SET is_active = CAST(:a AS BOOLEAN) WHERE id = :id');
        $st->execute(['a' => $active ? 'true' : 'false', 'id' => (int)$p['id']]);
        if ($st->rowCount() === 0) {
            Http::fail('Блюдо не найдено', 404);
        }
        Http::json(['ok' => true]);
    }
}
