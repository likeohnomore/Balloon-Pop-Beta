BalloonPop.Platform = (() => {
  'use strict';
  function timeout(promise, ms) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('SDK timeout')), ms);
    })]).finally(() => clearTimeout(timer));
  }

  // Доступен без сети на локальном сервере и при открытии index.html двойным щелчком.
  function stub(query) {
    const noop = () => {};
    return {
      local:true, environment:{ i18n:{lang: query.get('lang') || navigator.language} },
      features:{LoadingAPI:{ready:noop}, GameplayAPI:{start:noop, stop:noop}},
      adv:{showFullscreenAdv({callbacks}) { callbacks.onClose(false); }},
      on:noop, off:noop
    };
  }

  class Platform {
    constructor(block) {
      this.block = block;
      this.running = this.sentReady = false;
      this.accountOpen = false;
    }

    async init() {
      const query = new URLSearchParams(location.search);
      try {
        if (window.YaGames) {
          this.sdk = await timeout(window.YaGames.init(), 8000);
        }
      } catch (e) { console.warn('Yandex Games', e); }
      this.sdk ??= stub(query);
      const sdk = this.sdk;
      this.lang = sdk.environment?.i18n?.lang || navigator.language;
      // Подписка до любых запросов сохранений, включая время стартовой рекламы.
      sdk.on?.('game_api_pause', () => this.block('sdk', true));
      sdk.on?.('game_api_resume', () => this.block('sdk', false));
      if (sdk.EVENTS?.ACCOUNT_SELECTION_DIALOG_OPENED && sdk.EVENTS?.ACCOUNT_SELECTION_DIALOG_CLOSED) {
        sdk.on(sdk.EVENTS.ACCOUNT_SELECTION_DIALOG_OPENED, () => {
          this.accountOpen = true;
          this.block('account', true);
        });
        sdk.on(sdk.EVENTS.ACCOUNT_SELECTION_DIALOG_CLOSED, () => location.reload());
      }
      try { this.storage = window.localStorage; } catch {}
      if (sdk.local) return;
      await Promise.all([
        this.acquirePlayer(),
        (async () => {
          try { this.storage = await timeout(sdk.getStorage(), 2500) || this.storage; } catch {}
        })()
      ]);
    }

    async acquirePlayer() {
      try {
        this.player = await timeout(this.sdk.getPlayer(), 3500);
        this.user = this.player.getUniqueID?.() || 'guest';
      } catch { this.player = null; }
    }

    async read() {
      const data = await timeout(this.player.getData(['balloonPopBeta']), 3500);
      return data.balloonPopBeta;
    }

    write(data) {
      return timeout(this.player.setData({balloonPopBeta:data}, true), 6000);
    }

    signal(api, method) {
      try { api?.[method]?.()?.catch?.(() => {}); } catch {}
    }
    ready() {
      if (this.sentReady) return;
      this.sentReady = true;
      this.signal(this.sdk.features?.LoadingAPI, 'ready');
    }
    gameplay(active) {
      if (active === this.running) return;
      this.running = active;
      this.signal(this.sdk.features?.GameplayAPI, active ? 'start' : 'stop');
    }

    fullscreen() {
      const {deviceInfo, screen} = this.sdk;
      if ((deviceInfo?.isMobile?.() || deviceInfo?.isTablet?.()) && screen?.fullscreen?.status === 'off') {
        this.signal(screen.fullscreen, 'request');
      }
    }

    // Вызов только с экрана результатов, до старта нового раунда.
    interstitial() {
      const adv = this.sdk.adv;
      if (!adv?.showFullscreenAdv) return Promise.resolve();
      this.block('ad', true);
      return new Promise(resolve => {
        let closed = false;
        const finish = () => {
          if (closed) return;
          closed = true;
          clearTimeout(timer);
          this.block('ad', false);
          resolve();
        };
        // Если блок уже открыт, ждём его закрытия независимо от длительности.
        const timer = setTimeout(finish, 10000);
        const callbacks = {
          onOpen: () => { if (!closed) clearTimeout(timer); },
          onClose: finish, onError: finish, onOffline: finish
        };
        try { adv.showFullscreenAdv({callbacks})?.catch?.(finish); }
        catch { finish(); }
      });
    }
  }
  return Platform;
})();
