# パフォーマンス最適化ガイド
> React Native ゲームループで30fpsを維持するための鉄則

---

## ゲームループの基本構造

```javascript
// ✅ 正しいゲームループ
// - GS（グローバルオブジェクト）で状態管理
// - setTick の1回呼び出しのみで re-render を起動
// - 重い計算は全てループ内で完結

useEffect(() => {
  if (phase !== 'playing') return;
  loopRef.current = setInterval(() => {
    const g = gs.current;
    if (!g || !g.alive) return;

    // ① 物理演算（直接オブジェクト書き換え）
    g.frameCount++;
    g.scrollX += speed;
    g.playerVY += GRAVITY;
    g.playerY  += g.playerVY;

    // ② 衝突検出

    // ③ エンティティ生成・削除

    // ④ re-render トリガー（これだけ）
    setTick(t => t + 1);
  }, 33); // 33ms ≈ 30fps
  return () => clearInterval(loopRef.current);
}, [phase]);
```

---

## 背景（ThemeBg）の最適化

### 絶対ルール
- `React.memo` でラップする
- `useMemo` で要素生成をテーマ変更時のみ実行
- `overflow:'hidden'` は props でなく `style` に書く（RN の props は無視される）
- 絵文字 Text ノードを使わない → View で代替する

```javascript
// ✅ 正しい ThemeBg
const ThemeBg = React.memo(function ThemeBg({ th, scrollX }) {
  const items = useMemo(() => buildBg(th.dec, SW, GROUND_Y, 1), [th.dec]);
  const offset = -(scrollX * BG_SPEED) % SW;
  return (
    <View style={S.bgContainer}>  {/* overflow:'hidden' はここ */}
      <View style={{ position:'absolute', left: offset,      top:0, width:SW, height:SH }}>{items}</View>
      <View style={{ position:'absolute', left: offset + SW, top:0, width:SW, height:SH }}>{items}</View>
      <View style={{ position:'absolute', left: offset - SW, top:0, width:SW, height:SH }}>{items}</View>
    </View>
  );
});

// bgContainer スタイル
bgContainer: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
```

---

## テーマ背景の粒子数制限

| 要素 | 上限 | 注意 |
|------|------|------|
| 星・雪・泡などの点 | **10個** | View丸で実装 |
| 煙・炎粒子 | **10個** | View丸で実装 |
| 絵文字 Text | **0個** | View組み合わせで代替 |
| 山・木など大型 | 制限なし | 静的なViewは軽い |

**絵文字の代替例:**

```javascript
// ❌ 重い（Textレンダリングコスト高）
e.push(<Text key="snowman">⛄</Text>);

// ✅ 軽い（View組み合わせ）
e.push(
  <View key="snowman" style={{ position:'absolute', ... }}>
    <View style={{ width:20, height:20, borderRadius:10, backgroundColor:'rgba(240,248,255,0.82)' }} />
    <View style={{ width:26, height:26, borderRadius:13, backgroundColor:'rgba(240,248,255,0.82)' }} />
  </View>
);
```

---

## メモリリークの防止

```javascript
// useEffect の cleanup は必須
useEffect(() => {
  loopRef.current = setInterval(tick, 33);
  return () => {
    clearInterval(loopRef.current);
    loopRef.current = null;
  };
}, [phase]);

// 音声も画面離脱時にunload
useEffect(() => {
  return () => {
    Object.values(SoundBank).forEach(s => s?.unloadAsync?.());
  };
}, []);
```

---

## 重いテーマの判定基準と対応

テーマ実装後に以下を確認し、重いと判断したら削除または修正:
1. 実機で明らかにカクつく（30fps→15fps以下）
2. 粒子数が10個を超えている
3. 絵文字テキストを多用している

DashRunner2 で削除したテーマの例:
- ❌ 雪原: 雪片18個の`✻` Text + `⛄` → 削除（代替Viewで軽量版に）
- ❌ 山岳: 星22個 + `🦅` Text → 削除
- ❌ レインボー: キラキラ24個 → 削除

---

## スコア計算とコイン変換の標準式

```javascript
// スコア = フレーム数 / 2（1プレイ平均500〜800想定）
g.score = Math.floor(g.frameCount / 2);

// コイン = スコア × 0.8（30回で次のテーマ解放）
const baseCoins = Math.floor(score * 0.8);
GS.coins += baseCoins;
// 広告視聴でボーナス付与
const bonus = Math.floor(baseCoins * 0.5); // +50%
```

---

## Androidでの追加注意事項

React NativeのAndroidは一般にiOSより描画が遅い。
iOSで30fps維持できていても、Androidでは15〜20fpsになる場合がある。
今回のスキルは **iOS専用（App Store Only）** なので特別な対応は不要。
Androidへの展開時は粒子数をさらに半減すること。
