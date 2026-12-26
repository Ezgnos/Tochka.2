# Render runs this container as the web service.
# Docker is used by Render; it is not required on your computer.
FROM php:8.3-cli-alpine

RUN apk add --no-cache postgresql-dev oniguruma-dev \
    && docker-php-ext-install pdo pdo_pgsql mbstring

WORKDIR /app
COPY . .

# Render supplies PORT. Run the PHP built-in HTTP server and route /api/* to index.php.
CMD ["sh", "-c", "php bin/setup.php && exec php -S 0.0.0.0:${PORT:-10000} -t public public/router.php"]
