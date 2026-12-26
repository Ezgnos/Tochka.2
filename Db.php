<?php
declare(strict_types=1);

// Единое подключение к PostgreSQL через PDO
final class Db
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            $dsn = sprintf(
                'pgsql:host=%s;port=%s;dbname=%s',
                env('DB_HOST', 'localhost'),
                env('DB_PORT', '5432'),
                env('DB_NAME', 'borsch')
            );
            self::$pdo = new PDO($dsn, env('DB_USER', 'borsch'), env('DB_PASS', ''), [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]);
            $tz = env('APP_TZ', 'Asia/Yekaterinburg');
            if (!preg_match('#^[A-Za-z0-9_/+-]+$#', $tz)) {
                $tz = 'Asia/Yekaterinburg';
            }
            self::$pdo->exec("SET TIME ZONE '" . $tz . "'");
        }
        return self::$pdo;
    }
}
