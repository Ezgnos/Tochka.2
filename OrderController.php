<?php
declare(strict_types=1);

final class OrderController
{
    private const TYPES = ['hall', 'takeaway', 'delivery'];
    private const PAYMENTS = ['При получении', 'Картой онлайн'];

    // Создание заказа: цены берутся из БД, а не от клиента; запись выполняется в одной транзакции
    public static function create(array $p = []): void
    {
        $user = Auth::requireRole(['client']);
        $in = Http::body();

        $type = Http::str($in, 'type', 10);
        if (!in_array($type, self::TYPES, true)) {
            Http::fail('Выберите способ получения', 422);
        }
        $items = $in['items'] ?? null;
        if (!is_array($items) || count($items) === 0 || count($items) > 60) {
            Http::fail('Заказ пуст', 422);
        }
        $address = Http::str($in, 'address', 255);
        if ($type === 'delivery' && mb_strlen($address) < 6) {
            Http::fail('Укажите адрес доставки', 422);
        }
        $name = Http::str($in, 'name', 120) ?: $user['name'];
        $phone = Http::str($in, 'phone', 20) ?: $user['phone'];
        if (!preg_match('/^\+?[0-9\s()-]{10,18}$/', $phone)) {
            Http::fail('Введите телефон полностью', 422);
        }
        $pay = Http::str($in, 'pay', 30);
        if (!in_array($pay, self::PAYMENTS, true)) {
            $pay = self::PAYMENTS[0];
        }
        $time = Http::str($in, 'time', 20);
        $note = Http::str($in, 'note', 500);

        $pdo = Db::pdo();
        $pdo->beginTransaction();
        try {
            $dish = $pdo->prepare('SELECT id, price FROM dishes WHERE id = :id AND is_active');
            $lines = [];
            $sum = 0.0;
            foreach ($items as $item) {
                $id = (int)($item['id'] ?? 0);
                $qty = (int)($item['qty'] ?? 0);
                if ($id <= 0 || $qty < 1 || $qty > 50) {
                    throw new DomainException('Некорректная позиция заказа');
                }
                $dish->execute(['id' => $id]);
                $row = $dish->fetch();
                if (!$row) {
                    throw new DomainException('Одно из блюд сейчас недоступно. Обновите меню');
                }
                $price = (float)$row['price'];
                $sum += $price * $qty;
                $lines[$id] = [($lines[$id][0] ?? 0) + $qty, $price];
            }
            $discount = $type === 'takeaway' ? round($sum * 0.05) : 0.0;
            $fee = ($type === 'delivery' && $sum < 1500) ? 150.0 : 0.0;
            $total = $sum - $discount + $fee;

            $ins = $pdo->prepare(
                "INSERT INTO orders (user_id, establishment_id, status_id, order_type, contact_name, contact_phone,
                                     pickup_time, payment_method, discount, delivery_fee, total, delivery_address, comment)
                 VALUES (:u, 1, (SELECT id FROM order_statuses WHERE code = 'new'), :t, :n, :ph,
                         :time, :pay, :d, :f, :total, :addr, :note)
                 RETURNING id"
            );
            $ins->execute([
                'u' => $user['id'], 't' => $type, 'n' => $name, 'ph' => $phone,
                'time' => $time !== '' ? $time : null, 'pay' => $pay,
                'd' => $discount, 'f' => $fee, 'total' => $total,
                'addr' => $type === 'delivery' ? $address : null,
                'note' => $note !== '' ? $note : null,
            ]);
            $orderId = (int)$ins->fetchColumn();

            $line = $pdo->prepare('INSERT INTO order_items (order_id, dish_id, quantity, unit_price) VALUES (?, ?, ?, ?)');
            foreach ($lines as $dishId => [$qty, $price]) {
                $line->execute([$orderId, $dishId, $qty, $price]);
            }
            $pdo->commit();
        } catch (DomainException $e) {
            $pdo->rollBack();
            Http::fail($e->getMessage(), 422);
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        Http::json(['order_id' => $orderId, 'total' => $total], 201);
    }

    // Заказы клиента
    public static function mine(array $p = []): void
    {
        $user = Auth::requireRole(['client']);
        Http::json(['orders' => self::load('o.user_id = ?', [$user['id']], 100)]);
    }

    // Все заказы (владелец и администратор)
    public static function index(array $p = []): void
    {
        Auth::requireRole(['owner', 'admin']);
        $limit = min(200, max(1, (int)($_GET['limit'] ?? 50)));
        Http::json(['orders' => self::load('TRUE', [], $limit)]);
    }

    // Клиент может отменить свой заказ, пока он в статусе «Принят»
    public static function cancel(array $p): void
    {
        $user = Auth::requireRole(['client']);
        $st = Db::pdo()->prepare(
            "UPDATE orders SET status_id = (SELECT id FROM order_statuses WHERE code = 'cancel')
              WHERE id = :id AND user_id = :u
                AND status_id = (SELECT id FROM order_statuses WHERE code = 'new')"
        );
        $st->execute(['id' => (int)$p['id'], 'u' => $user['id']]);
        if ($st->rowCount() === 0) {
            Http::fail('Заказ нельзя отменить', 409);
        }
        Http::json(['ok' => true]);
    }

    public static function setStatus(array $p): void
    {
        Auth::requireRole(['owner', 'admin']);
        $code = Http::str(Http::body(), 'status', 20);
        $st = Db::pdo()->prepare(
            'UPDATE orders SET status_id = (SELECT id FROM order_statuses WHERE code = :c) WHERE id = :id'
        );
        $exists = Db::pdo()->prepare('SELECT 1 FROM order_statuses WHERE code = :c');
        $exists->execute(['c' => $code]);
        if (!$exists->fetchColumn()) {
            Http::fail('Неизвестный статус', 422);
        }
        $st->execute(['c' => $code, 'id' => (int)$p['id']]);
        if ($st->rowCount() === 0) {
            Http::fail('Заказ не найден', 404);
        }
        Http::json(['ok' => true]);
    }

    // Выборка заказов вместе с составом
    private static function load(string $where, array $args, int $limit): array
    {
        $pdo = Db::pdo();
        $st = $pdo->prepare(
            "SELECT o.id, o.user_id, u.full_name AS user_name, s.code AS status, o.order_type AS type,
                    o.total, o.discount, o.delivery_fee, o.delivery_address AS address, o.comment,
                    to_char(o.created_at, 'YYYY-MM-DD\"T\"HH24:MI:SSTZH:TZM') AS created
               FROM orders o
               JOIN order_statuses s ON s.id = o.status_id
               LEFT JOIN users u ON u.id = o.user_id
              WHERE $where
              ORDER BY o.created_at DESC
              LIMIT " . (int)$limit
        );
        $st->execute($args);
        $orders = $st->fetchAll();
        if (!$orders) {
            return [];
        }
        $ids = array_map(fn($o) => (int)$o['id'], $orders);
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $it = $pdo->prepare(
            "SELECT oi.order_id, oi.dish_id, d.name, oi.quantity, oi.unit_price
               FROM order_items oi JOIN dishes d ON d.id = oi.dish_id
              WHERE oi.order_id IN ($marks) ORDER BY oi.id"
        );
        $it->execute($ids);
        $byOrder = [];
        foreach ($it->fetchAll() as $r) {
            $byOrder[(int)$r['order_id']][] = [
                'dish_id' => (int)$r['dish_id'], 'name' => $r['name'],
                'qty' => (int)$r['quantity'], 'price' => (float)$r['unit_price'],
            ];
        }
        return array_map(fn($o) => [
            'id'       => (int)$o['id'],
            'user_id'  => $o['user_id'] === null ? null : (int)$o['user_id'],
            'user'     => $o['user_name'] ?? 'Удалённый пользователь',
            'status'   => $o['status'],
            'type'     => $o['type'],
            'total'    => (float)$o['total'],
            'discount' => (float)$o['discount'],
            'fee'      => (float)$o['delivery_fee'],
            'address'  => $o['address'] ?? '',
            'note'     => $o['comment'] ?? '',
            'created'  => $o['created'],
            'items'    => $byOrder[(int)$o['id']] ?? [],
        ], $orders);
    }
}
