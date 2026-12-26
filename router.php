<?php
// Маршрутизатор для встроенного сервера PHP: php -S localhost:8000 -t public public/router.php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/api/')) {
    require __DIR__ . '/index.php';
    return true;
}
return false; // остальные файлы отдаются как статика
