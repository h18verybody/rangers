(() => {
  'use strict';

  const guard = document.getElementById('orientation-guard');
  const lockButton = document.getElementById('orientation-lock-button');
  const status = document.getElementById('orientation-guard-status');
  if (!guard || !lockButton || !status) return;

  const portraitQuery = window.matchMedia('(orientation: portrait)');
  const coarseQuery = window.matchMedia('(pointer: coarse), (hover: none)');
  const hasTouch = () => coarseQuery.matches || Number(navigator.maxTouchPoints || 0) > 0;
  const isPhoneViewport = () => hasTouch() && Math.min(window.innerWidth, window.innerHeight) <= 900;
  const isPortrait = () => portraitQuery.matches || window.innerHeight > window.innerWidth;

  function updateOrientationState() {
    const blocked = isPhoneViewport() && isPortrait();
    document.documentElement.classList.toggle('phone-portrait-blocked', blocked);
    guard.setAttribute('aria-hidden', blocked ? 'false' : 'true');
    if (!blocked) status.textContent = 'Горизонтальный режим включён.';
    return blocked;
  }

  function describeUnsupportedLock() {
    const hasLockApi = Boolean(screen.orientation && typeof screen.orientation.lock === 'function');
    const hasFullscreen = Boolean(document.documentElement.requestFullscreen);
    if (!hasLockApi) {
      status.textContent = 'Этот браузер не поддерживает программную блокировку ориентации. Поверните телефон горизонтально. В установленном PWA-режиме используется альбомная ориентация.';
    } else if (!hasFullscreen) {
      status.textContent = 'Браузер не предоставляет полноэкранный режим для блокировки. Поверните телефон горизонтально вручную.';
    } else {
      status.textContent = 'Браузер не разрешил автоматический поворот. Поверните телефон горизонтально вручную.';
    }
  }

  async function requestLandscapeLock() {
    lockButton.disabled = true;
    lockButton.textContent = 'Включаем…';
    let fullscreenReady = Boolean(document.fullscreenElement);

    // Most mobile browsers permit Screen Orientation locking only in fullscreen
    // or in an installed app. Invoke fullscreen directly from this user gesture.
    if (!fullscreenReady && document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        fullscreenReady = Boolean(document.fullscreenElement);
      } catch (_) {
        fullscreenReady = false;
      }
    }

    let lockSucceeded = false;
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      try {
        await screen.orientation.lock('landscape');
        lockSucceeded = true;
      } catch (_) {
        lockSucceeded = false;
      }
    }

    updateOrientationState();
    if (isPortrait()) {
      if (lockSucceeded) {
        status.textContent = 'Запрос блокировки принят. Если экран ещё не повернулся, поверните телефон боком.';
      } else {
        describeUnsupportedLock();
      }
    } else {
      status.textContent = 'Горизонтальная ориентация включена.';
    }

    lockButton.disabled = false;
    lockButton.textContent = 'Повторить попытку';
  }

  lockButton.addEventListener('click', requestLandscapeLock);
  window.addEventListener('resize', updateOrientationState, { passive: true });
  window.addEventListener('orientationchange', updateOrientationState, { passive: true });
  document.addEventListener('fullscreenchange', updateOrientationState);
  if (screen.orientation && typeof screen.orientation.addEventListener === 'function') {
    screen.orientation.addEventListener('change', updateOrientationState);
  }
  if (typeof portraitQuery.addEventListener === 'function') portraitQuery.addEventListener('change', updateOrientationState);
  else if (typeof portraitQuery.addListener === 'function') portraitQuery.addListener(updateOrientationState);

  updateOrientationState();
})();
