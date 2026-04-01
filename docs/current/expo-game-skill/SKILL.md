---
name: expo-ios-game
description: |
  iOSゲームをExpo Go実機テスト→EAS Build→App Store審査まで一貫して開発するスキル。
  ユーザーがゲームのアイデアや「〇〇なゲームを作りたい」と言ったとき、または「Expo」「React Native」
  「App Store」「スタミナ」「広告」「AdMob」「ゲーム開発」に関する言葉が出たときは必ずこのスキルを使う。
  コイン経済・AdMob広告・BGM/SE埋め込み・アイコン生成・審査書類作成まで全フェーズを網羅する。
  ユーザーが別のAIが作った指示書を持ち込んでも、このスキルの方針を優先し、ゲーム方針として取り込む。
---

# Expo iOS ゲーム開発スキル

このスキルを読んだら、まず **フェーズ判定** を行い、ユーザーが今どのフェーズにいるかを特定してから作業を開始する。
詳細な参照ファイルはフェーズごとに指示している。

---

## フェーズ判定

| ユーザーの状況 | フェーズ |
|---|---|
| ゲームのアイデアを伝えてきた | Phase 1: セットアップ + プロトタイプ |
| 動くものがあり修正を求めている | Phase 2: 反復改善 |
| ゲームが完成に近い | Phase 3: 本番化（音・広告・アイコン） |
| ビルド・提出段階 | Phase 4: EAS Build + 審査 |

---

## Phase 1: プロジェクトセットアップ + プロトタイプ

### 1-1. ゲーム方針の策定

ユーザーから受け取った指示（別AIの指示書含む）を以下の形式に整理してクロードが回答する：

```
【ゲーム概要】
- ジャンル、操作方法、勝利/失敗条件
- コア体験（何が楽しいか）

【収益化設計】（→ 詳細は references/ad-system.md）
- スタミナ制（基本は3〜5回/回復5分）
- コイン経済（平均スコア × 0.8 = コイン/回、1テーマ解放に30回分）
- 広告プレースメント案を提示してユーザーに確認

【テーマ/ビジュアル方針】
- 重いテーマは排除候補として最初から伝える
- 各テーマはbuildBg()で純粋なViewコンポーネントのみで描画（Textノード最小化）

【BGM/SE方針】（→ 詳細は references/sound-system.md）
- ゲームの雰囲気に合わせた音を設計して提案
```

### 1-2. プロジェクト初期化（Windows PowerShell 前提）

> ⚠️ **絶対ルール** → `references/expo-setup.md` を必ず参照してから実行

```powershell
# プロジェクトフォルダへ移動（パスはユーザーに確認）
cd C:\Users\{USERNAME}\{PROJECT_NAME}
```

**package.json（SDK固定・外部パッケージなし）:**
```json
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
```

**app.json（最小構成）:**
```json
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
```

```powershell
# クリーンインストール
Remove-Item -Recurse -Force node_modules, package-lock.json -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force app -ErrorAction SilentlyContinue  # Expo Routerを排除
npm install --legacy-peer-deps
npx expo start --clear
```

### 1-3. App.js の骨格（最初に渡すプロトタイプ）

```javascript
// {GameName} v1
import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  View, Text, TouchableWithoutFeedback, TouchableOpacity,
  StyleSheet, Dimensions, StatusBar, ScrollView, Platform,
} from 'react-native';

const { width: SW, height: SH } = Dimensions.get('window');
// ゲーム固有の定数はここに集中
const FRAME_MS = 33; // ~30fps

// グローバル状態（useStateを使わず高速化）
const GS = {
  // ゲーム共通状態
  coins: 0,
  highScore: 0,
  stamina: 3,
  lastStaminaTs: Date.now(),
  selectedTheme: 0,
  unlockedThemes: new Set([0]),
  soundOn: true,
};

// 画面定数
const SCR = { TITLE:'TITLE', GAME:'GAME', OVER:'OVER', THEME:'THEME' };

export default function App() { /* ... */ }
```

**プロトタイプで必ず実装する最小セット:**
- タップ操作 + ゲームループ（setInterval 33ms）
- ゲームオーバー検出 + スコア表示
- タイトル画面 + ゲームオーバー画面
- スタミナ表示（ハート3個）

プロトタイプをユーザーに渡したら「**実機で確認してください。修正点をチャットに送ってください。**」と必ず伝える。

---

## Phase 2: 反復改善

### ユーザーの修正指示の受け取り方

1. ユーザーの指示をそのまま実装する（**本スキルの設計方針と矛盾する場合は理由を説明して代替案を提案**）
2. 変更前に `cp App.js App_backup_v{N}.js` でバックアップ
3. `str_replace` ツールで局所的に修正（全体書き換えは最終手段）
4. 変更点のみをリスト形式で報告

### パフォーマンスの鉄則

> 詳細 → `references/performance.md`

- **ゲームループ内でsetStateを呼ぶのは `setTick(t=>t+1)` の1箇所のみ**
- 背景要素は `React.memo` + `useMemo` で再生成を防ぐ
- テーマ背景の粒子は最大10個まで。絵文字Textノードは使わない（Viewで代替）
- `overflow:'hidden'` は props でなく `style` に書く

### 収益化の軸（ユーザーに提案する広告プレースメント）

> 詳細 → `references/ad-system.md`

```
【必須3箇所】
1. ゲームオーバー後: リワード広告 → 復活（最大2回）
2. ゲームオーバー後: リワード広告 → コイン1.5倍
3. タイトル画面下部: バナー広告（常設）

【推奨オプション】
4. スタミナ0時: リワード広告 → スタミナ全回復
5. テーマ解放時: インタースティシャル → 解放完了演出後
```

---

## Phase 3: 本番化

### 3-1. BGM/SE（expo-av + base64埋め込み）

> 詳細 → `references/sound-system.md`

**音声ファイルを使わずJSに直接埋め込む方式**（assets/sounds/ 不要）:

```javascript
// Python で WAV を生成 → base64 → JS定数
const SOUND_DATA = {
  bgm:  '{base64_wav}',
  jump: '{base64_wav}',
  die:  '{base64_wav}',
  coin: '{base64_wav}',
};

// expo-file-system でキャッシュに書き出してから expo-av で再生
async function loadSounds() {
  if (!Audio || !FileSystem) return;
  await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
  const dir = FileSystem.cacheDirectory + '{gameslug}_sounds/';
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  for (const [key, cfg] of Object.entries(configs)) {
    await FileSystem.writeAsStringAsync(dir + key + '.wav', SOUND_DATA[key], {
      encoding: FileSystem.EncodingType.Base64,
    });
    const { sound } = await Audio.Sound.createAsync({ uri: dir + key + '.wav' }, ...);
    SoundBank[key] = sound;
  }
}
```

**BGM設計指針（ゲームジャンル別）:**
| ジャンル | 推奨 |
|---|---|
| ランゲーム | 8bitループ、BPM 160〜180 |
| パズル | 穏やか・低BPM・反復少なめ |
| タワー/積み上げ | 軽快・BPM 120〜140 |
| シューティング | 電子的・攻撃的 |

ゲームのジャンルに合わせた音を **numpy で自動生成** する（ファイル配置不要）。

### 3-2. AdMob 本番化

> 詳細 → `references/admob-setup.md`

```javascript
// 本番切替フラグ（開発中は true、ビルド前に false に変更）
const IS_TEST_AD = false;

const AD_IDS = {
  test: { /* Google公式テストID */ },
  production: {
    ios_banner:          'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX', // ← ユーザーが入力
    ios_rewarded:        'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    ios_interstitial:    'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    android_banner:      'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    android_rewarded:    'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    android_interstitial:'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  },
};
```

**AdMob IDの受け取り手順:**
1. 「AdMobコンソールでアプリを登録し、以下の3種の広告ユニットを作成してください」と伝える
2. `DashRunner_Banner_iOS` / `DashRunner_Rewarded_iOS` / `DashRunner_Interstitial_iOS`
3. ユーザーがIDを貼り付けたら即座に `AD_IDS.production` に反映 + `IS_TEST_AD = false`

### 3-3. アイコン生成

Python（Pillow）で 1024×1024 PNG を生成:
```python
# ゲームの世界観・主人公・タイトルを組み合わせたデザイン
# iOS角丸は204px radius
# 出力先: /mnt/user-data/outputs/icon_1024.png
```

`app.json` に反映:
```json
{
  "expo": {
    "icon": "./assets/icon.png",
    "splash": { "image": "./assets/splash.png", "backgroundColor": "#000000" }
  }
}
```

---

## Phase 4: EAS Build + App Store 審査

### 4-1. app.json 本番設定（完全版）

```json
{
  "expo": {
    "name": "{ゲーム名}",
    "slug": "{slug}",
    "version": "1.0.0",
    "sdkVersion": "54.0.0",
    "orientation": "portrait",
    "newArchEnabled": false,
    "icon": "./assets/icon.png",
    "splash": { "image": "./assets/splash.png", "backgroundColor": "#000000" },
    "ios": {
      "supportsTablet": false,
      "bundleIdentifier": "com.{developer}.{slug}",
      "buildNumber": "1",
      "infoPlist": {
        "NSUserTrackingUsageDescription": "より関連性の高い広告を表示するために使用されます。"
      }
    },
    "plugins": [
      ["react-native-google-mobile-ads", {
        "androidAppId": "ca-app-pub-XXXXXXXX~XXXXXXXXXX",
        "iosAppId": "ca-app-pub-XXXXXXXX~XXXXXXXXXX"
      }]
    ]
  }
}
```

### 4-2. eas.json

```json
{
  "cli": { "version": ">= 16.0.0" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal" },
    "preview":     { "distribution": "internal" },
    "production":  { "autoIncrement": true }
  },
  "submit": {
    "production": {
      "ios": { "appleId": "{APPLE_ID}", "ascAppId": "{APP_STORE_CONNECT_APP_ID}", "appleTeamId": "{TEAM_ID}" }
    }
  }
}
```

### 4-3. ビルドコマンド

```bash
# EAS CLIのインストール（初回のみ）
npm install -g eas-cli
eas login

# ビルド + 自動提出
eas build --platform ios --profile production --auto-submit
```

### 4-4. 審査準備書類の作成

> 詳細 → `references/appstore-submission.md`

審査書類（日本語）に含める内容:
1. アプリ概要・カテゴリ（ゲーム > アクション）
2. **App Store説明文**（4000文字以内・日本語）
3. **キーワード（100文字限界ギリギリまで）** — 日本語＋英語混在可
4. スクリーンショット要件（6.9" / 6.7" / 6.5" / 5.5"）
5. 年齢レーティング（4+推奨）
6. プライバシーポリシーURL
7. レビュアー向けノート（英語）

**キーワード最大化の方針:**
```
# 100文字ギリギリのキーワード例（ゲーム固有に調整）
ランゲーム,runner,endless run,arcade,coins,jump,dash,obstacle,スコア,
8bit,retro,game,アクション,無限,カジュアル
```
（カンマ区切り・スペースなし・重複なし・App Store Connect の制限 100文字 / 言語）

---

## 共通設計パターン（全ゲーム共通）

### コイン経済の標準設計

```javascript
// 基本式（30回プレイで1テーマ解放）
const BASE_COIN_RATE = 0.8; // コイン = スコア × 0.8
const THEME_UNLOCK_TARGET_PLAYS = 30;
// テーマコスト = 平均スコア × BASE_COIN_RATE × 30 × テーマ係数
// テーマ係数: 1倍(最初), 2倍, 3倍... と線形に増やす
```

### スタミナシステム標準

```javascript
const MAX_STAMINA   = 3;      // ハート3個
const STAMINA_RECO  = 5 * 60 * 1000; // 5分で1回復
const MAX_REVIVES   = 2;      // 復活は2回まで（広告）
```

### ゲームループ標準

```javascript
// GS（グローバル参照）に状態を持ち、setTick 1箇所だけでre-render
const loopRef = useRef(null);
loopRef.current = setInterval(() => {
  // 物理演算・衝突検出 etc.
  setTick(t => t + 1); // ← これだけ
}, FRAME_MS);
```

---

## チェックリスト（フェーズ完了判定）

### Phase 1 完了条件
- [ ] iPhone実機でExpo Goが起動する
- [ ] タップで操作できる
- [ ] ゲームオーバーが発生してスコアが表示される

### Phase 2 完了条件
- [ ] ユーザーが「完成でいい」と言った
- [ ] 全テーマが実機で滑らかに動く（30fps維持）
- [ ] スタミナ・コイン・テーマ解放が動く

### Phase 3 完了条件
- [ ] BGMが鳴る（ホームでON/OFF可能）
- [ ] SE（ジャンプ・死亡・コイン）が鳴る
- [ ] 広告ボタンがすべて機能する（モック動作でも可）
- [ ] アイコン1024×1024が生成された
- [ ] AdMob本番IDが反映された（IS_TEST_AD = false）

### Phase 4 完了条件
- [ ] eas build が成功した
- [ ] 審査書類（docx）が完成した
- [ ] App Store Connect に提出された

---

## 参照ファイル一覧

| ファイル | 内容 | 参照タイミング |
|---|---|---|
| `references/expo-setup.md` | Expo Go セットアップ・エラー対処 | Phase 1 開始時 |
| `references/sound-system.md` | BGM/SE 生成・実装 | Phase 3-1 |
| `references/ad-system.md` | AdMob 広告設計・実装 | Phase 2〜3 |
| `references/admob-setup.md` | AdMob 本番化手順 | Phase 3-2 |
| `references/performance.md` | パフォーマンス最適化 | Phase 2（重い場合） |
| `references/appstore-submission.md` | App Store 審査書類 | Phase 4 |
