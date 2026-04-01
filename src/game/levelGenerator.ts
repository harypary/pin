import { GAME_CONSTANTS } from './constants';
import { Block, BlockType } from './types';

let blockIdCounter = 0;

export function createBlock(row: number, col: number, turn: number): Block | null {
    const rand = Math.random();
    let type: BlockType = 'NORMAL';
    let baseHp = Math.max(15, turn); // 最低HPを15に設定
    let hp = baseHp;

    // 空白マスを多めに（約35%）
    if (rand < 0.35) {
        return null; // 35% 空白
    } else if (rand < 0.40) {
        type = 'ITEM_ADD_BALL'; // 5%
        hp = 1;
    } else if (rand < 0.48) {
        type = 'ITEM_BOMB'; // 3%
        hp = 1;
    } else if (rand < 0.49) {
        type = 'ITEM_RANDOM'; // 1%
        hp = 1;
    } else if (rand < 0.59) {
        type = 'HARD'; // 10%
        hp = baseHp * 2;
    } else if (rand < 0.64) {
        type = 'TRIANGLE_BL'; // 5%
    } else if (rand < 0.69) {
        type = 'TRIANGLE_BR'; // 5%
    } else {
        type = 'NORMAL'; // 残り31%
    }

    return {
        id: `block_${blockIdCounter++}`,
        type,
        hp,
        maxHp: hp,
        row,
        col,
    };
}

// ボスブロックを生成（10ターンごと）
export function createBossBlock(row: number, turn: number): Block {
    const bossHp = turn * 10; // ターン数 × 10のHP
    // ボスは3列幅×2行高さ、中央寄せ配置
    const col = Math.floor((GAME_CONSTANTS.COLUMNS - 3) / 2);

    return {
        id: `boss_${blockIdCounter++}`,
        type: 'BOSS',
        hp: bossHp,
        maxHp: bossHp,
        row,
        col,
        colSpan: 3,
        rowSpan: 2,
    };
}

export function generateInitialBlocks(): Block[] {
    const blocks: Block[] = [];
    // 開始時は上4階層(row 0~3)のみ
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < GAME_CONSTANTS.COLUMNS; col++) {
            const b = createBlock(row, col, 1);
            if (b) blocks.push(b);
        }
    }
    return blocks;
}
