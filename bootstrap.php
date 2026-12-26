<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';
load_env_file(dirname(__DIR__) . '/.env');

foreach (['Db', 'Http', 'Auth', 'Router'] as $class) {
    require_once __DIR__ . '/' . $class . '.php';
}
foreach (['Auth', 'Menu', 'Order', 'Owner', 'Admin'] as $name) {
    require_once __DIR__ . '/Controllers/' . $name . 'Controller.php';
}

date_default_timezone_set(env('APP_TZ', 'Asia/Yekaterinburg'));
mb_internal_encoding('UTF-8');

// Любая необработанная ошибка превращается в ответ JSON без раскрытия подробностей
set_exception_handler(function (Throwable $e): void {
    error_log($e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    $debug = env('APP_DEBUG', '0') === '1';
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['error' => $debug ? $e->getMessage() : 'Внутренняя ошибка сервера'], JSON_UNESCAPED_UNICODE);
});
