# Публикация «ПРЕДЕЛА» на GitHub Pages и Render

Целевой репозиторий: <https://github.com/h18verybody/rangers>

Официальные инструкции: [GitHub Pages через custom workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [Render Web Services](https://render.com/docs/web-services), [WebSockets на Render](https://render.com/docs/websocket).

## Архитектура

- **Фронтенд:** HTML, CSS и обычный JavaScript без React, Vue или Angular. Интерфейс работает с DOM и CSS, игровое поле и радар рисуются через Canvas 2D. Клиент адаптирован для компьютера и телефона.
- **Бэкенд:** Node.js, встроенные модули `http`, `crypto`, `fs`, `path`, `zlib`, `perf_hooks` и библиотека `ws` 8.23.2. Express не используется.
- **Обмен данными:** HTTP API (`/api/join`, `/api/lobbies`, `/api/health`) и WebSocket (`/ws`). Сервер авторитетно рассчитывает игровые комнаты, движения, столкновения, урон и покупки. Браузер отправляет команды и отображает снимки состояния.
- **Хранение:** комнаты и игроки живут в памяти Node.js. Постоянной базы данных и регистрации аккаунтов нет; перезапуск backend очищает активные комнаты.

GitHub Pages раздаёт только статические файлы клиента. Node.js-сервер с API и WebSocket работает как Render Web Service. Адрес backend передаётся странице через `backend-config.js`; в локальной разработке пустое значение оставляет прежнее подключение к тому же домену.

## Как работает CI/CD

После добавления проекта в GitHub и включения Pages workflow `.github/workflows/pages.yml` запускается на pull request и push в `main`. Проверочный job устанавливает зависимости (`npm ci`), запускает `npm run check` и `npm test`. Для push в `main` следующий job собирает разрешённый список клиентских файлов, подставляет URL Render из переменной репозитория `PREDEL_BACKEND_URL` и выкладывает артефакт в GitHub Pages. Серверный код и файлы тестов в Pages artifact не попадают.

Render отдельно следит за веткой `main` подключённого репозитория и разворачивает Node.js Web Service при push. Файл `render.yaml` задаёт команду сборки и запуска, health check и разрешённый origin Pages. Публикации независимы: GitHub Pages раздаёт фронтенд, Render — API и WebSocket.

Перед включением автоматических публикаций workflow нужно связать репозиторий с Render и создать переменную GitHub `PREDEL_BACKEND_URL` со значением `https://<имя-сервиса>.onrender.com`. Пока её нет, job публикации Pages намеренно завершится с понятной ошибкой вместо публикации клиента без backend.

## Публикация: шаг за шагом

### 1. Репозиторий

Подготовка Pages/Render уже добавлена в указанный репозиторий. Для дальнейших изменений клонируй его в отдельную папку, внеси изменения и отправляй обычным commit/push. Текущая папка `E:\rangers-main` не содержит `.git`, поэтому не запускай в ней `git init` и не используй `git push --force`.

```powershell
git clone https://github.com/h18verybody/rangers.git
cd rangers
# внеси нужные изменения в клонированную копию
git add -A
git commit -m "Describe the change"
git push
```

### 2. Создать backend на Render

1. В Render выбери **New → Blueprint** и укажи репозиторий `h18verybody/rangers`, либо создай **New → Web Service** из этого репозитория.
2. При Blueprint настройки берутся из `render.yaml`. Для ручной настройки укажи ветку `main`, runtime **Node**, Build Command `npm ci`, Start Command `npm start` и Health Check Path `/api/health`.
3. Проверь переменные `NODE_ENV=production` и `ALLOWED_ORIGINS=https://h18verybody.github.io`. Не добавляй завершающий `/` к origin.
4. Дождись успешного deploy и скопируй Render URL вида `https://имя-сервиса.onrender.com`.

Render предоставляет HTTPS и поддержку WebSocket через тот же публичный адрес. Клиент использует `https://…/api/...` и `wss://…/ws`. На бесплатном Render-сервисе возможен холодный запуск после простоя, а память активных комнат не сохраняется при перезапуске.

### 3. Настроить GitHub Pages и URL Render

1. В репозитории открой **Settings → Secrets and variables → Actions → Variables → New repository variable**.
2. Создай переменную `PREDEL_BACKEND_URL` со значением Render URL, например `https://predel-rangers-backend.onrender.com` (без завершающего `/`). Это публичный адрес сервера, поэтому он хранится как Variable, а не как секрет.
3. Открой **Settings → Pages** и в **Build and deployment → Source** выбери **GitHub Actions**.
4. Открой вкладку **Actions** и дождись успешного workflow **Validate and deploy Predel**. Он проверит код и затем опубликует фронтенд.
5. Сайт проекта будет доступен по адресу <https://h18verybody.github.io/rangers/>. Проверить Render можно по адресу `https://<имя-сервиса>.onrender.com/api/health`.

Дальше обычный push в `main` проверяется GitHub Actions, публикует фронтенд после успешных проверок и запускает автоматический deploy backend на Render.

## Текст для отчёта

**Фронтенд.** Я сделал браузерную игру на HTML, CSS и нативном JavaScript без frontend-фреймворков. Интерфейс и адаптивные панели построены на DOM/CSS, а игровое поле и радар отрисовываются в Canvas 2D. Клиент можно опубликовать как статический сайт на GitHub Pages; адрес API и WebSocket задаётся конфигурацией при публикации.

**Бэкенд.** Сервер написан на Node.js. Для HTTP используются встроенные модули Node.js, для WebSocket — библиотека `ws`. Бэкенд управляет комнатами и авторитетно рассчитывает игровые действия; данные активных матчей хранятся в оперативной памяти.

**CI/CD.** GitHub Actions на каждый pull request и push в `main` устанавливает зависимости и запускает проверки синтаксиса и тесты. После успешной проверки push в `main` собирает только статический фронтенд и публикует его на GitHub Pages. Render подключён к той же ветке и автоматически разворачивает backend. Фронтенд обращается к Render через HTTPS и WSS.

**Наиболее интересная тема.** «Мне особенно интересна разработка сетевых игр в реальном времени. В этом проекте клиент передаёт управление, а сервер рассчитывает общее состояние мира и отправляет его игрокам через WebSocket. Мне хочется дальше развиваться в проектировании сетевой синхронизации, устойчивости соединений и масштабировании игровых серверов».

Последний абзац написан как черновик от первого лица: перед сдачей его стоит подстроить под темы, которые вы действительно проходили, и под личные планы.
