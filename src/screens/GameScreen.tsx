import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { showRewardedAd } from '../game/AdManager';
import { GAME_CONSTANTS } from '../game/constants';
import { getHighScore, saveHighScore } from '../game/storageHelper';
import { BlockType } from '../game/types';
import { useGameLogic } from '../game/useGameLogic';

// --- 流れ星エフェクト用コンポーネント ---
function getStarColor(turn: number): string {
    if (turn <= 10) return 'rgba(150, 200, 255, 0.35)';
    if (turn <= 20) return 'rgba(200, 150, 255, 0.35)';
    if (turn <= 30) return 'rgba(150, 255, 200, 0.35)';
    return 'rgba(255, 150, 150, 0.35)';
}

interface SingleStarProps { index: number; width: number; color: string; }
const SingleStar = React.memo(({ index, width, color }: SingleStarProps) => {
    const leftAnim = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(-20)).current;
    const opacity = useRef(new Animated.Value(0)).current;

    const animate = useCallback(() => {
        const startX = Math.random() * (width - 4);
        leftAnim.setValue(startX);
        translateY.setValue(-20);
        opacity.setValue(0);
        const duration = 1500 + Math.random() * 1000;
        Animated.parallel([
            Animated.sequence([
                Animated.timing(opacity, { toValue: 0.4, duration: duration * 0.25, useNativeDriver: false }),
                Animated.delay(duration * 0.5),
                Animated.timing(opacity, { toValue: 0, duration: duration * 0.25, useNativeDriver: false }),
            ]),
            Animated.timing(translateY, { toValue: 200, duration, useNativeDriver: false }),
        ]).start(() => {
            setTimeout(animate, 800 + Math.random() * 2500 + index * 1000);
        });
    }, [index, width, leftAnim, translateY, opacity]);

    useEffect(() => {
        const timer = setTimeout(animate, index * 1200 + Math.random() * 1500);
        return () => {
            clearTimeout(timer);
            opacity.stopAnimation();
            translateY.stopAnimation();
        };
    }, [animate, index]);

    return (
        <Animated.View
            pointerEvents="none"
            style={{
                position: 'absolute',
                left: leftAnim,
                top: 0,
                width: 2,
                height: 16,
                backgroundColor: color,
                opacity,
                transform: [{ translateY }, { rotate: '20deg' }],
            }}
        />
    );
});

interface ShootingStarsProps { width: number; turn: number; }
const ShootingStarsBackground = React.memo(({ width, turn }: ShootingStarsProps) => {
    const color = getStarColor(turn);
    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <SingleStar index={0} width={width} color={color} />
            <SingleStar index={1} width={width} color={color} />
            <SingleStar index={2} width={width} color={color} />
        </View>
    );
});

// --- GameScreen ---
export function GameScreen({ onBack }: { onBack: () => void }) {
    const {
        gameState,
        PLAY_AREA_WIDTH,
        PLAY_AREA_HEIGHT,
        BLOCK_WIDTH,
        BLOCK_HEIGHT,
        FLOOR_Y,
        shoot,
        toggleFastForward,
        pause,
        resume,
        restart,
        retryWithCleanup,
    } = useGameLogic();

    // 広告リトライ回数（最大2回）
    const [retryCount, setRetryCount] = useState(0);

    const handleAdRetry = useCallback(async () => {
        const success = await showRewardedAd('retry');
        if (success) {
            setRetryCount(c => c + 1);
            retryWithCleanup();
        }
    }, [retryWithCleanup]);

    // 照準用ステート
    const [aimAngle, setAimAngle] = useState<number | null>(null);
    const aimAngleRef = useRef<number | null>(null);

    // ハイスコア用ステート
    const [highScore, setHighScore] = useState(0);
    const [isNewRecord, setIsNewRecord] = useState(false);

    // ゲームオーバー時にハイスコアを保存
    useEffect(() => {
        if (gameState.phase === 'GAMEOVER') {
            setRetryCount(0);
            (async () => {
                const currentHigh = await getHighScore();
                setHighScore(currentHigh);
                const isNew = await saveHighScore(gameState.score);
                setIsNewRecord(isNew);
                if (isNew) setHighScore(gameState.score);
            })();
        }
    }, [gameState.phase]);

    const updateAim = (angle: number | null) => {
        setAimAngle(angle);
        aimAngleRef.current = angle;
    };

    const playAreaRef = useRef<View>(null);
    const [playAreaLayout, setPlayAreaLayout] = useState({ pageX: 0, pageY: 0 });

    const panResponder = useMemo(
        () => PanResponder.create({
            onStartShouldSetPanResponder: () => gameState.phase === 'AIMING',
            onMoveShouldSetPanResponder: () => gameState.phase === 'AIMING',
            onPanResponderGrant: (evt) => {
                if (gameState.phase !== 'AIMING') return;

                // 画面全体のタッチ座標（pageX, pageY）からプレイエリアのオフセットを引いてローカル座標にする
                const localX = evt.nativeEvent.pageX - playAreaLayout.pageX;
                const localY = evt.nativeEvent.pageY - playAreaLayout.pageY;

                const dx = localX - gameState.startX;
                const dy = localY - gameState.startY;

                let angle = Math.atan2(dy, dx);

                // 補助線がDANGER LINEの1層下より下の壁に当たらないための角度制限
                const aimLimitY = (GAME_CONSTANTS.ROWS - 1) * BLOCK_HEIGHT;
                const minAngleRight = Math.atan2(aimLimitY - gameState.startY, PLAY_AREA_WIDTH - gameState.startX);
                const minAngleLeft = Math.atan2(aimLimitY - gameState.startY, 0 - gameState.startX);

                if (angle >= 0) {
                    // 画面下側を向いている場合、左右どちらに振り切るか
                    angle = (dx >= 0) ? minAngleRight : minAngleLeft;
                } else {
                    // 画面上側を向いている場合、左右の限界角度（minAngleLeft ～ minAngleRight）にクリップする
                    // 値はマイナス（-3.14 ～ 0）のため、minAngleRight(-0.2近辺)より大きいと右に寄りすぎ
                    if (angle > minAngleRight) {
                        angle = minAngleRight;
                    } else if (angle < minAngleLeft) {
                        angle = minAngleLeft;
                    }
                }
                updateAim(angle);
            },
            onPanResponderMove: (evt) => {
                if (gameState.phase !== 'AIMING') return;

                // 画面全体のタッチ座標から計算
                const localX = evt.nativeEvent.pageX - playAreaLayout.pageX;
                const localY = evt.nativeEvent.pageY - playAreaLayout.pageY;

                const dx = localX - gameState.startX;
                const dy = localY - gameState.startY;

                let angle = Math.atan2(dy, dx);

                // 補助線がDANGER LINEの1層下より下の壁に当たらないための角度制限
                const aimLimitY = (GAME_CONSTANTS.ROWS - 1) * BLOCK_HEIGHT;
                const minAngleRight = Math.atan2(aimLimitY - gameState.startY, PLAY_AREA_WIDTH - gameState.startX);
                const minAngleLeft = Math.atan2(aimLimitY - gameState.startY, 0 - gameState.startX);

                if (angle >= 0) {
                    angle = (dx >= 0) ? minAngleRight : minAngleLeft;
                } else {
                    if (angle > minAngleRight) {
                        angle = minAngleRight;
                    } else if (angle < minAngleLeft) {
                        angle = minAngleLeft;
                    }
                }

                updateAim(angle);
            },
            onPanResponderRelease: () => {
                if (gameState.phase !== 'AIMING' || aimAngleRef.current === null) return;
                shoot(aimAngleRef.current);
                updateAim(null);
            },
            onPanResponderTerminate: () => {
                updateAim(null);
            }
        }),
        [gameState.phase, shoot, gameState.startX, gameState.startY, playAreaLayout]
    );

    // ブロックの色を決定
    const getBlockColor = (type: BlockType, hp: number, maxHp: number) => {
        switch (type) {
            case 'NORMAL':
            case 'TRIANGLE_BL':
            case 'TRIANGLE_BR':
                const ratio = hp / (maxHp > 0 ? maxHp : 1);
                if (ratio > 0.8) return '#FF5252';
                if (ratio > 0.5) return '#FFAB40';
                return '#69F0AE';
            case 'HARD': return '#7E57C2';
            case 'ITEM_BOMB': return '#FF1744'; // より目立つ赤紫
            case 'ITEM_ADD_BALL': return '#00E5FF'; // より目立つシアン
            case 'ITEM_RANDOM': return '#D500F9'; // より目立つ紫
            default: return '#BBDEFB';
        }
    };
    // ターン数に応じた背景色を計算
    const getBackgroundColor = (turn: number): string => {
        if (turn <= 10) return '#292D3E';       // ダークブルー
        if (turn <= 20) return '#2E2640';       // ダークパープル
        if (turn <= 30) return '#263338';       // ダークグリーン
        if (turn <= 40) return '#3A2832';       // ダークレッド
        return '#3A2020';                       // ディープレッド（危険）
    };

    const bgColor = getBackgroundColor(gameState.turn);

    return (
        <View style={styles.container}>
            {/* ヘッダー（スコア、ターン、一時停止ボタン） */}
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={onBack}>
                    <Text style={styles.backButtonText}>←</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.pauseButton} onPress={pause}>
                    <Text style={styles.pauseButtonText}>⏸</Text>
                </TouchableOpacity>
                <Text style={styles.headerText}>Turn {gameState.turn}</Text>
                <Text style={styles.headerText}>Score: {gameState.score}</Text>
                <Text style={styles.headerText}>Balls: {gameState.ballCount}</Text>
            </View>

            {/* ゲームエリア */}
            <View
                ref={playAreaRef}
                onLayout={() => {
                    // レイアウト確定時にこのViewの画面上の絶対座標を取得する
                    playAreaRef.current?.measure((x, y, width, height, pageX, pageY) => {
                        setPlayAreaLayout({ pageX, pageY });
                    });
                }}
                {...panResponder.panHandlers}
                style={[styles.playArea, { width: PLAY_AREA_WIDTH, height: PLAY_AREA_HEIGHT, backgroundColor: bgColor }]}
            >
                {/* 流れ星エフェクト */}
                <ShootingStarsBackground width={PLAY_AREA_WIDTH} turn={gameState.turn} />

                {/* 背景グリッド（全11層 = 9層 + 2層のプレイヤースペース） */}
                {Array.from({ length: GAME_CONSTANTS.ROWS + 1 }).map((_, rowIndex) => {
                    const isGameOverLine = rowIndex === GAME_CONSTANTS.ROWS - 2; // 9層目（インデックス8）がデッドライン（DANGER LINE）
                    const isGraceZone = rowIndex >= GAME_CONSTANTS.ROWS - 1; // 猶予・プレイヤースペース（インデックス9, 10）

                    return (
                        <View
                            key={`bg_row_${rowIndex}`}
                            style={[
                                styles.bgRow,
                                {
                                    top: rowIndex * BLOCK_HEIGHT,
                                    height: BLOCK_HEIGHT,
                                    width: PLAY_AREA_WIDTH,
                                    backgroundColor: isGraceZone ? 'rgba(130, 170, 255, 0.05)' : 'transparent', // プレイヤースペースの背景色（うっすら青）
                                    borderBottomWidth: isGameOverLine ? 3 : 1,
                                    borderBottomColor: isGameOverLine ? '#F07178' : 'rgba(255, 255, 255, 0.05)',
                                }
                            ]}
                        >
                            {/* 列の区切り線（縦線） */}
                            {Array.from({ length: GAME_CONSTANTS.COLUMNS }).map((__, colIndex) => (
                                <View
                                    key={`bg_col_${colIndex}`}
                                    style={{
                                        position: 'absolute',
                                        left: colIndex * BLOCK_WIDTH,
                                        width: BLOCK_WIDTH,
                                        height: '100%',
                                        borderRightWidth: 1,
                                        borderRightColor: 'rgba(255, 255, 255, 0.05)',
                                    }}
                                />
                            ))}
                            {/* ゲームオーバーラインのテキスト表示 */}
                            {isGameOverLine && (
                                <Text style={styles.dangerText}>DANGER LINE</Text>
                            )}
                        </View>
                    );
                })}
                {/* ブロック描画 */}
                {gameState.blocks.map(block => {
                    const blockColor = getBlockColor(block.type, block.hp, block.maxHp);
                    const isItem = block.type.startsWith('ITEM');
                    const isTriangleBL = block.type === 'TRIANGLE_BL';
                    const isTriangleBR = block.type === 'TRIANGLE_BR';
                    const bWidth = BLOCK_WIDTH - GAME_CONSTANTS.BLOCK_MARGIN * 2;
                    const bHeight = BLOCK_HEIGHT - GAME_CONSTANTS.BLOCK_MARGIN * 2;

                    // ボスブロック専用描画
                    if (block.type === 'BOSS') {
                        const bossW = BLOCK_WIDTH * (block.colSpan || 1) - GAME_CONSTANTS.BLOCK_MARGIN * 2;
                        const bossH = BLOCK_HEIGHT * (block.rowSpan || 1) - GAME_CONSTANTS.BLOCK_MARGIN * 2;
                        const hpRatio = block.hp / block.maxHp;
                        return (
                            <View
                                key={block.id}
                                pointerEvents="none"
                                style={{
                                    position: 'absolute',
                                    left: block.col * BLOCK_WIDTH + GAME_CONSTANTS.BLOCK_MARGIN,
                                    top: block.row * BLOCK_HEIGHT + (gameState.dropOffset || 0) + GAME_CONSTANTS.BLOCK_MARGIN,
                                    width: bossW,
                                    height: bossH,
                                    backgroundColor: '#8B0000',
                                    borderRadius: 8,
                                    borderWidth: 2,
                                    borderColor: '#FF4444',
                                    zIndex: 20,
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                    shadowColor: '#FF0000',
                                    shadowOpacity: 0.6,
                                    shadowRadius: 10,
                                    elevation: 8,
                                }}
                            >
                                <Text style={{ color: '#FFD700', fontSize: 12, fontWeight: '900', marginBottom: 2 }}>
                                    ⚠️ BOSS
                                </Text>
                                <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '900' }}>
                                    {block.hp}
                                </Text>
                                {/* HPバー */}
                                <View style={{
                                    width: bossW * 0.8,
                                    height: 6,
                                    backgroundColor: 'rgba(0,0,0,0.5)',
                                    borderRadius: 3,
                                    marginTop: 4,
                                    overflow: 'hidden',
                                }}>
                                    <View style={{
                                        width: `${hpRatio * 100}%` as any,
                                        height: '100%',
                                        backgroundColor: hpRatio > 0.5 ? '#FF4444' : hpRatio > 0.25 ? '#FF8800' : '#FFDD00',
                                        borderRadius: 3,
                                    }} />
                                </View>
                            </View>
                        );
                    }

                    return (
                        <View
                            key={block.id}
                            pointerEvents="none"
                            style={[
                                styles.block,
                                {
                                    left: block.col * BLOCK_WIDTH + GAME_CONSTANTS.BLOCK_MARGIN,
                                    top: block.row * BLOCK_HEIGHT + (gameState.dropOffset || 0) + GAME_CONSTANTS.BLOCK_MARGIN,
                                    width: bWidth,
                                    height: bHeight,
                                    backgroundColor: (isTriangleBL || isTriangleBR) ? 'transparent' : blockColor,
                                    borderRadius: isItem ? bWidth / 2 : 4,
                                    borderColor: isItem ? '#FFF' : 'rgba(0,0,0,0.2)',
                                    borderWidth: isItem ? 2 : (isTriangleBL || isTriangleBR ? 0 : 1),
                                    shadowColor: isItem ? blockColor : 'transparent',
                                    shadowOffset: { width: 0, height: 0 },
                                    shadowOpacity: isItem ? 0.8 : 0,
                                    shadowRadius: isItem ? 6 : 0,
                                    elevation: isItem ? 5 : 0,
                                    overflow: (isTriangleBL || isTriangleBR) ? 'visible' : 'hidden', // 三角の時は文字をはみ出させるためvisible
                                },
                            ]}
                        >
                            {/* 三角の形を描画するための背景View（元のViewとは分けることで文字配置を安定させる） */}
                            {(isTriangleBL || isTriangleBR) && (
                                <View style={[
                                    StyleSheet.absoluteFill,
                                    isTriangleBL && {
                                        borderBottomWidth: bHeight,
                                        borderRightWidth: bWidth,
                                        borderBottomColor: blockColor,
                                        borderRightColor: 'transparent',
                                        borderTopWidth: 0,
                                        borderLeftWidth: 0,
                                    },
                                    isTriangleBR && {
                                        borderBottomWidth: bHeight,
                                        borderLeftWidth: bWidth,
                                        borderBottomColor: blockColor,
                                        borderLeftColor: 'transparent',
                                        borderTopWidth: 0,
                                        borderRightWidth: 0,
                                    }
                                ]} />
                            )}

                            {block.type === 'ITEM_ADD_BALL' ? (
                                <View style={styles.itemInner}><Text style={[styles.itemText, { color: blockColor }]}>+</Text></View>
                            ) : block.type === 'ITEM_BOMB' ? (
                                <View style={styles.itemInner}><Text style={[styles.itemText, { color: blockColor }]}>★</Text></View>
                            ) : block.type === 'ITEM_RANDOM' ? (
                                <View style={styles.itemInner}><Text style={[styles.itemText, { color: blockColor }]}>?</Text></View>
                            ) : (
                                <View style={[
                                    StyleSheet.absoluteFill,
                                    { justifyContent: 'center', alignItems: 'center' },
                                    isTriangleBL && { paddingRight: bWidth * 0.25, paddingTop: bHeight * 0.25 },
                                    isTriangleBR && { paddingLeft: bWidth * 0.25, paddingTop: bHeight * 0.25 }
                                ]}>
                                    <Text style={styles.blockText}>{block.hp}</Text>
                                </View>
                            )}
                        </View>
                    );
                })}

                {/* 背景や補助要素より手前にボールを描画したい */}
                {/* 狙い線（簡易化） */}
                {(() => {
                    if (gameState.phase !== 'AIMING' || aimAngle === null) return null;

                    // 照準線の長さを計算
                    // ボールの開始位置（gameState.startX, gameState.startY）からaimAngleの方向へ伸びたとき、
                    // プレイエリアの壁（X=0, X=PLAY_AREA_WIDTH, Y=0）または下限（Y=aimLimitY）と交差するまでの距離を求める
                    const aimLimitY = (GAME_CONSTANTS.ROWS - 1) * BLOCK_HEIGHT;
                    let maxLength = 2000; // 十分な長さ

                    const cos = Math.cos(aimAngle);
                    const sin = Math.sin(aimAngle);

                    // 1. 左右の壁との交点距離
                    if (cos > 0) {
                        // 右の壁
                        const distToRight = (PLAY_AREA_WIDTH - gameState.startX) / cos;
                        maxLength = Math.min(maxLength, distToRight);
                    } else if (cos < 0) {
                        // 左の壁
                        const distToLeft = (0 - gameState.startX) / cos;
                        maxLength = Math.min(maxLength, distToLeft);
                    }

                    // 2. 上の壁（天井）または下の下限（aimLimitY）との交点距離
                    if (sin < 0) {
                        // 天井
                        const distToTop = (0 - gameState.startY) / sin;
                        maxLength = Math.min(maxLength, distToTop);
                    } else if (sin > 0) {
                        // 下方向
                        // startY自体がaimLimitYより下にある場合は下方向には伸びない
                        if (gameState.startY >= aimLimitY) {
                            maxLength = 0;
                        } else {
                            const distToLimit = (aimLimitY - gameState.startY) / sin;
                            maxLength = Math.min(maxLength, distToLimit);
                        }
                    }

                    // 反射線の描画（簡易化のためまずは最初の衝突点までの線１本のみ、または反射計算を追加できるが今回は一旦長さ制御のみ）
                    return (
                        <View
                            pointerEvents="none"
                            style={{
                                position: 'absolute',
                                left: gameState.startX,
                                top: gameState.startY,
                                width: Math.max(0, maxLength),
                                height: 2,
                                backgroundColor: 'rgba(255, 255, 255, 0.4)',
                                transformOrigin: '0% 50%',
                                transform: [{ rotate: `${aimAngle}rad` }],
                                zIndex: 5,
                            }}
                        />
                    );
                })()}

                {/* 動いているボール描画 */}
                {gameState.balls.map(ball => (
                    ball.y <= FLOOR_Y && (
                        <View
                            key={ball.id}
                            pointerEvents="none"
                            style={[
                                styles.ball,
                                {
                                    left: ball.x - GAME_CONSTANTS.BALL_RADIUS,
                                    top: ball.y - GAME_CONSTANTS.BALL_RADIUS,
                                    width: GAME_CONSTANTS.BALL_RADIUS * 2,
                                    height: GAME_CONSTANTS.BALL_RADIUS * 2,
                                    borderRadius: GAME_CONSTANTS.BALL_RADIUS,
                                    zIndex: 10,
                                }
                            ]}
                        />
                    )
                ))}

                {/* 発射待機位置のボールマーカー（ドラッグ判定は全体領域に移動したため見た目のみ） */}
                {gameState.phase === 'AIMING' && (
                    <View
                        pointerEvents="none"
                        style={[
                            styles.ballConfig,
                            {
                                left: gameState.startX - (GAME_CONSTANTS.BALL_RADIUS * 1.5),
                                top: gameState.startY - (GAME_CONSTANTS.BALL_RADIUS * 1.5),
                                width: GAME_CONSTANTS.BALL_RADIUS * 3,
                                height: GAME_CONSTANTS.BALL_RADIUS * 3,
                                borderRadius: GAME_CONSTANTS.BALL_RADIUS * 1.5,
                                backgroundColor: 'transparent',
                                zIndex: 100,
                                justifyContent: 'center',
                                alignItems: 'center',
                            }
                        ]}
                    >
                        {/* 実際のボールの見た目 */}
                        <View style={{
                            width: GAME_CONSTANTS.BALL_RADIUS * 2,
                            height: GAME_CONSTANTS.BALL_RADIUS * 2,
                            borderRadius: GAME_CONSTANTS.BALL_RADIUS,
                            backgroundColor: '#82AAFF',
                        }} />
                    </View>
                )}

                {/* エフェクト（パーティクル）の描画 */}
                {(gameState.particles || []).map(p => {
                    const opacity = Math.max(0, p.life / p.maxLife);

                    if (p.type === 'TEXT') {
                        return (
                            <View key={p.id} style={{
                                position: 'absolute',
                                left: p.x - 50, // テキストのセンタリング用オフセット
                                top: p.y - 10,
                                width: 100,
                                alignItems: 'center',
                                opacity,
                                zIndex: 200,
                            }}>
                                <Text style={{ color: p.color, fontWeight: '900', fontSize: p.size, textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}>{p.text}</Text>
                            </View>
                        );
                    }

                    if (p.type === 'STAR') {
                        // 簡易的な星の描画（複数の三角形や四角形を重ねる、今回は回転させた四角形で代用）
                        return (
                            <View key={p.id} style={{
                                position: 'absolute',
                                left: p.x - p.size / 2,
                                top: p.y - p.size / 2,
                                width: p.size,
                                height: p.size,
                                backgroundColor: p.color,
                                transform: [{ rotate: '45deg' }], // ひし形
                                opacity,
                                zIndex: 150,
                                shadowColor: p.color,
                                shadowOpacity: 1,
                                shadowRadius: 4,
                            }} />
                        );
                    }

                    // CIRCLE
                    return (
                        <View key={p.id} style={{
                            position: 'absolute',
                            left: p.x - p.size / 2,
                            top: p.y - p.size / 2,
                            width: p.size,
                            height: p.size,
                            borderRadius: p.size / 2,
                            backgroundColor: p.color,
                            opacity,
                            zIndex: 150,
                            shadowColor: p.color,
                            shadowOpacity: 1,
                            shadowRadius: 4,
                        }} />
                    );
                })}

                {/* 早送りボタン */}
                {gameState.phase === 'SHOOTING' && (
                    <TouchableOpacity
                        style={[styles.ffwButton, gameState.fastForward && styles.ffwButtonActive]}
                        onPress={toggleFastForward}
                    >
                        <Text style={styles.ffwText}>x2 SPEED</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* ゲームオーバー表示 */}
            {gameState.phase === 'GAMEOVER' && (
                <View style={styles.gameOverOverlay}>
                    <Text style={styles.gameOverText}>GAME OVER</Text>

                    {isNewRecord && (
                        <Text style={styles.newRecordText}>🎉 NEW RECORD! 🎉</Text>
                    )}

                    <View style={styles.scoreBox}>
                        <Text style={styles.scoreLabelText}>SCORE</Text>
                        <Text style={styles.finalScoreText}>{gameState.score.toLocaleString()}</Text>
                    </View>

                    <View style={styles.scoreBox}>
                        <Text style={styles.scoreLabelText}>🏆 BEST</Text>
                        <Text style={[styles.finalScoreText, { color: '#FFD700' }]}>{highScore.toLocaleString()}</Text>
                    </View>

                    {retryCount < 2 && (
                        <TouchableOpacity style={styles.retryAdButton} onPress={handleAdRetry}>
                            <Text style={styles.retryAdButtonText}>広告を見て復活（下2列削除）</Text>
                        </TouchableOpacity>
                    )}

                    <TouchableOpacity style={styles.restartButton} onPress={onBack}>
                        <Text style={styles.restartButtonText}>タイトルへ</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* 一時停止オーバーレイ */}
            {gameState.phase === 'PAUSED' && (
                <View style={styles.gameOverOverlay}>
                    <Text style={styles.pauseTitle}>Ⅱ PAUSED</Text>

                    <TouchableOpacity style={styles.pauseMenuButton} onPress={resume}>
                        <Text style={styles.pauseMenuText}>▶ 続ける</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={[styles.pauseMenuButton, { backgroundColor: '#F07178' }]} onPress={onBack}>
                        <Text style={styles.pauseMenuText}>🏠 タイトルへ</Text>
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#1E1E2E',
    },
    header: {
        paddingTop: 50,
        paddingBottom: 10,
        paddingHorizontal: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#1A1A27',
    },
    backButton: {
        padding: 10,
        backgroundColor: '#F07178',
        borderRadius: 8,
    },
    backButtonText: {
        color: '#FFF',
        fontWeight: 'bold',
    },
    pauseButton: {
        padding: 8,
        backgroundColor: 'rgba(255,255,255,0.15)',
        borderRadius: 8,
    },
    pauseButtonText: {
        color: '#FFF',
        fontSize: 18,
    },
    headerText: {
        color: '#A6ACCD',
        fontSize: 16,
        fontWeight: 'bold',
    },
    playArea: {
        backgroundColor: '#292D3E',
        position: 'relative',
        overflow: 'hidden',
    },
    bgRow: {
        position: 'absolute',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 0,
    },
    dangerText: {
        position: 'absolute',
        right: 10,
        bottom: 2,
        color: 'rgba(240, 113, 120, 0.5)',
        fontSize: 10,
        fontWeight: 'bold',
        letterSpacing: 2,
    },
    block: {
        position: 'absolute',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.2)',
    },
    blockText: {
        color: '#1E1E2E',
        fontWeight: '900',
        fontSize: 14,
    },
    itemInner: {
        width: '100%',
        height: '100%',
        backgroundColor: '#1E1E2E',
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    itemText: {
        fontWeight: '900',
        fontSize: 18,
        textShadowColor: 'rgba(255,255,255,0.5)',
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 4,
    },
    ball: {
        position: 'absolute',
        backgroundColor: '#82AAFF',
    },
    ballConfig: {
        position: 'absolute',
    },
    ffwButton: {
        position: 'absolute',
        right: 20,
        bottom: 20,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
    },
    ffwButtonActive: {
        backgroundColor: '#C792EA',
    },
    ffwText: {
        color: '#FFF',
        fontWeight: 'bold',
    },
    gameOverOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000,
    },
    gameOverText: {
        fontSize: 40,
        fontWeight: 'bold',
        color: '#F07178',
        marginBottom: 10,
    },
    newRecordText: {
        fontSize: 22,
        fontWeight: '900',
        color: '#FFD700',
        marginBottom: 16,
        textShadowColor: 'rgba(255,215,0,0.5)',
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 8,
    },
    scoreBox: {
        alignItems: 'center' as const,
        marginBottom: 16,
    },
    scoreLabelText: {
        fontSize: 14,
        color: '#A6ACCD',
        marginBottom: 4,
    },
    finalScoreText: {
        fontSize: 32,
        fontWeight: '900' as const,
        color: '#FFF',
        marginBottom: 8,
    },
    retryAdButton: {
        backgroundColor: '#FF6E40',
        paddingHorizontal: 32,
        paddingVertical: 14,
        borderRadius: 30,
        marginBottom: 16,
    },
    retryAdButtonText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
    restartButton: {
        backgroundColor: '#82AAFF',
        paddingHorizontal: 40,
        paddingVertical: 16,
        borderRadius: 30,
    },
    restartButtonText: {
        color: '#1E1E2E',
        fontSize: 20,
        fontWeight: 'bold',
    },
    pauseTitle: {
        fontSize: 36,
        fontWeight: '900',
        color: '#FFF',
        marginBottom: 40,
        letterSpacing: 4,
    },
    pauseMenuButton: {
        backgroundColor: '#82AAFF',
        paddingHorizontal: 40,
        paddingVertical: 16,
        borderRadius: 30,
        marginBottom: 16,
        minWidth: 200,
        alignItems: 'center' as const,
    },
    pauseMenuText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: 'bold',
    },
});
