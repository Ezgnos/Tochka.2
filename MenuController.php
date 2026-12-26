<?php
declare(strict_types=1);

final class MenuController
{
    // Меню на день недели: ?day=1..7 (1 – понедельник); по умолчанию – сегодня
    public static function day(array $p = []): void
    {
        $day = isset($_GET['day']) ? (int)$_GET['day'] : (int)date('N');
        if ($day < 1 || $day > 7) {
            Http::fail('День недели должен быть от 1 до 7', 422);
        }
        $pdo = Db::pdo();
        $cats = $pdo->query('SELECT id, code, name FROM dish_categories ORDER BY sort_order, id')->fetchAll();

        $st = $pdo->prepare(
            'SELECT d.id, c.code AS cat, d.name, d.description, d.weight, d.price, d.tags
               FROM dishes d
               JOIN dish_categories c ON c.id = d.category_id
               JOIN menu_items m ON m.dish_id = d.id
              WHERE m.weekday = :w AND d.is_active
              ORDER BY c.sort_order, d.id'
        );
        $st->execute(['w' => $day]);
        $dishes = array_map(fn($r) => [
            'id'     => (int)$r['id'],
            'cat'    => $r['cat'],
            'name'   => $r['name'],
            'desc'   => $r['description'] ?? '',
            'weight' => $r['weight'] ?? '',
            'price'  => (float)$r['price'],
            'tags'   => $r['tags'] === '' ? [] : explode(',', $r['tags']),
        ], $st->fetchAll());

        Http::json([
            'day'        => $day,
            'categories' => array_map(fn($c) => ['id' => (int)$c['id'], 'code' => $c['code'], 'name' => $c['name']], $cats),
            'dishes'     => $dishes,
        ]);
    }
}
