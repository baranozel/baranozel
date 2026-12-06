# Jelly Drop: Android (Capacitor) kurulumu

```bash
npm install
npm install @capacitor/core @capacitor/app
npm install -D @capacitor/cli @capacitor/android
npx cap add android          # bir kez
npm run android:sync         # build + cap sync (her değişiklikten sonra)
npm run android:open         # Android Studio'yu açar
```

`capacitor.config.json` hazır (appId: `com.jellydrop.game`, webDir: `dist`). appId'yi kendi paket adınla değiştir.

## Android tarafında yapılacaklar

1. **Dikey kilit**: `android/app/src/main/AndroidManifest.xml` içinde `<activity ...>` etiketine
   `android:screenOrientation="portrait"` ekle. Oyun dikey ekran için tasarlandı.
2. **Yazı tipi (çevrimdışı)**: Fredoka şu an Google Fonts'tan yükleniyor; internet yoksa sistem yuvarlak fontuna düşer.
   Tam çevrimdışı için: `npm i @fontsource/fredoka`, `src/main.ts` en üstüne
   `import '@fontsource/fredoka/latin-600.css'; import '@fontsource/fredoka/latin-ext-600.css';` (500 ve 700 için de aynısı)
   ekle ve `index.html`'deki Google Fonts `<link>` satırlarını sil. (`latin-ext` Türkçe ğ, ş, İ harfleri için gerekli.)
3. **İkon / splash**: `npm i -D @capacitor/assets`, `assets/icon.png` (1024x1024) ve `assets/splash.png` (2732x2732)
   koyup `npx capacitor-assets generate --android`.

## Oyunun mobil için yaptıkları

- Geri tuşu: oyunda duraklatır, duraklatılmışta devam ettirir, game over'da menüye döner, menüde uygulamadan çıkar
  (`@capacitor/app` kuruluysa çalışır). Uygulama arka plana gidince oyun otomatik duraklar.
- Yavaş cihazda çözünürlük ve süslemeler kendiliğinden kademeli düşer.
- Eski WebView'lar için `roundRect` yedeği, boyut değişimi için `ResizeObserver`, çentik / sistem çubuğu için safe-area desteği vardır.
