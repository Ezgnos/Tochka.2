<?php
declare(strict_types=1);

// Создание единственного администратора: php bin/create-admin.php почта пароль "Имя Фамилия"
require __DIR__ . '/../app/config.php';
load_env_file(dirname(__DIR__) . '/.env');
require __DIR__ . '/../app/Db.php';

[$script, $email, $password, $name] = $argv + [null, null, null, 'Администратор'];
if (!$email || !$password || strlen($password) < 8) {
    fwrite(STDERR, "Использование: php bin/create-admin.php почта пароль(от 8 символов) [\"Имя Фамилия\"]\n");
    exit(1);
}
$pdo = Db::pdo();
if ((int)$pdo->query('SELECT COUNT(*) FROM users WHERE role_id = 1')->fetchColumn() > 0) {
    fwrite(STDERR, "Администратор уже существует: в системе допускается только один.\n");
    exit(1);
}
$st = $pdo->prepare('INSERT INTO users (role_id, full_name, email, phone, password_hash) VALUES (1, :n, :e, :p, :h)');
$st->execute(['n' => $name, 'e' => mb_strtolower($email), 'p' => '8-800-555-35-35', 'h' => password_hash($password, PASSWORD_DEFAULT)]);
echo "Администратор создан.\n";
