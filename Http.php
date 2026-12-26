<?php
declare(strict_types=1);

// Вспомогательные функции HTTP: ответ в формате JSON, чтение тела запроса
final class Http
{
    public static function json(mixed $data, int $code = 200): never
    {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        exit;
    }

    public static function fail(string $message, int $code = 400): never
    {
        self::json(['error' => $message], $code);
    }

    public static function body(): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || $raw === '') {
            return [];
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            self::fail('Некорректные данные запроса', 400);
        }
        return $data;
    }

    // Строка из входных данных: обрезка пробелов и ограничение длины
    public static function str(array $in, string $key, int $max = 255): string
    {
        $value = $in[$key] ?? '';
        return is_string($value) ? mb_substr(trim($value), 0, $max) : '';
    }
}
