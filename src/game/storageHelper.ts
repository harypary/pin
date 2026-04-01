import AsyncStorage from '@react-native-async-storage/async-storage';

const HIGH_SCORE_KEY = 'rainbow_bricks_high_score';
const SOUND_ENABLED_KEY = 'rainbow_bricks_sound_enabled';
const STAMINA_KEY = 'wall_hitting_stamina';

// ハイスコアの保存
export async function saveHighScore(score: number): Promise<boolean> {
    try {
        const current = await getHighScore();
        if (score > current) {
            await AsyncStorage.setItem(HIGH_SCORE_KEY, String(score));
            return true; // 新記録
        }
        return false;
    } catch {
        return false;
    }
}

// ハイスコアの取得
export async function getHighScore(): Promise<number> {
    try {
        const val = await AsyncStorage.getItem(HIGH_SCORE_KEY);
        return val ? parseInt(val, 10) : 0;
    } catch {
        return 0;
    }
}

// 効果音設定の保存
export async function saveSoundEnabled(enabled: boolean): Promise<void> {
    try {
        await AsyncStorage.setItem(SOUND_ENABLED_KEY, enabled ? '1' : '0');
    } catch {
        // 無視
    }
}

// 効果音設定の取得
export async function getSoundEnabled(): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(SOUND_ENABLED_KEY);
        return val !== '0'; // デフォルトはON
    } catch {
        return true;
    }
}

// スタミナの保存
export async function saveStamina(count: number, lastTime: number): Promise<void> {
    try {
        await AsyncStorage.setItem(STAMINA_KEY, JSON.stringify({ count, lastTime }));
    } catch {
        // 無視
    }
}

// スタミナの取得
export async function getStamina(): Promise<{ count: number; lastTime: number }> {
    try {
        const val = await AsyncStorage.getItem(STAMINA_KEY);
        if (val) {
            const parsed = JSON.parse(val) as { count?: number; lastTime?: number };
            return {
                count: parsed.count ?? 5,
                lastTime: parsed.lastTime ?? Date.now(),
            };
        }
    } catch {
        // 無視
    }
    return { count: 5, lastTime: Date.now() };
}
