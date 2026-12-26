<?php
declare(strict_types=1);

// Подготовка базы данных: создание таблиц, демонстрационные данные, пароли.
// Запуск: php bin/setup.php (в Docker выполняется автоматически при старте).
require __DIR__ . '/../app/config.php';
load_env_file(dirname(__DIR__) . '/.env');
require __DIR__ . '/../app/Db.php';

$pdo = null;
for ($i = 0; $i < 30; $i++) {
    try {
        $pdo = Db::pdo();
        break;
    } catch (Throwable $e) {
        fwrite(STDERR, "Ожидание базы данных...\n");
        sleep(2);
    }
}
if ($pdo === null) {
    fwrite(STDERR, "Не удалось подключиться к базе данных. Проверьте параметры DB_* в файле .env\n");
    exit(1);
}

if ($pdo->query("SELECT to_regclass('public.users')")->fetchColumn() === null) {
    echo "Создание таблиц...\n";
    $pdo->exec(file_get_contents(__DIR__ . '/../db/schema.sql'));
}

$users = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
if ($users === 0 && env('APP_SEED', '1') === '1') {
    echo "Загрузка демонстрационных данных...\n";
    $pdo->exec(file_get_contents(__DIR__ . '/../db/seed.sql'));
    // Пароли демонстрационных учётных записей (по ролям): хеши создаёт password_hash()
    $set = $pdo->prepare("UPDATE users SET password_hash = :h WHERE role_id = :r AND password_hash = '!'");
    foreach ([1 => 'admin123', 2 => 'owner123', 3 => 'client123'] as $role => $password) {
        $set->execute(['h' => password_hash($password, PASSWORD_DEFAULT), 'r' => $role]);
    }
}
echo "База данных готова.\n";
