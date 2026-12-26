<?php
declare(strict_types=1);

final class OwnerController
{
    // Показатели для кабинета владельца
    public static function stats(array $p = []): void
    {
        Auth::requireRole(['owner']);
        $pdo = Db::pdo();

        // Выручка по дням текущей недели (1 – понедельник), отменённые заказы не учитываются
        $rows = $pdo->query(
            "SELECT EXTRACT(ISODOW FROM o.created_at)::int AS d, COALESCE(SUM(o.total), 0) AS s
               FROM orders o JOIN order_statuses s ON s.id = o.status_id
              WHERE s.code <> 'cancel' AND o.created_at >= date_trunc('week', now())
              GROUP BY d"
        )->fetchAll();
        $week = array_fill(0, 7, 0.0);
        foreach ($rows as $r) {
            $week[(int)$r['d'] - 1] = (float)$r['s'];
        }

        $today = (int)$pdo->query(
            "SELECT COUNT(*) FROM orders o JOIN order_statuses s ON s.id = o.status_id
              WHERE s.code <> 'cancel' AND o.created_at::date = CURRENT_DATE"
        )->fetchColumn();

        $avg = (float)$pdo->query(
            "SELECT COALESCE(AVG(o.total), 0) FROM orders o JOIN order_statuses s ON s.id = o.status_id
              WHERE s.code = 'done'"
        )->fetchColumn();

        $top = $pdo->query(
            "SELECT d.name, SUM(oi.quantity)::int AS sold
               FROM order_items oi
               JOIN orders o ON o.id = oi.order_id
               JOIN order_statuses s ON s.id = o.status_id
               JOIN dishes d ON d.id = oi.dish_id
              WHERE s.code <> 'cancel' AND o.created_at >= now() - interval '30 days'
              GROUP BY d.id, d.name ORDER BY sold DESC, d.name LIMIT 5"
        )->fetchAll();

        $stock = array_map(fn($r) => [
            'name' => $r['name'], 'unit' => $r['unit'],
            'qty' => (float)$r['quantity'], 'min' => (float)$r['min_quantity'],
        ], $pdo->query('SELECT name, unit, quantity, min_quantity FROM ingredients WHERE establishment_id = 1 ORDER BY id')->fetchAll());

        Http::json([
            'week'     => $week,
            'todayIdx' => (int)date('N') - 1,
            'kpi'      => [
                'weekRevenue' => array_sum($week),
                'ordersToday' => $today,
                'avgCheck'    => $avg,
                'lowStock'    => count(array_filter($stock, fn($s) => $s['qty'] < $s['min'])),
            ],
            'top'      => array_map(fn($r) => ['name' => $r['name'], 'sold' => (int)$r['sold']], $top),
            'stock'    => $stock,
        ]);
    }
}
