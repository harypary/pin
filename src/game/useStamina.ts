import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { getStamina, saveStamina } from './storageHelper';

const MAX_STAMINA = 5;
const RECOVERY_MS = 10 * 60 * 1000; // 10分に1回復

export function useStamina() {
    const [stamina, setStamina] = useState(MAX_STAMINA);
    const [nextRecoveryMs, setNextRecoveryMs] = useState(0);
    const staminaRef = useRef(MAX_STAMINA);
    const lastTimeRef = useRef(Date.now());

    const recalculate = useCallback(async () => {
        const saved = await getStamina();
        const now = Date.now();
        const elapsed = now - saved.lastTime;
        const gained = Math.floor(elapsed / RECOVERY_MS);
        const newCount = Math.min(MAX_STAMINA, saved.count + gained);
        const newLastTime = gained > 0 ? saved.lastTime + gained * RECOVERY_MS : saved.lastTime;

        staminaRef.current = newCount;
        lastTimeRef.current = newLastTime;
        setStamina(newCount);

        if (newCount < MAX_STAMINA) {
            const remaining = RECOVERY_MS - (now - newLastTime);
            setNextRecoveryMs(Math.max(0, remaining));
        } else {
            setNextRecoveryMs(0);
        }

        if (gained > 0) {
            await saveStamina(newCount, newLastTime);
        }
    }, []);

    // 初回ロード + フォアグラウンド復帰時に再計算
    useEffect(() => {
        recalculate();
        const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
            if (state === 'active') recalculate();
        });
        return () => sub.remove();
    }, [recalculate]);

    // 毎秒カウントダウン更新
    useEffect(() => {
        const interval = setInterval(() => {
            if (staminaRef.current >= MAX_STAMINA) {
                setNextRecoveryMs(0);
                return;
            }
            const now = Date.now();
            const elapsed = now - lastTimeRef.current;
            if (elapsed >= RECOVERY_MS) {
                recalculate();
            } else {
                setNextRecoveryMs(RECOVERY_MS - elapsed);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [recalculate]);

    const consumeStamina = useCallback(async (): Promise<boolean> => {
        if (staminaRef.current <= 0) return false;
        const now = Date.now();
        const wasMax = staminaRef.current === MAX_STAMINA;
        staminaRef.current -= 1;
        const newLastTime = wasMax ? now : lastTimeRef.current;
        lastTimeRef.current = newLastTime;
        setStamina(staminaRef.current);
        if (staminaRef.current < MAX_STAMINA) {
            setNextRecoveryMs(RECOVERY_MS);
        }
        await saveStamina(staminaRef.current, newLastTime);
        return true;
    }, []);

    const refillStamina = useCallback(async () => {
        staminaRef.current = MAX_STAMINA;
        lastTimeRef.current = Date.now();
        setStamina(MAX_STAMINA);
        setNextRecoveryMs(0);
        await saveStamina(MAX_STAMINA, lastTimeRef.current);
    }, []);

    return { stamina, maxStamina: MAX_STAMINA, nextRecoveryMs, consumeStamina, refillStamina };
}
