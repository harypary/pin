import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Easing,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { showRewardedAd } from '../game/AdManager';
import { getHighScore } from '../game/storageHelper';
import { useStamina } from '../game/useStamina';

const { width: SW, height: SH } = Dimensions.get('window');

// --- 虹色の配列 ---
const RAINBOW = ['#FF5252', '#FF9100', '#FFEA00', '#69F0AE', '#40C4FF', '#E040FB'];

// ---- Background Layers ----
const BackgroundLayers = React.memo(() => {
    const layer1Opacity = useRef(new Animated.Value(0.6)).current;
    const layer2Opacity = useRef(new Animated.Value(0.4)).current;

    useEffect(() => {
        const anim1 = Animated.loop(
            Animated.sequence([
                Animated.timing(layer1Opacity, { toValue: 0.85, duration: 3500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(layer1Opacity, { toValue: 0.3, duration: 3500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ]),
        );
        const anim2 = Animated.loop(
            Animated.sequence([
                Animated.timing(layer2Opacity, { toValue: 0.55, duration: 4500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(layer2Opacity, { toValue: 0.15, duration: 4500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ]),
        );
        anim1.start();
        anim2.start();
        return () => {
            anim1.stop();
            anim2.stop();
        };
    }, [layer1Opacity, layer2Opacity]);

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0D0D1A' }]} />
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#1A1A3E', opacity: layer1Opacity }]} />
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#1E0030', opacity: layer2Opacity, top: SH * 0.4 }]} />
        </View>
    );
});

// ---- Particle System ----
const PARTICLE_COLORS = ['#82AAFF', '#C792EA', '#FFAB40', '#FF5252', '#69F0AE'];

interface ParticleData {
    id: number;
    color: string;
    size: number;
    startX: number;
    startY: number;
}

const Particle = React.memo(({ particle }: { particle: ParticleData }) => {
    const posAnim = useRef(new Animated.ValueXY({ x: particle.startX, y: particle.startY })).current;
    const opacityAnim = useRef(new Animated.Value(0.1)).current;

    useEffect(() => {
        const targets = Array.from({ length: 6 }, () => ({
            x: Math.random() * SW,
            y: Math.random() * SH,
        }));

        const posLoop = Animated.loop(
            Animated.sequence(
                targets.map(t =>
                    Animated.timing(posAnim, {
                        toValue: t,
                        duration: 4000 + Math.random() * 6000,
                        easing: Easing.linear,
                        useNativeDriver: true,
                    }),
                ),
            ),
        );

        const opacityLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(opacityAnim, {
                    toValue: 0.9,
                    duration: 1200 + Math.random() * 1200,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(opacityAnim, {
                    toValue: 0.1,
                    duration: 1200 + Math.random() * 1200,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ]),
        );

        posLoop.start();
        opacityLoop.start();
        return () => {
            posLoop.stop();
            opacityLoop.stop();
        };
    }, [posAnim, opacityAnim]);

    return (
        <Animated.View
            pointerEvents="none"
            style={{
                position: 'absolute',
                width: particle.size,
                height: particle.size,
                backgroundColor: particle.color,
                borderRadius: particle.size / 2,
                opacity: opacityAnim,
                transform: [{ translateX: posAnim.x }, { translateY: posAnim.y }],
            }}
        />
    );
});

const PARTICLES: ParticleData[] = Array.from({ length: 25 }, (_, i) => ({
    id: i,
    color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
    size: 2 + Math.floor(Math.random() * 3),
    startX: Math.random() * SW,
    startY: Math.random() * SH,
}));

// ---- Floating Blocks ----
interface FloatingBlockState {
    id: number;
    color: string;
    size: number;
    startX: number;
    startY: number;
    initialOpacity: number;
}

const BLOCK_COLORS = ['#FF5252', '#82AAFF', '#FFAB40', '#69F0AE', '#C792EA', '#FF6E40', '#40C4FF'];

const FloatingBlock = React.memo(({ block }: { block: FloatingBlockState }) => {
    const anim = useRef(new Animated.ValueXY({ x: block.startX, y: block.startY })).current;
    const rotateAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const targets = Array.from({ length: 4 }, () => ({
            x: Math.random() * (SW - block.size),
            y: Math.random() * (SH - block.size),
        }));

        const posLoop = Animated.loop(
            Animated.sequence(
                targets.map(t =>
                    Animated.timing(anim, {
                        toValue: t,
                        duration: 3000 + Math.random() * 3000,
                        easing: Easing.inOut(Easing.sin),
                        useNativeDriver: true,
                    }),
                ),
            ),
        );

        const rotDuration = 8000 + Math.random() * 7000;
        const rotLoop = Animated.loop(
            Animated.timing(rotateAnim, {
                toValue: 1,
                duration: rotDuration,
                easing: Easing.linear,
                useNativeDriver: true,
            }),
        );

        posLoop.start();
        rotLoop.start();
        return () => {
            posLoop.stop();
            rotLoop.stop();
        };
    }, [anim, block.size, rotateAnim]);

    const rotate = rotateAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
    });

    return (
        <Animated.View
            pointerEvents="none"
            style={{
                position: 'absolute',
                width: block.size,
                height: block.size,
                backgroundColor: block.color,
                borderRadius: 3,
                borderWidth: 1,
                borderColor: block.color + 'AA',
                opacity: block.initialOpacity,
                transform: [{ translateX: anim.x }, { translateY: anim.y }, { rotate }],
            }}
        />
    );
});

const FLOATING_BLOCKS: FloatingBlockState[] = Array.from({ length: 15 }, (_, i) => ({
    id: i,
    color: BLOCK_COLORS[i % BLOCK_COLORS.length],
    size: 10 + Math.floor(Math.random() * 16),
    startX: Math.random() * (SW - 25),
    startY: Math.random() * (SH - 25),
    initialOpacity: 0.1 + Math.random() * 0.3,
}));

// カウントダウン表示用ヘルパー
function formatCountdown(ms: number): string {
    const totalSecs = Math.ceil(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// --- TitleScreen ---
export function TitleScreen({ onStart }: { onStart: () => void }) {
    const [highScore, setHighScore] = useState(0);
    const [titleColor, setTitleColor] = useState(RAINBOW[0]);
    const colorIdxRef = useRef(0);

    const { stamina, maxStamina, nextRecoveryMs, consumeStamina, refillStamina } = useStamina();

    const titleOpacity = useRef(new Animated.Value(0)).current;
    const titleTranslateY = useRef(new Animated.Value(24)).current;
    const subtitleOpacity = useRef(new Animated.Value(0)).current;
    const buttonScale = useRef(new Animated.Value(1)).current;
    const contentOpacity = useRef(new Animated.Value(0)).current;
    const glowOpacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        getHighScore().then(setHighScore);
    }, []);

    useEffect(() => {
        Animated.parallel([
            Animated.timing(titleOpacity, { toValue: 1, duration: 900, useNativeDriver: true }),
            Animated.timing(titleTranslateY, { toValue: 0, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            Animated.timing(subtitleOpacity, { toValue: 1, duration: 900, delay: 300, useNativeDriver: true }),
            Animated.timing(contentOpacity, { toValue: 1, duration: 700, delay: 500, useNativeDriver: true }),
            Animated.timing(glowOpacity, { toValue: 0.3, duration: 1200, delay: 200, useNativeDriver: true }),
        ]).start();
    }, [titleOpacity, titleTranslateY, subtitleOpacity, contentOpacity, glowOpacity]);

    useEffect(() => {
        const pulse = Animated.loop(
            Animated.sequence([
                Animated.timing(buttonScale, { toValue: 1.06, duration: 1000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(buttonScale, { toValue: 1.0, duration: 1000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ]),
        );
        pulse.start();
        return () => pulse.stop();
    }, [buttonScale]);

    useEffect(() => {
        const timer = setInterval(() => {
            colorIdxRef.current = (colorIdxRef.current + 1) % RAINBOW.length;
            setTitleColor(RAINBOW[colorIdxRef.current]);
        }, 600);
        return () => clearInterval(timer);
    }, []);

    const handleStart = useCallback(async () => {
        const ok = await consumeStamina();
        if (ok) onStart();
    }, [consumeStamina, onStart]);

    const handleAdStamina = useCallback(async () => {
        const success = await showRewardedAd('stamina');
        if (success) await refillStamina();
    }, [refillStamina]);

    return (
        <View style={styles.container}>
            {/* 背景レイヤー */}
            <BackgroundLayers />

            {/* パーティクル */}
            {PARTICLES.map(p => <Particle key={p.id} particle={p} />)}

            {/* 浮遊ブロック */}
            {FLOATING_BLOCKS.map(b => <FloatingBlock key={b.id} block={b} />)}

            {/* タイトルコンテナ（グロー + メインテキスト） */}
            <View style={styles.titleContainer}>
                <Animated.Text
                    pointerEvents="none"
                    style={[
                        styles.titleGlow,
                        {
                            color: titleColor,
                            opacity: glowOpacity,
                            transform: [{ translateY: titleTranslateY }, { scale: 1.1 }],
                        },
                    ]}
                >
                    Wall hitting
                </Animated.Text>
                <Animated.Text
                    style={[
                        styles.title,
                        {
                            color: titleColor,
                            opacity: titleOpacity,
                            transform: [{ translateY: titleTranslateY }],
                        },
                    ]}
                >
                    Wall hitting
                </Animated.Text>
            </View>

            <Animated.View style={[styles.mainContent, { opacity: contentOpacity }]}>
                {highScore > 0 && (
                    <View style={styles.highScoreBox}>
                        <Text style={styles.highScoreLabel}>🏆 ハイスコア</Text>
                        <Text style={styles.highScoreValue}>{highScore.toLocaleString()}</Text>
                    </View>
                )}

                {/* スタミナ表示 */}
                <View style={styles.staminaBox}>
                    <Text style={styles.staminaLabel}>
                        {Array.from({ length: maxStamina }, (_, i) => i < stamina ? '⚡' : '○').join('')}
                        {'  '}{stamina}/{maxStamina}
                    </Text>
                    {stamina < maxStamina && nextRecoveryMs > 0 && (
                        <Text style={styles.staminaTimer}>次の回復まで {formatCountdown(nextRecoveryMs)}</Text>
                    )}
                </View>

                {/* スタートボタン（脈動） */}
                <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                    <TouchableOpacity
                        style={[styles.button, stamina <= 0 && styles.buttonDisabled]}
                        activeOpacity={stamina <= 0 ? 1 : 0.8}
                        onPress={handleStart}
                        disabled={stamina <= 0}
                    >
                        <Text style={styles.buttonText}>ゲーム開始</Text>
                    </TouchableOpacity>
                </Animated.View>

                {/* スタミナ0の時は広告ボタンを表示 */}
                {stamina <= 0 && (
                    <TouchableOpacity style={styles.adStaminaButton} activeOpacity={0.8} onPress={handleAdStamina}>
                        <Text style={styles.adStaminaButtonText}>広告を見てスタミナ回復</Text>
                    </TouchableOpacity>
                )}
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0D0D1A',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    titleContainer: {
        alignItems: 'center',
        marginBottom: 8,
    },
    titleGlow: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        fontSize: 44,
        fontWeight: '900',
        textShadowColor: 'rgba(255,255,255,0.9)',
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 30,
        letterSpacing: 1,
        textAlign: 'center',
        paddingHorizontal: 16,
    },
    title: {
        fontSize: 40,
        fontWeight: '900',
        textShadowColor: 'rgba(255,255,255,0.5)',
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 24,
        letterSpacing: 1,
        textAlign: 'center',
        paddingHorizontal: 16,
    },
    subtitle: {
        fontSize: 18,
        color: '#A6ACCD',
        marginBottom: 20,
    },
    mainContent: {
        alignItems: 'center',
    },
    highScoreBox: {
        backgroundColor: 'rgba(255,215,0,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(255,215,0,0.5)',
        borderRadius: 12,
        paddingHorizontal: 24,
        paddingVertical: 12,
        marginBottom: 30,
        alignItems: 'center',
        shadowColor: '#FFD700',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.6,
        shadowRadius: 14,
        elevation: 4,
    },
    highScoreLabel: {
        fontSize: 14,
        color: '#FFD700',
        marginBottom: 4,
    },
    highScoreValue: {
        fontSize: 28,
        fontWeight: '900',
        color: '#FFD700',
        textShadowColor: '#FFD700',
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 10,
    },
    button: {
        backgroundColor: '#82AAFF',
        paddingHorizontal: 40,
        paddingVertical: 18,
        borderRadius: 30,
        elevation: 8,
        shadowColor: '#82AAFF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.85,
        shadowRadius: 16,
    },
    buttonText: {
        color: '#1E1E2E',
        fontSize: 22,
        fontWeight: 'bold',
    },
    staminaBox: {
        alignItems: 'center',
        marginBottom: 20,
    },
    staminaLabel: {
        fontSize: 20,
        color: '#FFEA00',
        fontWeight: 'bold',
        letterSpacing: 2,
    },
    staminaTimer: {
        fontSize: 13,
        color: '#A6ACCD',
        marginTop: 4,
    },
    buttonDisabled: {
        backgroundColor: '#555',
        shadowOpacity: 0,
    },
    adStaminaButton: {
        marginTop: 12,
        backgroundColor: '#FF6E40',
        paddingHorizontal: 28,
        paddingVertical: 14,
        borderRadius: 30,
        shadowColor: '#FF6E40',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.7,
        shadowRadius: 12,
        elevation: 6,
    },
    adStaminaButtonText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
