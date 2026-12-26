<?php
declare(strict_types=1);

/** @var Router $router */

// Сессия и авторизация
$router->add('GET',  '/api/session',        [AuthController::class, 'session']);
$router->add('POST', '/api/auth/register',  [AuthController::class, 'register']);
$router->add('POST', '/api/auth/login',     [AuthController::class, 'login']);
$router->add('POST', '/api/auth/logout',    [AuthController::class, 'logout']);
$router->add('PATCH', '/api/profile',       [AuthController::class, 'updateProfile']);

// Тестовый профиль (работает только при APP_DEMO=1)
$router->add('GET',  '/api/demo/accounts',   [AuthController::class, 'demoAccounts']);
$router->add('POST', '/api/auth/demo-login', [AuthController::class, 'demoLogin']);

// Меню
$router->add('GET', '/api/menu', [MenuController::class, 'day']);

// Заказы
$router->add('POST',  '/api/orders',                [OrderController::class, 'create']);
$router->add('GET',   '/api/orders/my',             [OrderController::class, 'mine']);
$router->add('POST',  '/api/orders/{id}/cancel',    [OrderController::class, 'cancel']);
$router->add('GET',   '/api/orders',                [OrderController::class, 'index']);
$router->add('PATCH', '/api/orders/{id}/status',    [OrderController::class, 'setStatus']);

// Кабинет владельца
$router->add('GET', '/api/owner/stats', [OwnerController::class, 'stats']);

// Администрирование
$router->add('GET',    '/api/admin/users',              [AdminController::class, 'users']);
$router->add('PATCH',  '/api/admin/users/{id}/role',    [AdminController::class, 'setRole']);
$router->add('DELETE', '/api/admin/users/{id}',         [AdminController::class, 'deleteUser']);
$router->add('GET',    '/api/admin/dishes',             [AdminController::class, 'dishes']);
$router->add('POST',   '/api/admin/dishes',             [AdminController::class, 'addDish']);
$router->add('PATCH',  '/api/admin/dishes/{id}',        [AdminController::class, 'setDish']);
