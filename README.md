# Электронная очередь — Приёмная комиссия

Полноценная система электронной очереди с интерфейсами для абитуриентов, сотрудников, табло и администратора.

## Стек технологий

- **Бэкенд:** Node.js + Express + Socket.io
- **База данных:** PostgreSQL
- **Фронтенд:** React + Vite
- **Реалтайм:** WebSocket (Socket.io)
- **Деплой:** Docker Compose

## Быстрый старт (Docker)

```bash
git clone <repo>
cd queue-system
docker-compose up --build
```

Откройте:
- 📱 Абитуриент: http://localhost:5173/
- 👤 Сотрудник:  http://localhost:5173/login  →  `/staff`
- 📺 Табло:      http://localhost:5173/board
- ⚙️ Админка:    http://localhost:5173/login  →  `/admin`

---

## Разработка без Docker

### 1. База данных

Установите PostgreSQL и создайте базу:
```sql
CREATE DATABASE queue_db;
```

### 2. Бэкенд

```bash
cd backend
cp .env.example .env
# Отредактируйте .env: укажите DATABASE_URL и JWT_SECRET

npm install

# Инициализация БД (создаёт таблицы + стандартные данные)
npm run db:init

# Запуск разработки
npm run dev
```

Сервер стартует на http://localhost:3001

### 3. Фронтенд

```bash
cd frontend
npm install
npm run dev
```

Клиент стартует на http://localhost:5173

---

## Учётные данные по умолчанию

| Роль           | Логин  | Пароль    |
|----------------|--------|-----------|
| Администратор  | admin  | admin123  |
| Сотрудник      | abek   | staff123  |
| Сотрудник      | dseit  | staff123  |

> **Важно:** смените пароли при первом входе!

---

## Маршруты приложения

| URL           | Описание                              | Доступ        |
|---------------|---------------------------------------|---------------|
| `/`           | Интерфейс абитуриента (взять номер)  | Публичный     |
| `/board`      | Табло (для ТВ/монитора)              | Публичный     |
| `/login`      | Вход для сотрудников                 | Публичный     |
| `/staff`      | Интерфейс сотрудника                 | staff / admin |
| `/admin`      | Панель администратора                | admin         |

---

## API Endpoints

### Публичные
```
GET  /api/departments          — Список активных направлений
POST /api/tickets              — Взять номер { department_id }
GET  /api/tickets/my           — Мой текущий билет (по cookie)
GET  /api/tickets/:id/status   — Статус билета
GET  /api/board                — Данные для табло
```

### Сотрудник (требует JWT)
```
GET  /api/staff/queue/:deptId  — Очередь направления
POST /api/staff/call-next      — Вызвать следующего { department_id }
POST /api/staff/skip           — Пропустить текущего
POST /api/staff/repeat         — Повторить вызов
POST /api/staff/done           — Завершить без вызова следующего
```

### Администратор (требует JWT + role=admin)
```
GET    /api/departments/all    — Все направления
POST   /api/departments        — Создать направление
PUT    /api/departments/:id    — Обновить
DELETE /api/departments/:id    — Удалить

GET    /api/admin/queues       — Все очереди
DELETE /api/admin/queues/:id   — Очистить очередь
DELETE /api/admin/tickets/:id  — Удалить заявку

GET    /api/admin/staff        — Список сотрудников
POST   /api/admin/staff        — Создать
PUT    /api/admin/staff/:id    — Обновить
DELETE /api/admin/staff/:id    — Деактивировать

GET    /api/admin/settings     — Настройки
PUT    /api/admin/settings     — Сохранить настройки

GET    /api/admin/analytics    — Аналитика за день
```

---

## WebSocket события

```
Клиент → сервер:
  join_board           — подписаться на события табло
  join_department(id)  — подписаться на очередь направления

Сервер → клиентам:
  ticket_called        — { ticket_code, dept_name, window_number, department_id }
  queue_updated        — { department_id, count, current_serving }
```

---

## Структура проекта

```
queue-system/
├── backend/
│   ├── src/
│   │   ├── db/
│   │   │   ├── pool.js       — PostgreSQL connection pool
│   │   │   └── init.js       — Создание таблиц + seed данные
│   │   ├── middleware/
│   │   │   └── auth.js       — JWT middleware
│   │   ├── routes/
│   │   │   ├── auth.js       — Login/logout/me
│   │   │   ├── departments.js — CRUD направлений
│   │   │   ├── tickets.js    — Взятие номеров
│   │   │   ├── staff.js      — Действия сотрудника
│   │   │   ├── admin.js      — Управление системой
│   │   │   └── board.js      — Данные табло
│   │   ├── socket/
│   │   │   └── index.js      — Socket.io handlers
│   │   └── index.js          — Express app entry point
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
│
└── frontend/
    ├── src/
    │   ├── api/
    │   │   ├── index.js      — All API calls
    │   │   └── socket.js     — Socket.io singleton
    │   ├── components/
    │   │   └── ProtectedRoute.jsx
    │   ├── context/
    │   │   └── AuthContext.jsx
    │   ├── pages/
    │   │   ├── ApplicantPage.jsx  — Интерфейс абитуриента
    │   │   ├── LoginPage.jsx      — Вход
    │   │   ├── StaffPage.jsx      — Интерфейс сотрудника
    │   │   ├── BoardPage.jsx      — Табло
    │   │   └── AdminPage.jsx      — Админ-панель
    │   ├── App.jsx
    │   ├── main.jsx
    │   └── index.css
    ├── Dockerfile
    ├── nginx.conf
    └── package.json
```

---

## Настройка в продакшн

1. Смените `JWT_SECRET` на длинную случайную строку
2. Установите `NODE_ENV=production`
3. Смените стандартные пароли
4. Настройте HTTPS (Let's Encrypt + nginx/Caddy)
5. Добавьте бэкапы PostgreSQL (pg_dump по cron)

---

## Лицензия

MIT
