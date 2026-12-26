-- Схема базы данных PostgreSQL для ИС «Борщ и точка»
-- Роли и статусы заказов (справочники)
CREATE TABLE roles (
    id   SMALLSERIAL PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(50) NOT NULL
);

CREATE TABLE order_statuses (
    id   SMALLSERIAL PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(50) NOT NULL
);

-- Пользователи
CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    role_id       SMALLINT     NOT NULL REFERENCES roles (id),
    full_name     VARCHAR(120) NOT NULL,
    email         VARCHAR(120) NOT NULL UNIQUE,
    phone         VARCHAR(20)  NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    address       VARCHAR(255),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- В системе может быть только один администратор (role_id = 1)
CREATE UNIQUE INDEX ux_single_admin ON users ((role_id)) WHERE role_id = 1;

-- Администратора нельзя удалить
CREATE FUNCTION forbid_admin_delete() RETURNS trigger AS $$
BEGIN
    IF OLD.role_id = 1 THEN
        RAISE EXCEPTION 'Нельзя удалить администратора';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_no_admin_delete
    BEFORE DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION forbid_admin_delete();

-- Предприятия и их владельцы (владельцев может быть несколько)
CREATE TABLE establishments (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(120) NOT NULL,
    address    VARCHAR(255) NOT NULL,
    phone      VARCHAR(20)  NOT NULL,
    work_hours VARCHAR(120) NOT NULL
);

CREATE TABLE establishment_owners (
    establishment_id INTEGER NOT NULL REFERENCES establishments (id) ON DELETE CASCADE,
    user_id          INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (establishment_id, user_id)
);

-- Меню
CREATE TABLE dish_categories (
    id         SMALLSERIAL PRIMARY KEY,
    code       VARCHAR(20) NOT NULL UNIQUE,
    name       VARCHAR(60) NOT NULL UNIQUE,
    sort_order SMALLINT    NOT NULL DEFAULT 0
);

CREATE TABLE dishes (
    id               SERIAL PRIMARY KEY,
    establishment_id INTEGER       NOT NULL REFERENCES establishments (id) ON DELETE CASCADE,
    category_id      SMALLINT      NOT NULL REFERENCES dish_categories (id),
    name             VARCHAR(120)  NOT NULL,
    description      VARCHAR(255),
    weight           VARCHAR(20),
    price            NUMERIC(10,2) NOT NULL CHECK (price > 0),
    tags             VARCHAR(60)   NOT NULL DEFAULT '',  -- hit, fresh, lenten через запятую
    is_active        BOOLEAN       NOT NULL DEFAULT TRUE
);

-- В какие дни недели блюдо есть в меню (1 — понедельник, 7 — воскресенье)
CREATE TABLE menu_items (
    dish_id INTEGER  NOT NULL REFERENCES dishes (id) ON DELETE CASCADE,
    weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    PRIMARY KEY (dish_id, weekday)
);

-- Заказы
CREATE TABLE orders (
    id               SERIAL PRIMARY KEY,
    user_id          INTEGER       REFERENCES users (id) ON DELETE SET NULL,
    establishment_id INTEGER       NOT NULL REFERENCES establishments (id),
    status_id        SMALLINT      NOT NULL REFERENCES order_statuses (id),
    order_type       VARCHAR(10)   NOT NULL CHECK (order_type IN ('hall', 'takeaway', 'delivery')),
    contact_name     VARCHAR(120),
    contact_phone    VARCHAR(20),
    pickup_time      VARCHAR(20),
    payment_method   VARCHAR(30),
    discount         NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
    delivery_fee     NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
    total            NUMERIC(10,2) NOT NULL CHECK (total >= 0),
    delivery_address VARCHAR(255),
    comment          VARCHAR(500),
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CHECK (order_type <> 'delivery' OR delivery_address IS NOT NULL)
);

CREATE TABLE order_items (
    id         SERIAL PRIMARY KEY,
    order_id   INTEGER       NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    dish_id    INTEGER       NOT NULL REFERENCES dishes (id),
    quantity   SMALLINT      NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price > 0)
);

-- Склад и рецептуры
CREATE TABLE ingredients (
    id               SERIAL PRIMARY KEY,
    establishment_id INTEGER       NOT NULL REFERENCES establishments (id) ON DELETE CASCADE,
    name             VARCHAR(80)   NOT NULL,
    unit             VARCHAR(10)   NOT NULL,
    quantity         NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    min_quantity     NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (min_quantity >= 0)
);

CREATE TABLE recipe_items (
    dish_id       INTEGER       NOT NULL REFERENCES dishes (id) ON DELETE CASCADE,
    ingredient_id INTEGER       NOT NULL REFERENCES ingredients (id),
    amount        NUMERIC(10,3) NOT NULL CHECK (amount > 0),
    PRIMARY KEY (dish_id, ingredient_id)
);

-- Индексы для частых выборок
CREATE INDEX ix_orders_user    ON orders (user_id, created_at DESC);
CREATE INDEX ix_orders_status  ON orders (status_id, created_at DESC);
CREATE INDEX ix_dishes_category ON dishes (category_id);
CREATE INDEX ix_order_items_order ON order_items (order_id);

-- Начальные данные справочников
INSERT INTO roles (id, code, name) VALUES
    (1, 'admin', 'Администратор'), (2, 'owner', 'Владелец'), (3, 'client', 'Клиент');

INSERT INTO order_statuses (id, code, name) VALUES
    (1, 'new', 'Принят'), (2, 'cooking', 'Готовится'), (3, 'ready', 'Готов к выдаче'),
    (4, 'done', 'Выдан'), (5, 'cancel', 'Отменён');
