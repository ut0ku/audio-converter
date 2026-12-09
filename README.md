# Audio Converter

Веб-приложение для конвертации аудиофайлов и скачивания аудио по ссылкам (YouTube, SoundCloud, VK, Bandcamp и др.) с отправкой кодов подтверждения по email.

## Стек

- **Frontend:** React + Vite
- **Backend:** Spring Boot 3, Java 21, PostgreSQL 16, Flyway
- **Аудио:** FFmpeg + yt-dlp
- **Email:** SMTP (Gmail или локальный Mailpit для разработки)
- **Документация API:** Swagger/OpenAPI (springdoc)
- **Тесты:** JUnit 5 + Testcontainers

## Быстрый старт (Docker Compose)

1. Скопируйте `.env.example` в `.env` и укажите уникальные значения:
   - `DATABASE_PASSWORD` — пароль базы данных
   - `JWT_SECRET` — секретный ключ JWT (минимум 32 символа)
   - `ADMIN_EMAIL` — email администратора
   - `ADMIN_PASSWORD` — пароль администратора (минимум 12 символов)

2. Запустите приложение:
   ```bash
   docker compose up --build
   ```

3. Откройте интерфейс: `http://localhost:3000`

4. Swagger UI: `http://localhost:8080/api/swagger-ui.html`  
   OpenAPI spec: `http://localhost:8080/api/v3/api-docs`

5. Письма с кодами подтверждения попадают в Mailpit: `http://localhost:8025` (локальная SMTP)

## Переменные окружения (.env)

| Переменная | По умолчанию | Описание |
|---|---|---|
| `DATABASE_USER` | `audio` | Пользователь PostgreSQL |
| `DATABASE_PASSWORD` | — | Пароль PostgreSQL (обязательно) |
| `DB_PORT` | `5432` | Порт PostgreSQL на хосте |
| `JWT_SECRET` | — | Секрет JWT (обязательно, 32+ символов) |
| `ADMIN_EMAIL` | — | Email администратора (обязательно) |
| `ADMIN_PASSWORD` | — | Пароль администратора (обязательно, 12+ символов) |
| `BACKEND_PORT` | `8080` | Порт бэкенда на хосте |
| `WEB_PORT` | `3000` | Порт фронтенда на хосте |
| `SMTP_HOST` | `mailbox` | SMTP сервер |
| `SMTP_PORT` | `1025` | Порт SMTP |
| `SMTP_USERNAME` | — | Имя пользователя SMTP |
| `SMTP_PASSWORD` | — | Пароль SMTP |
| `SMTP_AUTH` | `false` | Использовать аутентификацию SMTP |
| `SMTP_STARTTLS` | `false` | Использовать STARTTLS |
| `EMAIL_FROM` | `no-reply@audio-converter.local` | Адрес отправителя |

### Gmail (продакшен)

Для отправки через Gmail укажите:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=ваш@gmail.com
SMTP_PASSWORD=пароль-приложения
SMTP_AUTH=true
SMTP_STARTTLS=true
EMAIL_FROM=ваш@gmail.com
```

Используйте **пароль приложения** (App Password), а не основной пароль от аккаунта. Никогда не коммитьте `.env`.

## Архитектура

- `ConversionService` — конвертация аудио (FFmpeg) и скачивание по ссылке (yt-dlp)
- `AuthService` — регистрация, аутентификация, JWT, отправка кодов подтверждения через два SMTP-клиента (Gmail primary + Mailpit)
- `OpenApiConfig` — конфигурация Swagger/OpenAPI и бинов JavaMailSender
- `ApiIntegrationTest` — интеграционные тесты с Testcontainers (PostgreSQL)

Поддерживаемые платформы для скачивания через yt-dlp: YouTube, SoundCloud, VK, Bandcamp, и ~20'autres.

Spotify и Яндекс.Музыка **не поддерживаются** (DRM, нет публичного API для скачивания).

## Разработка

Frontend:
```bash
npm run dev
```
Vite проксирует `/api` на `http://localhost:8080`.

Backend:
```bash
mvn -f backend\pom.xml test
mvn -f backend\pom.xml package -DskipTests
```

Для локального запуска бэкенда нужен PostgreSQL, FFmpeg и переменные `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

## Ограничения

- Гостевая загрузка: максимум 5 файлов в сутки (UTC), 50 МБ на файл
- Зарегистрированные пользователи: 50 файлов в сутки, 150 МБ на файл
- Администратор: без лимита количества, файлы до 150 МБ
- Коды подтверждения email истекают через 10 минут

## Лицензия

MIT