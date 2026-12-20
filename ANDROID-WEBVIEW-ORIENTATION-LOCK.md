# Жёсткая альбомная ориентация в Android APK (WebView)

Веб-версия из этого архива блокирует игровой интерфейс при портретном положении, запрашивает fullscreen + `Screen Orientation API` и содержит PWA manifest с `orientation: landscape`.

Для настоящей системной блокировки внутри уже собранного Android WebView APK одного веб-архива недостаточно. В Android Studio открой `app/src/main/AndroidManifest.xml`, найди объявление главной Activity и добавь атрибут `android:screenOrientation="landscape"`:

```xml
<activity
    android:name=".MainActivity"
    android:screenOrientation="landscape"
    android:exported="true"
    ...>
    ...
</activity>
```

Сохрани остальные существующие атрибуты и intent-filter. Если имя Activity в проекте другое, используй фактическое имя из его манифеста. Не добавляй вторую Activity — измени ту, которая загружает WebView с игрой.

Затем пересобери APK (`Build > Build Bundle(s) / APK(s) > Build APK(s)`) и установи новую сборку. Обновление только файлов игры на сервере не меняет AndroidManifest уже установленного APK.

Если приложение управляет ориентацией программно, эквивалентная настройка в `MainActivity.onCreate()` — `requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE`; не нужно одновременно добавлять несколько конфликтующих механизмов.
