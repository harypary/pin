import { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions } from 'react-native';
import { GAME_CONSTANTS } from './constants';
import { createBlock, createBossBlock, generateInitialBlocks } from './levelGenerator';
import { checkCircleAABBCollision } from './physics';
import {
    playBallAdd,
    playBallBounce,
    playBlockBreak,
    playBombExplode,
    playBossDown,
    playGameOver,
    playHardBreak,
    playShoot,
} from './soundManager';
import { Ball, GameState } from './types';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const PLAY_AREA_WIDTH = SCREEN_WIDTH;
const BLOCK_WIDTH = PLAY_AREA_WIDTH / GAME_CONSTANTS.COLUMNS;

// ゲーム用プレイエリアは全11層分（10層＋猶予1層）に縮小し、ボール位置を1層上げる
// ブロックの縦横比を確保するため、画面幅からブロックサイズを決定する
const TOTAL_BG_ROWS = GAME_CONSTANTS.ROWS + 1;
const BLOCK_HEIGHT = BLOCK_WIDTH; // ブロックを正方形に近い形にする (または任意の比率)
const PLAY_AREA_HEIGHT = BLOCK_HEIGHT * TOTAL_BG_ROWS; // 11層分の正確な高さ
const FLOOR_Y = PLAY_AREA_HEIGHT; // 地面のY座標

export function useGameLogic() {
    // 物理シミュレーションを毎フレーム確実に更新するため、StateではなくRefで状態を管理する
    const gameStateRef = useRef<GameState>({
        blocks: generateInitialBlocks(), // Assuming initialBlocks is meant to be generateInitialBlocks()
        balls: [],
        phase: 'AIMING',
        turn: 1,
        score: 0,
        ballCount: 20, // 初期ボール数
        startX: PLAY_AREA_WIDTH / 2,
        startY: FLOOR_Y - GAME_CONSTANTS.BALL_RADIUS,
        firstDropX: null,
        fastForward: false,
        dropOffset: 0, // ブロックが落ちるアニメーション用のYオフセット
        particles: [],
    });

    const [, forceRender] = useState({});
    const requestRef = useRef<number>(0);

    const updateState = useCallback((updates: Partial<GameState>) => {
        gameStateRef.current = { ...gameStateRef.current, ...updates };
        forceRender({});
    }, []);

    const shootStartTimeRef = useRef<number>(0);

    const shoot = useCallback((angle: number) => {
        const state = gameStateRef.current;
        if (state.phase !== 'AIMING') return;

        const newBalls: Ball[] = [];
        const speed = GAME_CONSTANTS.BALL_SPEED_BASE;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed;

        for (let i = 0; i < state.ballCount; i++) {
            newBalls.push({
                id: `ball_${Date.now()}_${i}`,
                x: state.startX,
                y: state.startY,
                vx,
                vy,
                active: true,
                delay: i * 5,
                hitBlockId: null,
            });
        }

        shootStartTimeRef.current = Date.now(); // 発射時刻を記録
        playShoot();

        updateState({
            phase: 'SHOOTING',
            balls: newBalls,
            firstDropX: null,
            fastForward: false,
            dropOffset: 0,
            particles: [],
        });
    }, [updateState]);

    const toggleFastForward = useCallback(() => {
        updateState({ fastForward: !gameStateRef.current.fastForward });
    }, [updateState]);

    // 一時停止
    const pause = useCallback(() => {
        const state = gameStateRef.current;
        if (state.phase !== 'GAMEOVER' && state.phase !== 'PAUSED') {
            updateState({ phase: 'PAUSED', pausedBeforePhase: state.phase });
        }
    }, [updateState]);

    // 再開
    const resume = useCallback(() => {
        const state = gameStateRef.current;
        if (state.phase === 'PAUSED' && state.pausedBeforePhase) {
            updateState({ phase: state.pausedBeforePhase, pausedBeforePhase: undefined });
        }
    }, [updateState]);

    // 広告視聴後のリトライ（下2段削除してAIMINGに戻す）
    const retryWithCleanup = useCallback(() => {
        const state = gameStateRef.current;
        if (state.phase !== 'GAMEOVER') return;

        const blocks = state.blocks;
        const maxBottomRow = blocks.reduce((max, b) => {
            const bottom = b.row + (b.rowSpan || 1) - 1;
            return Math.max(max, bottom);
        }, -1);

        // 最下行から3段分を削除
        const cleanedBlocks = blocks.filter(b => {
            const bottomRow = b.row + (b.rowSpan || 1) - 1;
            return bottomRow < maxBottomRow - 2;
        });

        gameStateRef.current = {
            ...state,
            blocks: cleanedBlocks,
            balls: [],
            phase: 'AIMING',
            particles: [],
            dropOffset: 0,
        };
        forceRender({});
    }, []);

    // リスタート
    const restart = useCallback(() => {
        gameStateRef.current = {
            blocks: generateInitialBlocks(),
            balls: [],
            phase: 'AIMING',
            turn: 1,
            score: 0,
            ballCount: 3,
            startX: PLAY_AREA_WIDTH / 2,
            startY: FLOOR_Y - GAME_CONSTANTS.BALL_RADIUS,
            firstDropX: null,
            fastForward: false,
            dropOffset: 0,
            particles: [],
        };
        forceRender({});
    }, []);

    const tick = useCallback(() => {
        const state = gameStateRef.current;

        // 一時停止中は何もしない
        if (state.phase === 'PAUSED') {
            requestRef.current = requestAnimationFrame(tick);
            return;
        }

        if (state.phase === 'GATHERING') {
            // ボールをfirstDropXに向かって移動させる演出
            let allGathered = true;
            const targetX = state.firstDropX !== null ? state.firstDropX : state.startX;
            const gatherSpeed = GAME_CONSTANTS.BALL_SPEED_BASE * 5.0; // 集まる速度を超高速化

            const gatheredBalls = state.balls.map(ball => {
                const b = { ...ball };
                if (Math.abs(b.x - targetX) > gatherSpeed) {
                    allGathered = false;
                    b.x += b.x < targetX ? gatherSpeed : -gatherSpeed;
                } else {
                    b.x = targetX;
                }
                return b;
            });

            if (allGathered) {
                // ボールが集まったら、ブロック降下アニメーション(GATHERING_DROP)へ移行
                updateState({
                    phase: 'GATHERING_DROP',
                    balls: gatheredBalls,
                    dropOffset: 0,
                    particles: state.particles, // Keep existing particles
                });
            } else {
                gameStateRef.current = { ...state, balls: gatheredBalls };
                forceRender({});
            }

            requestRef.current = requestAnimationFrame(tick);
            return;
        }

        if (state.phase === 'GATHERING_DROP') {
            // ブロックが1段下に落ちるアニメーション
            const dropSpeed = BLOCK_HEIGHT / 15; // 15フレーム（約0.25秒）で1段落ちる
            const newOffset = (state.dropOffset || 0) + dropSpeed;

            if (newOffset >= BLOCK_HEIGHT) {
                // アニメーション完了、実際のブロックデータを更新して次のターンへ
                const nextTurn = state.turn + 1;
                const remainingBlocks = state.blocks.filter(b => b.hp > 0);
                const newBlocks = remainingBlocks.map(b => ({ ...b, row: b.row + 1 }));

                // DANGER LINE到達の「次のターン」でのゲームオーバー判定
                // = ブロックがDANGER LINE（インデックス8）からさらに下（インデックス9）に移動しようとした場合にゲームオーバー
                let isGameOver = false;
                for (const b of newBlocks) {
                    if (b.row + (b.rowSpan || 1) - 1 > GAME_CONSTANTS.ROWS - 2) {
                        // DANGER LINEを越えた場合、?ブロック(ITEM_RANDOM)はゲームオーバーにならず自然消滅する
                        if (b.type === 'ITEM_RANDOM') {
                            b.hp = 0; // 消滅させる
                        } else {
                            isGameOver = true;
                            break;
                        }
                    }
                }

                if (isGameOver) {
                    playGameOver();
                    updateState({
                        phase: 'GAMEOVER',
                        blocks: newBlocks,
                        dropOffset: 0,
                        particles: [],
                    });
                } else {
                    // 10ターンごとにボスブロックを出現させる
                    const isBossTurn = nextTurn % 10 === 0;
                    const bossOccupiedCols = new Set<number>();

                    if (isBossTurn) {
                        const boss = createBossBlock(0, nextTurn);

                        // ボスが占有するセル（col幅×row高さ）を記録
                        for (let c = boss.col; c < boss.col + (boss.colSpan || 1); c++) {
                            bossOccupiedCols.add(c);
                        }
                        const bossRowEnd = boss.row + (boss.rowSpan || 1) - 1;

                        // 既存のブロック（降下してきたもの）のうちボスが占有するセルと重なるものを除去
                        for (let k = newBlocks.length - 1; k >= 0; k--) {
                            const existing = newBlocks[k];
                            if (
                                existing.row <= bossRowEnd &&
                                existing.row >= boss.row &&
                                bossOccupiedCols.has(existing.col)
                            ) {
                                newBlocks.splice(k, 1);
                            }
                        }

                        newBlocks.push(boss);
                    }

                    for (let col = 0; col < GAME_CONSTANTS.COLUMNS; col++) {
                        if (bossOccupiedCols.has(col)) continue; // ボス占有セルをスキップ
                        const newB = createBlock(0, col, nextTurn);
                        if (newB) newBlocks.push(newB);
                    }

                    // DANGER LINEを越えてhpが0になった?ブロックなどをここで取り除く
                    const finalBlocks = newBlocks.filter(b => b.hp > 0);

                    updateState({
                        phase: 'AIMING',
                        blocks: finalBlocks,
                        balls: [],
                        turn: nextTurn,
                        startX: state.balls[0]?.x ?? state.startX, // 集まった位置
                        firstDropX: null,
                        dropOffset: 0,
                        particles: [], // ターン開始時に消去
                    });
                }
            } else {
                updateState({ dropOffset: newOffset, particles: state.particles }); // Keep particles during drop animation
            }

            requestRef.current = requestAnimationFrame(tick);
            return;
        }

        if (state.phase !== 'SHOOTING') {
            requestRef.current = requestAnimationFrame(tick);
            return;
        }

        // 物理シミュレーションを更新
        const balls = state.balls.map(b => ({ ...b }));
        const blocks = state.blocks.map(b => ({ ...b }));
        const particles = state.particles.map(p => ({ ...p }));
        let { firstDropX, score } = state;
        let activeBallsCount = 0;
        let ballCountDelta = 0; // このフレームで追加されるボール数
        const speedMult = (() => {
            if (state.fastForward) return 2;
            // 発射後30秒以上ボールが動いている場合は強制10倍速
            if (Date.now() - shootStartTimeRef.current > 30000) return 10;
            return 1;
        })();

        // パーティクルの更新
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx * speedMult;
            p.y += p.vy * speedMult;
            p.life -= 1 * speedMult;
            if (p.life <= 0) {
                particles.splice(i, 1);
            }
        }

        for (let i = 0; i < balls.length; i++) {
            const ball = balls[i];

            if (!ball.active) continue; // 完全に静止し、回収済みのボール

            if (ball.delay > 0) {
                ball.delay -= speedMult;
                activeBallsCount++;
                continue;
            }

            activeBallsCount++; // 初期の時点ではアクティブなボールとしてカウント

            // サブステップ方式：1フレームの移動をボール半径の半分以下のステップに分割し
            // すり抜け（トンネリング）を完全に防止する
            const totalSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy) * speedMult;
            const maxStep = GAME_CONSTANTS.BALL_RADIUS * 0.5; // 1ステップの最大距離 = ボール半径の半分
            const subSteps = Math.max(1, Math.ceil(totalSpeed / maxStep));
            const subMult = speedMult / subSteps; // 各サブステップの倍率
            let landed = false;

            for (let s = 0; s < subSteps; s++) {
                if (landed) break;

                // 移動（微小ステップ）
                ball.x += ball.vx * subMult;
                ball.y += ball.vy * subMult;

                // 床衝突（着地と回収）
                if (ball.y + GAME_CONSTANTS.BALL_RADIUS >= FLOOR_Y) {
                    ball.y = FLOOR_Y - GAME_CONSTANTS.BALL_RADIUS;
                    ball.vy = 0;
                    ball.vx = 0;

                    if (firstDropX === null) {
                        firstDropX = ball.x;
                        ball.active = false;
                        activeBallsCount--;
                    } else {
                        const moveSpeed = GAME_CONSTANTS.BALL_SPEED_BASE * 3 * speedMult;
                        if (Math.abs(ball.x - firstDropX) > moveSpeed) {
                            ball.x += ball.x < firstDropX ? moveSpeed : -moveSpeed;
                        } else {
                            ball.x = firstDropX;
                            ball.active = false;
                            activeBallsCount--;
                        }
                    }
                    landed = true;
                    break;
                }

                // 壁反射（左右）
                if (ball.x - GAME_CONSTANTS.BALL_RADIUS <= 0) {
                    ball.x = GAME_CONSTANTS.BALL_RADIUS;
                    ball.vx *= -1;
                    ball.hitBlockId = null;
                    playBallBounce();
                } else if (ball.x + GAME_CONSTANTS.BALL_RADIUS >= PLAY_AREA_WIDTH) {
                    ball.x = PLAY_AREA_WIDTH - GAME_CONSTANTS.BALL_RADIUS;
                    ball.vx *= -1;
                    ball.hitBlockId = null;
                    playBallBounce();
                }

                // 天井反射
                if (ball.y - GAME_CONSTANTS.BALL_RADIUS <= 0) {
                    ball.y = GAME_CONSTANTS.BALL_RADIUS;
                    ball.vy *= -1;
                    ball.hitBlockId = null;
                    playBallBounce();
                }

                // ブロックとの衝突判定
                for (let j = 0; j < blocks.length; j++) {
                    const block = blocks[j];
                    if (block.hp <= 0) continue;

                    const colLine = checkCircleAABBCollision(ball, block, BLOCK_WIDTH, BLOCK_HEIGHT);

                    if (colLine.hit) {
                        // めり込み補正：少し余分に押し出して視覚的な食い込みを防止
                        const pushOut = colLine.overlap + 1;
                        ball.x += colLine.normalX * pushOut;
                        ball.y += colLine.normalY * pushOut;

                        if (ball.hitBlockId === block.id) {
                            // 同一ブロックへの連続接触：位置補正のみ行い速度反転・HP処理はスキップ
                            continue;
                        }

                        // 法線方向への鏡面反射（三角ブロックの斜め法線にも正確に対応）
                        const dot = ball.vx * colLine.normalX + ball.vy * colLine.normalY;
                        ball.vx -= 2 * dot * colLine.normalX;
                        ball.vy -= 2 * dot * colLine.normalY;

                        ball.hitBlockId = block.id;

                        // HPを減らす（?ブロック(ITEM_RANDOM)は何度当たっても減らない）
                        if (block.type !== 'ITEM_RANDOM') {
                            block.hp -= 1;
                        }
                        score += 10;

                        // 特殊ブロック破壊時・被弾時の処理
                        if (block.hp <= 0 || block.type === 'ITEM_RANDOM') {
                            const blockCenterX = block.col * BLOCK_WIDTH + BLOCK_WIDTH / 2;
                            const blockCenterY = block.row * BLOCK_HEIGHT + BLOCK_HEIGHT / 2;

                            // 破壊音
                            if (block.hp <= 0) {
                                if (block.type === 'HARD') {
                                    playHardBreak();
                                } else if (block.type === 'NORMAL' || block.type === 'TRIANGLE_BL' || block.type === 'TRIANGLE_BR') {
                                    playBlockBreak();
                                }
                            }

                            if (block.type === 'ITEM_ADD_BALL') {
                                ballCountDelta += 1;
                                playBallAdd();
                                // 取得エフェクト（上にゆっくり消えるテキスト）
                                particles.push({
                                    id: `pt_${Date.now()}_${Math.random()}`,
                                    x: blockCenterX, y: blockCenterY,
                                    vx: 0, vy: -1.5,
                                    life: 90, maxLife: 90, color: '#00E5FF', size: 18, type: 'TEXT', text: '+1 BALL'
                                });
                            } else if (block.type === 'ITEM_BOMB') {
                                playBombExplode();
                                // 爆発エフェクトの発生（星形パーティクルをランダムな方向・速度で大量に飛ばす）
                                for (let p = 0; p < 20; p++) {
                                    const angle = Math.random() * Math.PI * 2;
                                    const speed = 3 + Math.random() * 6; // 3〜9のランダム速度
                                    const isCore = Math.random() > 0.5; // 半分は黄色/オレンジ系に
                                    particles.push({
                                        id: `pt_${Date.now()}_${Math.random()}_${p}`,
                                        x: blockCenterX, y: blockCenterY,
                                        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                                        life: 30 + Math.random() * 20, maxLife: 50, // 寿命もランダム
                                        color: isCore ? '#FFAB40' : '#FF1744',
                                        size: 8 + Math.random() * 12, type: 'STAR'
                                    });
                                }

                                // 周囲8マスのブロックを即時全破壊（BOSSブロックとITEM_ADD_BALLは対象外）
                                const bRow = block.row;
                                const bCol = block.col;
                                for (let k = 0; k < blocks.length; k++) {
                                    const target = blocks[k];
                                    if (target.id === block.id || target.hp <= 0) continue;
                                    if (target.type === 'BOSS') continue; // BOSSは爆弾で消えない
                                    if (target.type === 'ITEM_ADD_BALL') continue; // +ブロックは爆弾で消えない
                                    if (Math.abs(target.row - bRow) <= 1 && Math.abs(target.col - bCol) <= 1) {
                                        score += target.hp * 10;
                                        target.hp = 0;
                                    }
                                }
                            } else if (block.type === 'ITEM_RANDOM') {
                                // 発動エフェクト
                                for (let p = 0; p < 4; p++) {
                                    particles.push({
                                        id: `pt_${Date.now()}_${Math.random()}_${p}`,
                                        x: blockCenterX, y: blockCenterY,
                                        vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4,
                                        life: 15, maxLife: 15, color: '#D500F9', size: 8, type: 'CIRCLE'
                                    });
                                }

                                // ボールを「当たった面の法線方向」を中心としたランダムな角度に反射させる
                                const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
                                // 法線方向の角度を取得
                                const normalAngle = Math.atan2(colLine.normalY, colLine.normalX);
                                // 法線方向から左右に最大60度（計120度）の範囲でランダムに散らす
                                const scatterRange = Math.PI * (120 / 180);
                                const randomAngle = normalAngle + (Math.random() - 0.5) * scatterRange;

                                ball.vx = Math.cos(randomAngle) * speed;
                                ball.vy = Math.sin(randomAngle) * speed;

                                // スタック防止：さらに強力に押し出して、次のステップで再接触しないようにする
                                ball.x += colLine.normalX * 10;
                                ball.y += colLine.normalY * 10;
                            } else if (block.hp <= 0 && block.type === 'BOSS') {
                                playBossDown();
                                // BOSSブロック擃滅：周囲（左号2列・上下1列）のブロックを爆発・全消
                                const bossColStart = block.col;
                                const bossColEnd = block.col + (block.colSpan || 1) - 1;
                                const bossRowStart = block.row;
                                const bossRowEnd = block.row + (block.rowSpan || 1) - 1;

                                for (let k = 0; k < blocks.length; k++) {
                                    const target = blocks[k];
                                    if (target.id === block.id || target.hp <= 0) continue;
                                    const colDist = Math.min(
                                        Math.abs(target.col - bossColStart),
                                        Math.abs(target.col - bossColEnd)
                                    );
                                    const rowDist = Math.min(
                                        Math.abs(target.row - bossRowStart),
                                        Math.abs(target.row - bossRowEnd)
                                    );
                                    // 左右2列・上下1列の範囲
                                    if (colDist <= 2 && rowDist <= 1) {
                                        // +ブロックが巻き込まれたらボール+1（通常取得と同じ判定）
                                        if (target.type === 'ITEM_ADD_BALL') {
                                            ballCountDelta += 1;
                                            const cx = target.col * BLOCK_WIDTH + BLOCK_WIDTH / 2;
                                            const cy = target.row * BLOCK_HEIGHT + BLOCK_HEIGHT / 2;
                                            particles.push({
                                                id: `pt_boss_add_${Date.now()}_${Math.random()}`,
                                                x: cx, y: cy,
                                                vx: 0, vy: -1.5,
                                                life: 90, maxLife: 90, color: '#00E5FF', size: 18, type: 'TEXT', text: '+1 BALL'
                                            });
                                            target.hp = 0;
                                            continue;
                                        }

                                        score += target.hp * 10;
                                        target.hp = 0;

                                        // 爆発エフェクト
                                        const cx = target.col * BLOCK_WIDTH + BLOCK_WIDTH / 2;
                                        const cy = target.row * BLOCK_HEIGHT + BLOCK_HEIGHT / 2;
                                        for (let p = 0; p < 10; p++) {
                                            const angle = Math.random() * Math.PI * 2;
                                            const spd = 2 + Math.random() * 5;
                                            particles.push({
                                                id: `pt_boss_${Date.now()}_${Math.random()}_${p}`,
                                                x: cx, y: cy,
                                                vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd,
                                                life: 30 + Math.random() * 20, maxLife: 50,
                                                color: Math.random() > 0.5 ? '#FF4444' : '#FFD700',
                                                size: 8 + Math.random() * 10, type: 'STAR'
                                            });
                                        }
                                    }
                                }
                                // BOSS嶻箼自体の大爆発エフェクト
                                for (let p = 0; p < 30; p++) {
                                    const angle = Math.random() * Math.PI * 2;
                                    const spd = 4 + Math.random() * 8;
                                    particles.push({
                                        id: `pt_bosscore_${Date.now()}_${Math.random()}_${p}`,
                                        x: blockCenterX, y: blockCenterY,
                                        vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd,
                                        life: 40 + Math.random() * 30, maxLife: 70,
                                        color: Math.random() > 0.5 ? '#FF0000' : '#FFD700',
                                        size: 10 + Math.random() * 15, type: 'STAR'
                                    });
                                }
                                score += 500; // BOSS撃沈ボーナス
                                particles.push({
                                    id: `pt_bosstext_${Date.now()}`,
                                    x: blockCenterX, y: blockCenterY - 30,
                                    vx: 0, vy: -1.5,
                                    life: 90, maxLife: 90, color: '#FFD700', size: 22, type: 'TEXT', text: 'BOSS DOWN! +500'
                                });
                            }
                        }

                        break; // このボールに関しては他のブロックは見ない
                    }
                }
            } // サブステップのforループ終了

            if (landed) {
                continue; // 着地したボールは次のボールの処理へ
            }
        }

        const remainingBlocks = blocks.filter(b => b.hp > 0);

        if (activeBallsCount === 0) {
            // 全ボール落下完了 → ターン終了演出(GATHERING)へ移行
            updateState({
                phase: 'GATHERING',
                blocks: remainingBlocks,
                balls,
                particles,
                score,
                ballCount: state.ballCount + ballCountDelta,
            });
        } else {
            // まだボールが動いている
            gameStateRef.current = {
                ...state,
                balls,
                blocks: remainingBlocks,
                particles,
                firstDropX,
                score,
                ballCount: state.ballCount + ballCountDelta,
            };
            forceRender({}); // 描画を更新
        }

        requestRef.current = requestAnimationFrame(tick);
    }, [updateState]);

    useEffect(() => {
        requestRef.current = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(requestRef.current);
    }, [tick]);

    return {
        gameState: gameStateRef.current,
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
    };
}
