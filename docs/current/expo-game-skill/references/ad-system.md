# 広告設計ガイド
> プレイヤー体験を損なわず収益を最大化する広告戦略

---

## 基本方針

1. **プレイヤーが望むタイミング**にだけリワード広告を見せる（強制しない）
2. バナーは常設するが視認性の低い位置（画面下端）に配置
3. 一度に2つ以上の広告を重ねない
4. 審査でリジェクトされないよう「広告スキップ不可」の実装はしない

---

## 標準広告プレースメント（全ゲーム共通）

### 【必須】バナー広告 — タイトル画面下端

```javascript
// タイトル画面 + ゲームオーバー画面に常設
// 実装はモックで開始し、EAS Buildで本物に差し替え
<View style={S.banner}>
  <Text style={S.bannerTxt}>広告エリア</Text>
  {/* EAS Build後: <BannerAd unitId={getAdId('banner')} size={BannerAdSize.BANNER} /> */}
</View>

// スタイル（画面下端固定）
banner: {
  position: 'absolute', bottom: 0, left: 0, right: 0,
  height: 56,
  backgroundColor: 'rgba(0,0,0,0.76)',
  justifyContent: 'center', alignItems: 'center',
},
```

### 【必須】リワード広告1 — ゲームオーバー後の復活

```javascript
// MAX_REVIVES = 2 (1プレイで最大2回)
{reviveCount < MAX_REVIVES && (
  <TouchableOpacity style={[S.btn, S.btnRevive]} onPress={onRevive}>
    <Text style={S.btnTxt}>📺 広告を見て復活 ({reviveCount+1}/{MAX_REVIVES}回目)</Text>
  </TouchableOpacity>
)}

const onRevive = () => {
  showRewardedAd((earned) => {
    if (earned) {
      setReviveCount(c => c + 1);
      nav(SCR.GAME); // ゲーム再開
    }
  });
};
```

### 【必須】リワード広告2 — コイン1.5倍

```javascript
// ゲームオーバー後に表示。視聴済みなら非表示。
{!multiplied ? (
  <TouchableOpacity style={[S.btn, S.btnCoinBoost]} onPress={onWatchCoinAd}>
    <Text style={S.btnTxt}>📺 広告を見てコイン1.5倍！</Text>
  </TouchableOpacity>
) : (
  <View style={[S.btn, { backgroundColor:'#1A4A1A' }]}>
    <Text style={S.btnTxt}>✅ コイン1.5倍 適用済み！</Text>
  </View>
)}

const onWatchCoinAd = () => {
  setWatching(true);
  showRewardedAd((earned) => {
    setWatching(false);
    if (earned) {
      const bonus = Math.floor(baseCoins * 0.5);
      GS.coins += bonus;
      setMultiplied(true);
      playSE('coin');
    }
  });
};
```

### 【推奨】リワード広告3 — スタミナ0時の全回復

```javascript
// TitleScreen でスタミナが0のとき
const onStart = () => {
  if (GS.stamina <= 0) {
    // 広告を見てスタミナ回復 or そのままゲーム開始
    showRewardedAd((earned) => {
      if (earned) { GS.stamina = MAX_STAMINA; setStamina(MAX_STAMINA); }
    });
    return;
  }
  GS.stamina--;
  nav(SCR.GAME, { resetRevives: true });
};
```

### 【オプション】インタースティシャル — テーマ解放後

```javascript
const doPurchase = () => {
  // テーマ解放処理...
  // 解放完了後にインタースティシャルを表示
  showInterstitialAd(() => {
    setConfirm(null); // モーダルを閉じる
  });
};
```

---

## 収益試算（参考）

| 指標 | 想定値 |
|------|--------|
| DAU | 500〜2,000 |
| 1人当たり広告視聴回数/日 | 2〜4回 |
| リワード eCPM (日本) | ¥200〜600 |
| バナー eCPM (日本) | ¥30〜80 |
| 月間収益試算 (DAU 1,000) | ¥20,000〜80,000 |

**最大化のポイント:**
- リワード広告のeCPMが最も高い → ゲームオーバー後に2回視聴できる設計が効果的
- バナーは露出時間が長い → タイトル画面の滞在時間を増やす（スタミナ制）
- テーマ解放欲求 → コイン収集モチベーション → プレイ継続 → 広告接触増加

---

## 広告統合コード（モック→本番対応）

```javascript
// ──────────────────────────────────────────
// react-native-google-mobile-ads
// Expo Go: モック動作
// EAS Build: 本物のSDK
// ──────────────────────────────────────────
const IS_TEST_AD = false; // 本番モード（開発中はtrue）

const AD_IDS = {
  test: {
    ios_banner:          'ca-app-pub-3940256099942544/2934735716',
    ios_interstitial:    'ca-app-pub-3940256099942544/4411468910',
    ios_rewarded:        'ca-app-pub-3940256099942544/1712485313',
    android_banner:      'ca-app-pub-3940256099942544/6300978111',
    android_interstitial:'ca-app-pub-3940256099942544/1033173712',
    android_rewarded:    'ca-app-pub-3940256099942544/5224354917',
  },
  production: {
    // ← ユーザーがAdMobから取得して記入
    ios_banner:          'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    ios_rewarded:        'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    ios_interstitial:    'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    android_banner:      'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    android_rewarded:    'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    android_interstitial:'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  },
};

const activeAds = IS_TEST_AD ? AD_IDS.test : AD_IDS.production;
const getAdId = (type) =>
  Platform.OS === 'ios' ? activeAds[`ios_${type}`] : activeAds[`android_${type}`];

let MobileAds, RewardedAd, RewardedAdEventType;
try {
  const admob = require('react-native-google-mobile-ads');
  MobileAds = admob.default;
  RewardedAd = admob.RewardedAd;
  RewardedAdEventType = admob.RewardedAdEventType;
  MobileAds().initialize();
} catch (_) {}

function showRewardedAd(callback) {
  if (RewardedAd) {
    const ad = RewardedAd.createForAdRequest(getAdId('rewarded'),
      { requestNonPersonalizedAdsOnly: true });
    const u1 = ad.addAdEventListener(RewardedAdEventType.LOADED, () => ad.show());
    const u2 = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      callback(true); u1(); u2();
    });
    ad.addAdEventListener('adFailedToLoad', () => { callback(false); u1(); u2(); });
    ad.load();
  } else {
    // Expo Go モック
    setTimeout(() => callback(true), 1500);
  }
}
```

---

## AdMob 登録手順（ユーザーへの案内文）

```
【AdMobコンソール操作手順】

1. https://admob.google.com にアクセス
2. 「アプリ」→「アプリを追加」→「iOS」→「アプリ名: {ゲーム名}」
3. 「広告ユニット」→「広告ユニットを追加」で以下3種を作成:
   - {GameName}_Banner_iOS       → バナー形式
   - {GameName}_Rewarded_iOS     → リワード形式
   - {GameName}_Interstitial_iOS → インタースティシャル形式
4. 「アプリの設定」に表示されるアプリID (ca-app-pub-XXXX~XXXXXXXXXX) を控える
5. 各広告ユニットIDをこのチャットに貼り付けてください
```
