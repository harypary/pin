# App Store 審査準備ガイド
> Apple App Store 専用。審査通過率を上げるための準備

---

## 必要なもの（チェックリスト）

- [ ] アプリアイコン 1024×1024 PNG（透過なし・角丸なし）
- [ ] スクリーンショット（各デバイスサイズ）
- [ ] プライバシーポリシーURL（公開Webページ）
- [ ] App Store 説明文（日本語 4000文字以内）
- [ ] キーワード（100文字以内）
- [ ] レビュアー向けノート（英語）
- [ ] 年齢レーティング回答

---

## アイコン生成（Python + Pillow）

```python
# pip install Pillow --break-system-packages
from PIL import Image, ImageDraw, ImageFont
import math

def create_icon(output_path, game_title, bg_color, primary_color, accent_color):
    SIZE = 1024
    img = Image.new('RGB', (SIZE, SIZE), bg_color)
    draw = ImageDraw.Draw(img)

    # 背景グラデーション（手動で段階描画）
    for i in range(SIZE):
        alpha = i / SIZE
        r = int(int(bg_color[1:3],16) * (1-alpha*0.3))
        g = int(int(bg_color[3:5],16) * (1-alpha*0.3))
        b = int(int(bg_color[5:7],16) * (1-alpha*0.1))
        draw.line([(0,i),(SIZE,i)], fill=(r,g,b))

    # タイトルテキスト（中央）
    # ※ フォントがない場合はデフォルトフォントで代替
    try:
        font_lg = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 120)
        font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 72)
    except:
        font_lg = ImageFont.load_default()
        font_sm = font_lg

    # ゲームキャラクター（シンプルな図形で表現）
    # ← ゲームごとにカスタマイズ

    img.save(output_path, 'PNG')
    print(f"Icon saved: {output_path}")

# app.json 更新用コマンド（icon.pngをassetsにコピー後）
# "icon": "./assets/icon.png"
```

**アイコンデザイン原則:**
- ゲームの主役（キャラクター・メインオブジェクト）を中央に大きく
- 背景は単色 or シンプルグラデーション
- テキストは最小限（ゲームタイトルのみ、または不要）
- 暗すぎず、明るすぎない

---

## app.json 本番設定（完全版）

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
    "userInterfaceStyle": "dark",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#000000"
    },
    "ios": {
      "supportsTablet": false,
      "bundleIdentifier": "com.{developer}.{slug}",
      "buildNumber": "1",
      "infoPlist": {
        "NSUserTrackingUsageDescription": "より関連性の高い広告を表示するために使用されます。"
      }
    },
    "extra": {
      "eas": { "projectId": "{EAS_PROJECT_ID}" }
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

---

## App Store メタデータテンプレート

### 説明文（4000文字以内）

```
{ゲーム名} — {キャッチコピー（20文字以内）}

{ゲームの核心体験を1〜2文で説明}

【遊び方】
• {操作方法}
• {目標}
• {コツ}

【特徴】
• {テーマ数}種類のビジュアルテーマ
• コインを集めて新しいテーマを解放
• BGM・効果音付き（ON/OFF切替可能）
• スタミナ制で毎日楽しく遊べる
• 広告を見てコインボーナス獲得

【どこまでスコアを伸ばせる？】
{スコアアップのコツや見どころを1文}

完全無料でプレイ開始。
```

### キーワード（100文字ギリギリまで）

**方針:**
- カンマ区切り、スペースなし
- 日本語 + 英語を混在させて最大化
- アプリ名・会社名・他アプリ名は入れない
- 100文字の上限ギリギリまで埋める

**ランゲーム向けキーワードテンプレート（要調整）:**
```
ランゲーム,runner,endless,arcade,jump,dash,obstacle,coins,casual,スコア,
アクション,無限,8bit,retro,game,sprint,hop,pixel,challenge,fun,simple
```
（カンマ含む100文字になるよう調整する）

---

## 年齢レーティング（標準回答）

| 質問 | 回答 |
|------|------|
| 暴力的・露骨 | なし |
| 薬物・アルコール | なし |
| 性的コンテンツ | なし |
| ギャンブル | なし |
| 漫画的暴力 | なし |
| **結果** | **4+** |

---

## レビュアー向けノート（英語テンプレート）

```
REVIEWER NOTES

This is a casual endless runner/[genre] game for all ages.

Key features:
- No login or account required
- No in-app purchases (free-to-play)
- Rewarded ads: Players can optionally watch ads to continue after game over
  or to earn a coin bonus. All ads are voluntary.
- Coin system: Players collect coins to unlock visual themes.
  Coins are earned by playing and optionally doubled by watching rewarded ads.
- Stamina system: Recharges over time (1 charge per 5 minutes, max 3).
  Players can watch an ad to refill instantly.
- Sound: BGM and SE included; on/off toggle available on the home screen.

Ad placements:
1. Banner ad — persistent at the bottom of the title screen
2. Rewarded ad — "Revive" button after game over (max 2 per session)
3. Rewarded ad — "1.5x Coin Bonus" button after game over (once per session)

Privacy: No personal data is collected beyond standard AdMob analytics.
Privacy policy: {URL}

Test account: Not required.

Thank you for reviewing!
```

---

## ビルド・提出コマンド

```bash
# EAS CLI インストール（初回）
npm install -g eas-cli
eas login

# eas.json を生成（初回）
eas build:configure

# ビルド + 自動提出（App Store Connect へ）
eas build --platform ios --profile production --auto-submit

# 提出のみ（ビルド済みの場合）
eas submit --platform ios
```

---

## プライバシーポリシーについて

**既存のゲームのポリシーページを流用可能。** 以下を確認:
- ページが公開状態（誰でも閲覧可能）
- AdMob / Google の広告SDK使用について記載がある
- 開発者の連絡先が記載されている

**Notion ページを使う場合:** 「Share → Publish to web」で公開状態にすること。

---

## よくある審査リジェクト理由と対策

| リジェクト理由 | 対策 |
|---|---|
| プライバシーポリシーURLが無効 | Notionなら公開URLを確認する |
| ATT トラッキング許可ダイアログなし | `NSUserTrackingUsageDescription` を app.json に追加 |
| 広告が強制視聴 | リワード広告は全て任意（スキップ可能）にする |
| アイコンが透過PNG | 透過なしの完全不透明PNGを使う |
| スクリーンショットサイズ不一致 | 6.9" / 6.7" / 6.5" / 5.5" の4サイズを用意 |
