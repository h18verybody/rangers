## Версия 0.5.21 — редактор интерфейса

- В главное меню добавлена кнопка «Настройка интерфейса».
- Редактор открывает локальный предпросмотр игрового HUD без подключения к комнате.
- Панели HUD перетаскиваются мышью или касанием; выбранная панель выделяется жёлтым, остальные — синим контуром.
- Есть сетка и привязка к сетке/краям соседних элементов.
- Для выбранной панели доступны независимые масштабы элемента и шрифта.
- Отдельные элементы можно скрывать и возвращать галочками.
- «Восстановить по умолчанию» сбрасывает сохранённые профили.
- Макеты хранятся локально и отдельно для ПК, планшета и телефона.
- В режиме редактирования игровые команды не отправляются на сервер.

## Версия 0.5.20

- Мгновенная замена уведомлений с sequence ID, включая повторяющиеся одинаковые события.
- Увеличенная панель событий с адаптивным размером.
- Отдельная локальная анимация разлёта каменных осколков при уничтожении астероидов.

# ПРЕДЕЛ — Свободные рейнджеры

## Обновление 0.5.19 — сетевой апдейт и список лобби

- Публичный каталог комнат `GET /api/lobbies`; приватные лобби и одиночные сектора не индексируются.
- RTT до сервера показывается в верхней панели; `/api/health` отдаёт p95 и среднюю задержку event loop.
- Сервер пропускает устаревшие snapshots для медленных клиентов и повторно не передаёт неизменившиеся данные астероидного поля.
- Уведомления над чатом стали крупнее и получили фон игрового космоса.
- При уничтожении врага или союзного корабля проигрывается локальный эффект взрыва.

Для запуска и полного WebSocket smoke-test установи зависимости: `npm ci`, затем `npm test`.

> Update 0.5.15: Added mobile dual-stick/fire touch controls and persistent nose-aligned shooting mode.

# ПРЕДЕЛ / Свободные рейнджеры

Самостоятельная браузерная космическая игра в духе космических RPG. Это фан-проект, вдохновлённый «Космическими рейнджерами 2», а не копия оригинальных игровых файлов или текстур.

## Обновление 0.5.18 — аркадное управление и экстренная остановка

- Убрано боковое скольжение: направление скорости синхронизируется с носом корабля.
- При удержании S корабль автоматически разворачивает нос на 180° с сохранением скорости и продолжает движение в обратном направлении.
- Добавлена переназначаемая «Экстренная остановка» (по умолчанию Пробел); она мгновенно обнуляет скорость.
- На мобильных устройствах добавлена сенсорная кнопка «СТОП».
- Ошибки покупки выводятся в центральном полупрозрачном уведомлении на 1,5 секунды, не перехватывают клики и не попадают в общий чат.

## Обновление 0.5.16 — режим «Осада Гелиоса»

- Новая центральная база Гелиос с фиолетовым энергетическим куполом используется в игровом мире.
- Убран профиль выбранного корабля из главного меню.
- Под кнопкой одиночной игры появился пункт «Режимы игры».
- «Осада Гелиоса» поддерживает до 8 пилотов: 15 волн с увеличивающимся количеством и характеристиками противников, затем финальный босс «Пожиратель Гелиоса».
- Здоровье базы отслеживается сервером. Если база уничтожена — поражение; если босс уничтожен — победа.
- В осаде безопасная зона отключена, чтобы можно было сражаться и покупать улучшения вокруг базы.
- Состояние осады (волна, HP базы, HP босса) передаётся клиенту через WebSocket.
- Настройки урона/HP мобов и награды применяются к врагам и боссу осады.

## История функций до 0.5.16

### Исправление управления клавиатурой (0.5.1)

- WASD обрабатываются по физическим кодам клавиш (`KeyW`, `KeyA`, `KeyS`, `KeyD`), поэтому управление работает и при русской раскладке.
- Хоткеи станции `1–4` срабатывают только при открытой панели станции.
- Удерживание цифры не запускает повторные покупки; клавиатурный ввод не перехватывается во время ввода имени, кода комнаты или сообщения в чат.

### Визуальная часть

- Интерфейс увеличен примерно на 25% (на узких экранах масштаб адаптируется под размер окна).
- Пять корпусов используют предоставленные HD top-down изображения с прозрачным фоном: скоростной, танк, ремонтник, боевой и ракетный.
- Главная база «Гелиос» стала крупнее: кольцевые доки, радиальные причалы, жилые модули, центральный реактор и навигационные огни.

- Новый широкий космический фон с туманностями и звёздными облаками.
- Все пять игровых кораблей используют отдельные полноразмерные WebP-текстуры без уменьшения до 512 px.
- Астероиды с объёмным каменным материалом, трещинами и кратерами.
- Более читаемые снаряды, трассеры и самонаводящиеся ракеты.
- Обновлённый ангар выбора корпуса в главном меню.

### Выбор корпуса и бонусы

| Корпус | Бонус в «Пределе» | Игровой стиль |
|---|---|---|
| Быстрый | +18% к максимальной скорости и +12% к тяге | Перехватчик, догоняет и уклоняется |
| Неуязвимый | 60 единиц щита вместо базовых 30 | Защитный крейсер |
| Ремонтный | Восстанавливает корпус на 0,65 HP/с после короткой паузы без попаданий | Инженерный фрегат |
| Боевой | +25% к урону энергетических орудий | Штурмовик |
| Пигамарный | Самонаводящиеся ракеты с повышенным уроном | Ракетный носитель |

Эти бонусы — адаптация игровых идей оригинальных акриновых корпусов под более простую real-time модель «Предела». Например, оригинальный «Быстрый корпус» усиливает скорость двигателя, «Неуязвимый» — генератор защитного поля, «Ремонтный» — дроид, боевой корпус — энергетическое/осколочное оружие, «Пигамарный» — ракетное оружие. Проценты и поведение в таблице — баланс этой самостоятельной игры, а не точные численные копии оригинала. Самонаведение ракет у Пигамарного корпуса — авторское дополнение; исходная идея бонуса взята из усиления ракетного оружия.

### Оптимизация

- Фон рисуется одним текстурным слоем; удалены сотни отдельных звёздных операций на каждом кадре.
- Силуэты кораблей и поверхности астероидов кэшируются в offscreen canvas и повторно используются.
- Удалены частые `shadowBlur`-эффекты у каждого снаряда.
- Радар обновляется примерно 6–7 раз в секунду, а не на каждом кадре.
- Добавлена адаптивная плотность рендера canvas: при просадке частоты кадров разрешение рендера снижается автоматически и постепенно повышается при запасе производительности.
- Игровой обмен переведён на WebSocket (`/ws`): клиент отправляет только ввод, сервер отправляет снимки комнаты примерно 12,5 раза в секунду; серверная симуляция продолжает работать на 30 Гц.
- WebSocket-снимок комнаты строится один раз на серверный тик и используется для всех подключённых пилотов; чат повторно передаётся только после изменения.
- Вход в комнату остаётся коротким HTTP-запросом `/api/join`; `/api/health` оставлен для Docker healthcheck. Старые polling-маршруты `/api/state` и `/api/sync` удалены.
- WebSocket использует пакет `ws` версии 8.23.2, отключён `permessage-deflate`, ограничен размер входящего сообщения 8 КиБ, добавлены проверка Origin/Host/схемы, первичная проверка сессии, heartbeat и отключение медленных клиентов.
- Общий снимок комнаты (игроки, враги, астероиды, снаряды) строится один раз на серверный тик и повторно используется для всех игроков этой комнаты.
- История чата передаётся только при изменении версии чата, а не повторяется в каждом сетевом ответе.
- Ответы JSON размером от 512 байт сжимаются gzip, статические игровые ресурсы отдаются потоком с ETag/Cache-Control.
- На сервере ограничены активные комнаты (по умолчанию 32), число снарядов в комнате (384), размер JSON-запроса (8 КиБ) и время жизни пустой комнаты.
- Клиент прогнозирует короткое движение по серверным скоростям между обновлениями, чтобы полёт выглядел плавнее.
- FPS отображается в правой части верхней панели.

Фактический FPS зависит от видеокарты, процессора, браузера и разрешения монитора. Автоадаптация снижает нагрузку, но не может гарантировать конкретную цифру на любом компьютере.

### Безопасная зона и настройки сложности

- Вокруг базы «Гелиос» действует безопасный купол радиусом 520 игровых единиц; корабли внутри не получают урон от пиратов и не могут стрелять.
- Пираты появляются и перемещаются за пределами купола, а вражеские снаряды исчезают при входе в него.
- В главном меню есть меню настроек: урон мобов, их HP и награда за уничтожение — каждый параметр от −50% до +50% с шагом 5%.
- Параметры сохраняются в браузере и применяются при создании нового сектора. В уже существующей комнате остаются настройки её создателя.

У ракетного корпуса «Пигамар» уровни орудий 1–4 добавляют по одной ракете за уровень, а скорость ракет растёт на 25% за уровень. Уровень 5 запускает пять красных звёздчатых ракет веером.

Цвета энергетических выстрелов по уровням: голубой, зелёный, фиолетовый, оранжевый и красный на максимальном уровне. Улучшение сопровождается короткой анимацией подсветки в панели станции.

У станции покупки и сервисы вызываются клавишами `1`–`4` без дополнительных подтверждений: 1 — продать руду, 2 — улучшить регенерацию корпуса, 3 — улучшить орудия, 4 — улучшить двигатель.

Астероиды используют отдельную текстуру лавовых трещин с прозрачным фоном, кэшируются при первом появлении и медленно вращаются.

Главное меню перестроено в полноэкранный командный интерфейс с навигацией, превью базы, выбранного корабля, пилотским подключением, настройками и горизонтальным ангаром; все прежние режимы сохранены.

### Игровые режимы

- Одиночный режим: отдельный закрытый сектор, 4 стартовых пирата и более щадящий баланс.
- Кооператив до 8 пилотов по коду комнаты.
- Авторитетная серверная симуляция движения, стрельбы, попаданий, врагов, астероидов, смерти и восстановления.
- Пираты под управлением ИИ.
- Добыча руды, торговля, ремонт и улучшения на трёх станциях.
- Кредиты, уровни орудий и двигателя, фраги, радар и чат экипажа.
- Без планетарных боёв и стратегического режима.


## Краткий аудит безопасности версии 0.5.4

Подробный перечень обнаруженных и оставшихся рисков: [SECURITY-AUDIT.md](SECURITY-AUDIT.md).

Исправлено в этой версии:

- Некорректное percent-encoding в URL статических файлов теперь возвращает HTTP 400, а не выбрасывает необработанное исключение.
- Добавлены базовые заголовки CSP, X-Frame-Options, Referrer-Policy и Permissions-Policy.
- Идентификаторы сессий игроков увеличены до 128 бит.
- Для создания комнаты через `/api/join` требуется `Content-Type: application/json` и JSON-объект.
- Игровой транспорт больше не опрашивает открытые HTTP-маршруты состояния: игровые действия принимаются только через аутентифицированное WebSocket-соединение.
- WebSocket handshake проверяет Origin относительно Host и протокол; авторизация сессии выполняется первым сообщением `hello`.

Известные ограничения, которые пока не входят в объём работ:

- `/api/join` не имеет rate limit; лимит комнат ограничивает общий объём, но злоумышленник может временно занять доступные слоты комнат.
- Нет лимита подключений и частоты сообщений на IP/сессию; WebSocket повышает последствия flood/connection exhaustion.
- Игроки не имеют постоянных аккаунтов; 128-битный player ID является временным bearer-токеном сессии.
- Прямой HTTP без TLS не защищает join-ответ и последующий игровой трафик от перехвата/подмены. Для публичного сервера нужен HTTPS/WSS reverse proxy.
- Нет постоянных сохранений; состояние активных комнат хранится в RAM и теряется при перезапуске.

Это проверка исходников, а не сертификация безопасности или внешний pentest. Рекомендуется дополнительно проверить production reverse proxy, firewall и ограничения подключения на VPS.

## Docker и ограничения ресурсов (рекомендуемый серверный запуск)

Проект использует одну runtime-зависимость — `ws` версии 8.23.2 для WebSocket-сервера. Контейнер собирается на официальном образе Node.js 26 Alpine, устанавливает только production-зависимости, запускается от непривилегированного пользователя `node` и имеет read-only root filesystem.

В `docker-compose.yml` заданы стартовые ограничения для небольшого VPS:

- контейнер: максимум 384 МБ RAM;
- V8 old-space heap: максимум 256 МБ;
- CPU: максимум 1 ядро;
- одновременно до 32 игровых комнат;
- до 384 активных снарядов на комнату;
- `/tmp`: 16 МБ tmpfs;
- Docker logs: ротация 10 МБ × 3 файла;
- healthcheck: `GET /api/health`.

Это стартовый профиль, а не измеренный потолок нагрузки: допустимое число комнат зависит от количества реально активных игроков и интенсивности боя. Не следует повышать `MAX_ROOMS`, не проверив `docker stats` на своём VPS.

### Установка и запуск на Ubuntu

Установите Docker Engine и Compose plugin по официальной инструкции: <https://docs.docker.com/engine/install/ubuntu/>.

В папке проекта:

```bash
cp .env.example .env
docker compose up -d --build
docker compose ps
docker compose logs -f predel
```

Игра доступна на `http://PUBLIC_IP:8080`, если TCP-порт 8080 открыт в UFW и firewall панели VPS.

Контроль памяти и CPU:

```bash
docker stats predel
```

Проверка health endpoint:

```bash
curl http://127.0.0.1:8080/api/health
```

Обновление после `git push` с локального компьютера:

```bash
git pull
docker compose up -d --build
```

Остановка:

```bash
docker compose down
```

Параметры можно менять в `.env`. Например, на VPS с большим запасом RAM можно задать `CONTAINER_MEMORY_LIMIT=512m`, `NODE_HEAP_LIMIT_MB=384`, `MAX_ROOMS=48`. Изменения применяются после `docker compose up -d --build`.

### Что хранится на клиенте и на сервере

**Клиент (браузер):**

- выбранный корпус до входа в комнату;
- пользовательские настройки сложности в `localStorage` (только параметры для создания нового сектора);
- нажатия клавиш, состояние мыши, положение прицела;
- Canvas, кэш PNG/фоновых текстур, радар и DOM-интерфейс;
- полученные серверные снимки состояния для отображения и краткого визуального прогнозирования движения.

**Сервер (авторитетный источник истины):**

- состав и настройки комнаты, режим и код;
- координаты, скорость, угол, HP, щиты, кредиты, руда, смерти, убийства и уровни улучшений игроков;
- враги, их AI, астероиды, запас руды и состояние разрушения;
- снаряды, урон, попадания, награды, торговля и покупки;
- безопасная зона, волны, чат и проверка близости к станции;
- частота симуляции и очистка отключившихся игроков/пустых комнат.

Клиент **не должен** присылать серверу готовые координаты, HP, кредиты, награду за убийство или результат попадания. Сейчас он передаёт только флаги ввода (`up/down/turnLeft/turnRight/boost/shoot`) и направление прицела; физика и экономика рассчитываются сервером. Принимать эти игровые значения с клиента означало бы позволить читерить.

### Сохранение прогресса

В текущей версии аккаунтов и постоянного профиля нет. Состояние активных комнат и прогресс игроков живут в RAM Node.js на сервере. Перезапуск или пересоздание контейнера завершает комнаты и сбрасывает временный прогресс. Docker volume намеренно не добавлен: проект пока не имеет базы данных или формата сохранений. Если понадобится постоянный прогресс между сессиями, его следует добавить отдельно в серверную БД (например, SQLite для одного небольшого VPS или PostgreSQL для дальнейшего роста); клиент не должен быть хранилищем кредитов и уровней.

### Текущая модель сетевого обмена (WebSocket)

После создания/входа в комнату через `POST /api/join` браузер открывает `ws://` или `wss://` соединение на `/ws` и первым сообщением отправляет `hello` с кодом комнаты и случайным идентификатором сессии пилота. Идентификатор не передаётся в URL. После проверки сервер связывает соединение с игроком.

Клиент отправляет только input-сообщения с булевыми клавишами и углом прицеливания примерно каждые 80 мс. Сервер симулирует мир на 30 Гц и рассылает снимки подключённым клиентам примерно 12,5 раза в секунду. Покупки, ремонт и чат также идут через WebSocket-сообщения `action` и `chat`; результат действий приходит отдельным `action_result`. Рассылка чата использует `chatVersion`, чтобы не отправлять историю повторно без изменений.

WebSocket Origin проверяется на соответствие Host и схеме запроса; неаутентифицированное соединение закрывается по таймауту. Входящие сообщения — только текстовый JSON, максимум 8 КиБ. Сжатие WebSocket выключено, чтобы избежать избыточной памяти и рисков компрессионных атак. Heartbeat обнаруживает мёртвые соединения; медленные клиенты отключаются при заполнении буфера отправки.

Для публичного сайта используй HTTPS reverse proxy, чтобы браузер подключался по `wss://`. Если reverse proxy завершается TLS перед Node.js, он должен передавать исходные `Host` и `X-Forwarded-Proto`. Для Nginx внутри нужного `location` достаточно следующей схемы:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;
}
```

Сервер должен быть доступен извне через HTTPS на reverse proxy; порт Node.js `8080` лучше оставить доступным только локально (`127.0.0.1`) при таком варианте публикации.

## Запуск на Windows

1. Установите Node.js версии 18 или новее вместе с npm: <https://nodejs.org/>.
2. Полностью распакуйте архив в обычную папку (не запускайте игру прямо из ZIP).
3. Дважды щёлкните `start-windows.bat`. При первом старте BAT установит закреплённую зависимость `ws` командой `npm install --omit=dev`; для этого нужен доступ к npm registry.
4. Браузер автоматически откроет <http://localhost:8080>. Если не открылся, введите адрес вручную.
5. Выберите корпус в ангаре, введите позывной и нажмите «Начать одиночную игру» или «Войти в кооператив».

Окно командной строки должно оставаться открытым, пока работает сектор.

## Запуск на macOS / Linux

Установите Node.js 18+ и npm. Из папки игры выполните:

```bash
chmod +x start-unix.sh
./start-unix.sh
```

Скрипт установит `ws`, если зависимости ещё не установлены, и запустит сервер. Затем откройте <http://localhost:8080>. Альтернативно вручную: `npm install --omit=dev && npm start`.

## Игра с друзьями

**В одной Wi-Fi / локальной сети:** хост запускает сервер, разрешает порт TCP `8080` в брандмауэре и передаёт друзьям локальный IP и пятизначный код комнаты.

**Через интернет:** можно настроить проброс TCP-порта `8080` на роутере или запустить Cloudflare Tunnel:

```bash
cloudflared tunnel --url http://localhost:8080
```

Передайте друзьям выданный HTTPS-адрес и код комнаты. Публичный адрес может открыть игру любому, кто его получил, поэтому не публикуйте его открыто.

Выделенного публичного сервера нет: один из игроков выступает хостом и держит запущенным `server.js`. Закрытие окна сервера завершает сектор.

## Управление

| Клавиша / действие | Команда |
|---|---|
| `W` | Разгон вперёд; удержание более 0,52 секунды включает форсаж |
| `S` | Обратная тяга / торможение |
| `A` | Поворот корпуса влево |
| `D` | Поворот корпуса вправо |
| Мышь | Только направление стрельбы |
| Левая кнопка мыши | Стрельба |
| Поле чата | Сообщения экипажу |
| `1`–`4` у базы | Продажа, ремонт, улучшение орудий, улучшение двигателя |

Внутри сейф-зоны возле базы «Гелиос» стрельба отключена, а пираты не могут нанести урон. Чтобы начать бой, покиньте защитный купол.

## Технические требования

- Node.js 18 или новее и npm.
- Runtime-зависимость: `ws` 8.23.2 (закреплена точной версией в `package.json`).
- Современный браузер с Canvas 2D и WebSocket.
- Порт по умолчанию: `8080` (HTTP + WebSocket upgrade на `/ws`).

Поменять порт можно через переменную среды:

```powershell
$env:PORT=9000; node server.js
```

## Справка по оригинальным механикам

- [Руководство по «Космическим рейнджерам 2: Доминаторы» — Игромания](https://www.igromania.ru/article/1965/Rukovodstvo_i_prohozhdenie_po_%27Kosmicheskie_reyndzhery_2_Dominatory%27.html)
- [Акриновые корпуса — Space Rangers Wiki](https://rangers.fandom.com/ru/wiki/Акриновые_корпуса)

Оригинальные игровые текстуры и модели в проект не включены. Визуальные модели здесь нарисованы заново в Canvas и лишь стилистически отсылают к космическим корпусам оригинала.

## Публикация на Ubuntu-сервер через SSH и Git (Windows BAT)

В архив добавлен `deploy-predel.bat`. Он запускается обычным двойным щелчком или из `cmd`/PowerShell и не требует Windows PowerShell-скрипта. BAT-файл должен лежать в этой папке рядом с `server.js`, `game.js`, `ships.js`, `index.html` и `style.css`.

Скрипт:

- подключается к Ubuntu по SSH с указанным портом (по умолчанию `2222`);
- автоматически устанавливает на Ubuntu Git и Node.js 26, если Node.js отсутствует (для установки нужен пользователь с `sudo` или вход по `root`);
- создаёт приватный bare Git-репозиторий `~/git/predel.git` и рабочую папку `~/apps/predel`;
- настраивает системный `systemd`-сервис `predel.service`, который поднимается после перезагрузки;
- отправляет файлы игры через `git push`; последующие запуски BAT отправляют обновления и перезапускают сервер.

На Windows необходимы Git for Windows и Windows OpenSSH Client (`ssh`, `scp`). При использовании SSH-ключа его путь можно передать пятым параметром.

Запуск из `cmd` или PowerShell:

```bat
deploy-predel.bat 203.0.113.10 ubuntu 2222 8080
```

С SSH-ключом:

```bat
deploy-predel.bat 203.0.113.10 ubuntu 2222 8080 "C:\Users\YOUR_NAME\.ssh\id_ed25519"
```

Можно запустить BAT без параметров: он спросит IP/домен и SSH-пользователя, а SSH-порт предложит `2222`. Игровой порт по умолчанию — `8080`.

После успешной публикации игра будет доступна по адресу `http://IP_СЕРВЕРА:8080`. Откройте входящий TCP-порт `8080` в UFW и/или firewall панели хостинга. SSH-порт `2222` и игровой порт `8080` независимы; BAT не меняет настройки SSH и не открывает firewall автоматически.

Полезные команды на Ubuntu:

```bash
sudo systemctl status predel
sudo journalctl -u predel -f
sudo systemctl restart predel
```

При первом подключении SSH может попросить подтвердить fingerprint сервера. Не подтверждайте его, если он не соответствует вашему серверу. Не передавайте никому приватный SSH-ключ.


## Version 0.5.5 — HD ships, smooth steering and regeneration

### Visuals and movement
- The interceptor was replaced with a high-resolution transparent render; the defensive, repair, plasma and missile hulls are now 1600×1000 scalable SVG models with metallic armor plates, cockpit glass, engine nozzles and hull-specific silhouettes.
- Client rendering now interpolates both position and heading between the previous and current 80 ms server snapshots, using shortest-arc angle interpolation to avoid rotation snapping at the ±π boundary.
- Server yaw uses a smoothed angular velocity rather than an immediate fixed turn step.
- Engine exhaust is animated as layered turbulent plasma with a bright core and moving filaments. Engine tiers recolor and enlarge the exhaust; tier 5 is violet and boost lengthens/intensifies it.
- Canvas backing scale may reach 1.5× on high-DPI screens and still adapts downward when frame time degrades.

### Repair upgrade
- Station action `2` now purchases regeneration rather than instantly restoring HP.
- Each repair level adds +0.5 HP/s; maximum repair level is 50.
- Upgrade cost is 100 credits plus 40 credits for each already-owned repair level.
- Regeneration starts after 2.6 seconds without damage. The Repair hull retains its innate +0.65 HP/s bonus, which stacks with station upgrades.
- Added unit tests for repair costs, rate progression, max level and smooth turn acceleration/deceleration.


## Version 0.5.6 — supplied HD hulls, dynamic engines and map shield

- Replaced all five playable hull images with the five user-provided high-resolution transparent renders, mapped in order: Fast, Aegis/Tank, Repair, Combat, Pigamar/Rocket.
- Rotated and trimmed the artwork so the ship nose points along the game's forward (+X) axis. Assets are delivered as high-quality WebP with alpha transparency.
- Kept the shared ship behaviour: smoothed steering/interpolation, weapon projectiles, and tier-based engine plasma. Engine exhaust is now composited above the hull at per-ship nozzle locations; tier 5 remains violet.
- Added a live blue energy barrier around all four world-map edges, with animated waves, emitter marks and travelling pulses. The existing server-side world bounds remain authoritative.
- Fixed purchase feedback so weapon, engine and regeneration purchases animate their own matching station buttons.
- Increased the Canvas backing resolution cap to 2× device pixel ratio (adaptive quality reduction remains enabled) and enabled high-quality image smoothing.
- Added the WebP MIME type and static-asset caching support on the server.


## Version 0.5.7 — top-down hulls and rendering performance

- Replaced all five player hull images with the latest supplied top-down WebP files.
- Normalized the artwork to nose-up / engines-down; the gameplay renderer applies a +90° local sprite offset because server headings are measured from +X. This keeps the visible nose aligned with movement direction.
- Generated trimmed transparent WebP assets to remove large empty margins.
- Kept HD source images for the hangar, while gameplay draws pre-scaled 512px cached canvases.
- Replaced per-frame engine gradients and Bézier geometry with pre-rendered tier-colored plasma bitmaps; animation now uses cheap scale/pulse transforms.
- Reduced ship-selector preview backing canvases from 600×280 to 360×168.
- Capped default high-DPI canvas scale at 1.5x with adaptive quality downscaling to 0.82x under load.

The five hulls retain their established order: fast, aegis/tank, repair, combat, pigamar/rocket.


## Performance notes — 0.5.7

The five previous hull files totalled 2,025,466 bytes; the replacement WebP files total 1,030,744 bytes (49.1% fewer bytes). Their summed decoded pixel count is also 47.9% lower.

Gameplay no longer draws the full HD source on every frame: each hull is decoded once and copied into a 512px-maximum canvas texture. The hangar retains the HD source for large previews. Ship-card preview backing stores were reduced from 600×280 to 360×168 (64% fewer backing pixels).

Engine plume gradients and filament paths are generated once per colour tier and reused as bitmaps. Each animation frame now only performs transforms and `drawImage` calls for the cached plume. High-DPI rendering is capped at 1.5× and dynamically reduces to 0.82× if frame time remains poor.

Actual FPS depends on the player's GPU, browser, display resolution and number of visible entities; this build has not been benchmarked on the user's VPS or gaming PC.


## Версия 0.5.9 — поле границы и HD-модели

- Пять последних top-down изображений подключены в прежнем порядке: быстрый, танк, ремонтник, боевой, ракетный.
- Все корпуса обрезаны по прозрачной области и повёрнуты носом вверх без уменьшения исходного пиксельного разрешения.
- Игровой Canvas использует полноразмерные изображения; 512px gameplay downscale удалён.
- Перерисовка энергетического периметра оптимизирована: кэшированная повторяющаяся текстура и предварительно нарисованные импульсы вместо длинных shadowBlur/Bezier/gradient проходов.
- Убран полноразмерный радиальный градиент сейф-зоны с каждого кадра.
- Адаптивное качество Canvas быстрее снижает backing resolution при очень медленных кадрах, сохраняя исходные HD текстуры.


### 0.5.9 — снижение нагрузки поля и возврат HD-текстур

- Энергетическое поле границы мира переведено на один кэшированный повторяющийся CanvasPattern и заранее созданные спрайты импульсов вместо per-frame Bezier-сэмплов, длинных `shadowBlur`-проходов и градиентов.
- Убран радиальный градиент-заливка большой сейф-зоны с каждого кадра; сохранены читаемые кольцевые контуры.
- Эффекты выстрелов теперь используют кэшированные спрайты пуль/ракет, а не создают линейный и радиальный градиент для каждого снаряда на каждом кадре.
- Пять последних моделей 1920×1080 обработаны без уменьшения пиксельного содержимого: альфа-обрезка, поворот на 180° и сохранение в WebP высокого качества. Нос направлен вверх, двигатели вниз.
- Для боевого процесса используется полный исходный WebP, без промежуточного 512px gameplay canvas.
- Адаптация backing scale Canvas стала быстрее реагировать на длинные кадры (пороговые значения 38/75 мс, диапазон масштаба 0.65–1.25).


Проверка 0.5.9: `npm run check`, `node test/ship-upgrades.js`, `node test/ship-assets.js` и `node test/render-performance.js` проходят. Для полного `npm test` сначала установи зависимость `ws` командой `npm install`; WebSocket smoke-тест требует установленный пакет из `package.json`. FPS на целевом компьютере без реального прогона не гарантируется.


## Version 0.5.11 — HUD null-reference fix

Fixed the blank-game crash after room entry. The 0.5.10 HUD redesign removed the `wave-tag` element, but `renderHud()` still wrote to it on every realtime update. The stale write is removed; the wave remains part of authoritative server state but is no longer written to a removed DOM node.

Added `test/dom-contract.js`, which checks duplicate HTML ids, verifies every required literal `$("id")` reference in `game.js` exists in `index.html`, and explicitly guards the removed `wave-tag` regression. Run `npm test` or `npm run check`.


## Version 0.5.12 — responsive UI

- Added responsive hangar and in-game HUD layouts for desktop, tablet, portrait phones and landscape phones.
- Station purchase panel is now compact: four 2-column action cards retain their icons, effect descriptions, levels and prices.
- Layout respects mobile safe-area insets and reduced-motion preferences.
- Added `test/responsive-ui.js` for purchase-card content and responsive-layout contracts.


## Версия 0.5.13 — минималистичная панель покупок и подсказки управления

- Панель станции показывает только четыре карточки: продажа руды, регенерация корпуса, улучшение орудий и двигателя. В каждой карточке сохранены иконка, название, описание эффекта и цена/следующий уровень.
- Заголовок станции, легенда цветов выстрелов и вспомогательная подпись скрыты из видимой панели покупок.
- Удалён блок «Происхождение бонуса» из профиля выбранного корабля в главном меню.
- Подсказки управления в главном меню разделены на «Полёт и бой» и «Покупки у станции». Отображаемые клавиши генерируются из текущих назначений управления.
- Добавлен тест `test/menu-upgrade-layout.js`, проверяющий 4 карточки, наличие иконок/описаний/цен, удаление ship-detail и динамическое разделение подсказок.
- Спрайты кораблей не изменялись.


## Update 0.5.15 — menu background and HUD sizing

- Main menu background uses the supplied purple deep-space artwork (`menu-purple-space.webp`).
- Removed the station/base preview canvas and shield ring from the main menu; the selected ship is displayed alone.
- Removed the navigation section title from the left menu.
- Flight and station-purchase controls are listed one action per line and still reflect user key bindings.
- Reduced the selected-ship description text by 20% at desktop/tablet/mobile breakpoints.
- Increased the in-flight ship status card and radar presentation; radar backing resolution is 247×195 (from 190×150).
- Added `test/menu-background-hud.js` to the test suite.


## Режим «Осада Гелиоса» (0.5.16)

Выберите «Режимы игры» под кнопкой одиночной игры и запустите «Осаду Гелиоса». Режим поддерживает до 8 пилотов: нужно отбить 15 волн, а затем уничтожить босса «Пожиратель Гелиоса». База имеет серверное здоровье; если оно падает до нуля — оборона проиграна. Для кооператива создатель отправляет друзьям код комнаты.


## Version 0.5.17 — lightweight world boundary

The animated outer world field has been replaced by a static cyan-blue line. The line is drawn only when a world edge intersects the viewport and uses one Canvas path and one stroke. No animated pulses, gradients, patterns, particles, shadows, or per-frame image blits are used for the world perimeter. Ship sprites and all other visual assets remain unchanged.


## Управление 0.5.18

- S (по умолчанию) включает автоматический разворот на 180° с сохранением скорости и переходом на движение в обратном направлении.
- Пробел (по умолчанию) — экстренная остановка с мгновенным обнулением скорости. Клавишу можно переназначить в настройках управления.
- На сенсорном экране доступна отдельная кнопка «СТОП».
- Неудачные покупки отображаются в центральном прозрачном уведомлении на 1,5 секунды, не перехватывающем клики.
