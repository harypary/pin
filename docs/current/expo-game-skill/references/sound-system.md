# BGM / SE 実装ガイド
> expo-av + expo-file-system による base64 埋め込み方式

---

## 設計思想

**音声ファイルをプロジェクトに配置しない。**
Python（numpy）でWAVをプログラム生成 → base64文字列 → App.jsに直接埋め込み → 
expo-file-system でキャッシュに書き出してから expo-av で再生。

**メリット:**
- `assets/sounds/` フォルダが不要
- Expo Go でそのまま動く（外部パッケージ不要）
- 音声のバリエーションをコードで完全制御できる

---

## Pythonによる音声生成テンプレート

```python
# pip install numpy (--break-system-packages)
import numpy as np
import wave, io, base64

SR = 22050  # サンプルレート（軽量化のため44100より下げる）

def make_wav_b64(samples_float):
    samples = np.clip(samples_float, -1, 1)
    samples_i16 = (samples * 32767).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(samples_i16.tobytes())
    return base64.b64encode(buf.getvalue()).decode()

def fade(sig, in_s=0.01, out_s=0.05):
    n = len(sig); out = sig.copy()
    fi = int(in_s*SR); fo = int(out_s*SR)
    if fi > 0: out[:fi] *= np.linspace(0,1,fi)
    if fo > 0 and fo < n: out[-fo:] *= np.linspace(1,0,fo)
    return out

# ── ジャンル別 BGM 生成パターン ──────────────────────────────

def make_bgm_runner():
    """ランゲーム: 8bitループ BPM160 矩形波メロディ"""
    melody = [
        (523.25, 0.25), (587.33, 0.25), (659.25, 0.25), (698.46, 0.25),
        (783.99, 0.5),  (698.46, 0.25), (659.25, 0.25),
        (587.33, 0.25), (523.25, 0.25), (440.00, 0.25), (523.25, 0.25),
        (587.33, 0.5),  (0, 0.25),      (392.00, 0.25),
    ]
    bpm = 160; beat_sec = 60/bpm
    parts = []
    for freq, beats in melody:
        dur = beats * beat_sec
        if freq == 0:
            parts.append(np.zeros(int(SR*dur)))
        else:
            t = np.linspace(0, dur, int(SR*dur), endpoint=False)
            sig = 0.3 * np.sign(np.sin(2*np.pi*freq*t))
            sig += 0.15 * np.sign(np.sin(2*np.pi*(freq/2)*t))
            parts.append(fade(sig, in_s=0.002, out_s=min(0.04, dur*0.3)))
    bgm = np.concatenate(parts)
    return make_wav_b64(np.tanh(bgm * 1.5) * 0.6)

def make_bgm_puzzle():
    """パズル: 穏やか BPM90 サイン波"""
    notes = [(440,0.5),(494,0.5),(523,1.0),(440,0.5),(392,0.5),(440,1.0)]
    bpm = 90; beat_sec = 60/bpm
    parts = []
    for freq, beats in notes:
        dur = beats * beat_sec
        t = np.linspace(0, dur, int(SR*dur), endpoint=False)
        sig = 0.35 * np.sin(2*np.pi*freq*t)
        parts.append(fade(sig, in_s=0.02, out_s=0.1))
    return make_wav_b64(np.concatenate(parts))

def make_bgm_tower():
    """タワー/積み上げ: 軽快 BPM130"""
    notes = [(392,0.25),(440,0.25),(494,0.5),(523,0.25),(494,0.25),(440,0.5)]
    bpm = 130; beat_sec = 60/bpm
    parts = []
    for freq, beats in notes:
        dur = beats * beat_sec
        t = np.linspace(0, dur, int(SR*dur), endpoint=False)
        sig = 0.28 * (np.sign(np.sin(2*np.pi*freq*t)) + 0.4*np.sin(2*np.pi*freq*2*t))
        parts.append(fade(sig, in_s=0.003, out_s=0.05))
    return make_wav_b64(np.concatenate(parts))

# ── SE 生成 ──────────────────────────────────────────────────

def make_jump():
    """上昇スウィープ（汎用ジャンプ音）"""
    dur = 0.18
    t = np.linspace(0, dur, int(SR*dur), endpoint=False)
    freq = 300 * (3 ** (t/dur))
    sig = 0.5 * np.sign(np.sin(2*np.pi*np.cumsum(freq)/SR))
    return make_wav_b64(fade(sig, in_s=0.002, out_s=0.06))

def make_jump_heavy():
    """重いジャンプ（プラットフォーマー向け）"""
    dur = 0.22
    t = np.linspace(0, dur, int(SR*dur), endpoint=False)
    freq = 200 * (2.5 ** (t/dur))
    sig = 0.55 * np.sin(2*np.pi*np.cumsum(freq)/SR)
    sig += 0.15 * np.random.randn(len(t)) * np.exp(-t*12)
    return make_wav_b64(fade(sig, in_s=0.001, out_s=0.08))

def make_die():
    """下降ノイズ（ゲームオーバー）"""
    dur = 0.6
    t = np.linspace(0, dur, int(SR*dur), endpoint=False)
    freq = 400 * ((100/400) ** (t/dur))
    tone = 0.4 * np.sin(2*np.pi*np.cumsum(freq)/SR)
    noise = 0.2 * np.random.randn(len(t))
    env = np.linspace(0.8, 0, len(t)) ** 0.5
    return make_wav_b64(fade((tone + noise) * env, in_s=0.005, out_s=0.08))

def make_coin():
    """2音アルペジオ（コイン取得）"""
    dur = 0.22
    t = np.linspace(0, dur, int(SR*dur), endpoint=False)
    half = len(t)//2
    s1 = 0.5 * np.sin(2*np.pi*1046.5*t[:half])
    s2 = 0.5 * np.sin(2*np.pi*1318.5*t[half:])
    return make_wav_b64(np.concatenate([s1, s2]) * np.exp(-t*8))

def make_place():
    """ブロック設置音"""
    dur = 0.12
    t = np.linspace(0, dur, int(SR*dur), endpoint=False)
    sig = 0.45 * np.sign(np.sin(2*np.pi*220*t))
    env = np.exp(-t * 18)
    return make_wav_b64(fade(sig * env, in_s=0.001, out_s=0.03))

def make_clear():
    """ステージクリア（上昇アルペジオ）"""
    freqs = [523, 659, 784, 1047]
    parts = []
    for f in freqs:
        dur = 0.15
        t = np.linspace(0, dur, int(SR*dur), endpoint=False)
        parts.append(0.4 * np.sin(2*np.pi*f*t) * np.exp(-t*10))
    return make_wav_b64(np.concatenate(parts))
```

---

## App.js への組み込みテンプレート

```javascript
// ── 音声システム ─────────────────────────────────────────────
let Audio = null;
let FileSystem = null;
try { Audio = require('expo-av').Audio; } catch (_) {}
try { FileSystem = require('expo-file-system'); } catch (_) {}

// ★ ここに Python で生成した base64 を貼り付ける
const SOUND_DATA = {
  bgm:  '...base64...',
  jump: '...base64...',
  die:  '...base64...',
  coin: '...base64...',
  // ゲームに必要な SE を追加
};

const SoundBank = {};
const soundEnabled = { value: true };

async function loadSounds() {
  if (!Audio || !FileSystem) return;
  try {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, staysActiveInBackground: false });
    const dir = FileSystem.cacheDirectory + '{gameslug}_sounds/';
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    const configs = {
      bgm:  { loop: true,  vol: 0.55 },
      jump: { loop: false, vol: 0.7  },
      die:  { loop: false, vol: 0.6  },
      coin: { loop: false, vol: 0.8  },
    };
    for (const [key, cfg] of Object.entries(configs)) {
      if (!SOUND_DATA[key]) continue;
      const path = dir + key + '.wav';
      await FileSystem.writeAsStringAsync(path, SOUND_DATA[key], {
        encoding: FileSystem.EncodingType.Base64,
      });
      const { sound } = await Audio.Sound.createAsync(
        { uri: path },
        { isLooping: cfg.loop, volume: cfg.vol, shouldPlay: false },
      );
      SoundBank[key] = sound;
    }
  } catch (e) {
    console.warn('[Sound] load error:', e?.message);
  }
}

async function playSE(key) {
  if (!soundEnabled.value || !SoundBank[key]) return;
  try { await SoundBank[key].setPositionAsync(0); await SoundBank[key].playAsync(); } catch (_) {}
}

async function playBGM() {
  if (!SoundBank.bgm) return;
  try {
    if (soundEnabled.value) { await SoundBank.bgm.setPositionAsync(0); await SoundBank.bgm.playAsync(); }
    else await SoundBank.bgm.pauseAsync();
  } catch (_) {}
}

async function stopBGM() {
  if (!SoundBank.bgm) return;
  try { await SoundBank.bgm.pauseAsync(); } catch (_) {}
}
```

---

## ホーム画面のサウンドON/OFFボタン

```javascript
// TitleScreen 内
const [soundOn, setSoundOn] = useState(GS.soundOn);

useEffect(() => {
  soundEnabled.value = GS.soundOn;
  if (GS.soundOn) playBGM(); else stopBGM();
}, []);

const toggleSound = () => {
  GS.soundOn = !GS.soundOn;
  soundEnabled.value = GS.soundOn;
  setSoundOn(GS.soundOn);
  if (GS.soundOn) playBGM(); else stopBGM();
};

// ボタン（右上に配置）
<TouchableOpacity style={S.soundBtn} onPress={toggleSound}>
  <Text style={S.soundBtnTxt}>{soundOn ? '🔊' : '🔇'}</Text>
</TouchableOpacity>

// スタイル
soundBtn: {
  position: 'absolute',
  top: Platform.OS === 'ios' ? 52 : 32,
  right: 18,
  zIndex: 10,
  backgroundColor: 'rgba(0,0,0,0.45)',
  borderRadius: 22,
  width: 44, height: 44,
  justifyContent: 'center', alignItems: 'center',
},
soundBtnTxt: { fontSize: 22 },
```

---

## 音声サイズの目安

| 音声 | 時間 | base64サイズ |
|------|------|------------|
| BGM (ループ用) | 2〜4秒 | ~100〜200KB |
| ジャンプ SE | 0.2秒 | ~10KB |
| 死亡 SE | 0.6秒 | ~35KB |
| コイン SE | 0.2秒 | ~13KB |

**合計 ~250KB が標準。App全体の肥大化に注意。**
BGMは音楽として完結する最短のループを作り、`isLooping: true` で繰り返す。
