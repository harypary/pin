# Expo Go セットアップ完全ガイド
> DashRunner2開発で実際に発生した全エラーと対処法を収録

---

## 鉄則（必ず守る）

| ❌ NG | ✅ OK |
|---|---|
| `npx create-expo-app@latest` | 手動でpackage.json作成 |
| `npx expo-cli start` | `npx expo start --clear` |
| 外部ネイティブパッケージ | expo組み込みのみ |
| ホームディレクトリでnpm install | プロジェクトフォルダで実行 |
| `newArchEnabled: true` | `newArchEnabled: false` |
| `"main": "node_modules/expo/AppEntry.js"` | `"main": "index.js"` |

---

## 動作確認済み構成（2026年2月 / Expo Go SDK 54）

```
プロジェクト/
├── App.js          ← react-native + expo組み込みのみ
├── index.js
├── package.json    ← expo ~54.0.0, rn 0.76.9
├── app.json        ← newArchEnabled: false
└── babel.config.js
```

**expo-av / expo-file-system はExpo Goで動作する（外部ネイティブではない）**

**使用禁止パッケージ（Expo Goでクラッシュ）:**
- `react-native-webview`
- `@react-native-async-storage/async-storage`
- `expo-haptics`
- `react-native-safe-area-context`
- `@shopify/react-native-skia`
- `react-native-google-mobile-ads`（EAS Build専用 / Expo GoはモックSDKで代替）

---

## 新規プロジェクト作成（PowerShell）

```powershell
# 1. フォルダ移動（必ず確認）
cd C:\Users\{USERNAME}\{PROJECT_NAME}

# 2. package.json
@'
{
  "name": "{slug}",
  "version": "1.0.0",
  "main": "index.js",
  "scripts": { "start": "expo start" },
  "dependencies": {
    "expo": "~54.0.0",
    "react": "18.3.1",
    "react-native": "0.76.9",
    "expo-status-bar": "~2.0.0",
    "expo-av": "~15.0.0",
    "expo-file-system": "~18.0.0"
  },
  "devDependencies": { "@babel/core": "^7.25.2" },
  "private": true
}
'@ | Set-Content package.json -Encoding UTF8

# 3. app.json
@'
{
  "expo": {
    "name": "{ゲーム名}",
    "slug": "{slug}",
    "version": "1.0.0",
    "sdkVersion": "54.0.0",
    "orientation": "portrait",
    "newArchEnabled": false,
    "ios": { "supportsTablet": false }
  }
}
'@ | Set-Content app.json -Encoding UTF8

# 4. babel.config.js
@'
module.exports = function(api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
'@ | Set-Content babel.config.js -Encoding UTF8

# 5. index.js
@'
import { registerRootComponent } from 'expo';
import App from './App';
registerRootComponent(App);
'@ | Set-Content index.js -Encoding UTF8

# 6. クリーンインストール（必ずapp/フォルダも消す）
Remove-Item -Recurse -Force node_modules, package-lock.json -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force app -ErrorAction SilentlyContinue
npm install --legacy-peer-deps

# 7. 起動
npx expo start --clear
```

---

## エラー別対処法

### エラー1: SDK バージョン不一致（最頻出）
```
ERROR: Project is incompatible with this version of Expo Go
```
→ package.json の expo を `~54.0.0`、react-native を `0.76.9` に固定

### エラー2: PlatformConstants could not be found
```
TurboModuleRegistry.getEnforcing(...): 'PlatformConstants' could not be found
```
→ 外部ネイティブパッケージを使っている。依存関係を確認して削除

### エラー3: react-native バージョン競合
```
npm error: Found: react-native@0.84.0
```
→ プロジェクトフォルダで `npm install --legacy-peer-deps` を実行

### エラー4: Unable to resolve "./App" from "index.js"
→ App.jsが存在しない。ファイルを確認・再作成

### エラー5: Welcome画面が表示される
→ `app/` フォルダが存在する。`Remove-Item -Recurse -Force app` で削除

### エラー6: 古いexpo-cliが干渉
```
WARNING: The legacy expo-cli does not support Node +17
```
→ `npx expo start --clear` を使う（`expo start` は使わない）

---

## 実機テスト チェックリスト

- [ ] PCとiPhoneが**同じWi-Fi**に接続
- [ ] `npx expo start --clear` でQRコード表示
- [ ] iPhoneの**標準カメラ**でQRコードを読み取る
- [ ] `app/` フォルダが存在しない
- [ ] App.jsに外部ネイティブパッケージのimportがない

---

## AdMob の Expo Go 対応方針

`react-native-google-mobile-ads` は EAS Build 専用。Expo Go では以下のモック実装で代替:

```javascript
// try-catchでSDKの有無を判定し、なければモック動作
let RewardedAd, RewardedAdEventType;
try {
  const admob = require('react-native-google-mobile-ads');
  RewardedAd = admob.RewardedAd;
  RewardedAdEventType = admob.RewardedAdEventType;
} catch (_) {}

function showRewardedAd(callback) {
  if (RewardedAd) {
    // 本物のSDK
    const ad = RewardedAd.createForAdRequest(getAdId('rewarded'), ...);
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => callback(true));
    ad.load();
  } else {
    // Expo Go用モック: 1.5秒後に成功
    setTimeout(() => callback(true), 1500);
  }
}
```

これにより、**Expo Goで開発しながら広告フローを完全にテスト**できる。
