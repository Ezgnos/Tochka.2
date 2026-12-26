<?php
declare(strict_types=1);

// Единая точка входа для всех запросов /api/*
require __DIR__ . '/../app/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'];
$path = rtrim((string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
if ($path === '') {
    $path = '/';
}

Auth::start();
if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
    Auth::checkCsrf();
}

$router = new Router();
require __DIR__ . '/../app/routes.php';
$router->dispatch($method, $path);
