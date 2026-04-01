export type BlockType =
    | 'NORMAL'
    | 'HARD'
    | 'TRIANGLE_BL' // 左下向きの斜面
    | 'TRIANGLE_BR' // 右下向きの斜面
    | 'ITEM_BOMB'    // 周囲8マス破壊
    | 'ITEM_ADD_BALL'// ボール追加オーブ
    | 'ITEM_RANDOM'  // ランダム飛散
    | 'BOSS';        // ボスブロック（3×2セル）

export interface Block {
    id: string;
    type: BlockType;
    hp: number;
    maxHp: number;
    row: number; // 0 (top) to N
    col: number; // 0 to COLUMNS-1
    colSpan?: number; // 複数セル幅（ボス用、デフォルト=1）
    rowSpan?: number; // 複数セル高さ（ボス用、デフォルト=1）
}

export interface Ball {
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    active: boolean; // 動いているかどうか
    delay: number;   // 発射待ち時間
    hitBlockId?: string | null; // 連続ヒット防止用
}

export type GamePhase = 'AIMING' | 'SHOOTING' | 'GATHERING' | 'GATHERING_DROP' | 'GAMEOVER' | 'PAUSED';

export interface Particle {
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number; // 残り寿命（フレーム数など）
    maxLife: number;
    color: string;
    size: number;
    type: 'STAR' | 'CIRCLE' | 'TEXT';
    text?: string;
}

export interface GameState {
    blocks: Block[];
    balls: Ball[];
    phase: GamePhase;
    turn: number;
    score: number;
    ballCount: number; // 所持ボール総数
    startX: number; // 射出X
    startY: number; // 射出Y (通常一番下)
    firstDropX: number | null; // ターン中、最初に落ちたボールの位置
    fastForward: boolean; // ×2 早送り中か
    dropOffset?: number; // ブロック降下アニメーション用
    particles: Particle[]; // 描画中のエフェクト用パーティクル
    pausedBeforePhase?: GamePhase; // 一時停止前のフェーズ
}
