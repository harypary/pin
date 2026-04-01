import { GAME_CONSTANTS } from './constants';
import { Ball, Block } from './types';

const NO_HIT = { hit: false, normalX: 0, normalY: 0, overlap: 0 };

export function checkCircleAABBCollision(
    ball: Ball,
    block: Block,
    blockWidth: number,
    blockHeight: number
): { hit: boolean; normalX: number; normalY: number; overlap: number } {
    const rectX = block.col * blockWidth;
    const rectY = block.row * blockHeight;

    const margin = GAME_CONSTANTS.BLOCK_MARGIN;
    const cSpan = block.colSpan || 1;
    const rSpan = block.rowSpan || 1;
    const totalW = blockWidth * cSpan;
    const totalH = blockHeight * rSpan;
    const left = rectX + margin;
    const right = rectX + totalW - margin;
    const top = rectY + margin;
    const bottom = rectY + totalH - margin;
    const R = GAME_CONSTANTS.BALL_RADIUS;
    const w = right - left;
    const h = bottom - top;

    // ──────────────────────────────────
    // 三角ブロック判定
    // ──────────────────────────────────
    // TRIANGLE_BL: 頂点 = 左上(left,top), 左下(left,bottom), 右下(right,bottom)
    //   斜辺 = 左上→右下  実体は斜辺の下側
    //   ローカル座標で実体 = ly >= lx
    //
    // TRIANGLE_BR: 頂点 = 右上(right,top), 左下(left,bottom), 右下(right,bottom)
    //   斜辺 = 右上→左下  実体は斜辺の下側
    //   ローカル座標で実体 = ly >= (1 - lx)

    if (block.type === 'TRIANGLE_BL' || block.type === 'TRIANGLE_BR') {
        const lx = (ball.x - left) / w;
        const ly = (ball.y - top) / h;

        // ボールが三角形の実体側にいるかチェック（ボール半径のマージン込み）
        const rMargin = R / Math.min(w, h) * 1.2; // 半径分のローカル座標マージン
        let isSolid: boolean;

        if (block.type === 'TRIANGLE_BL') {
            // 実体: ly >= lx (左上→右下の斜辺より下)
            isSolid = ly >= lx - rMargin;
        } else {
            // 実体: ly >= 1 - lx (右上→左下の斜辺より下)
            isSolid = ly >= (1 - lx) - rMargin;
        }

        if (!isSolid) {
            // ボールは空白部分にいる → 衝突なし
            return NO_HIT;
        }

        // 斜辺への距離を計算
        // TRIANGLE_BL斜辺: (left,top) → (right,bottom)
        // TRIANGLE_BR斜辺: (right,top) → (left,bottom)
        let hx0: number, hy0: number, hx1: number, hy1: number;
        if (block.type === 'TRIANGLE_BL') {
            hx0 = left; hy0 = top; hx1 = right; hy1 = bottom;
        } else {
            hx0 = right; hy0 = top; hx1 = left; hy1 = bottom;
        }

        // ボールから斜辺線分への最短距離
        const edx = hx1 - hx0, edy = hy1 - hy0;
        const edLen2 = edx * edx + edy * edy;
        const t = Math.max(0, Math.min(1, ((ball.x - hx0) * edx + (ball.y - hy0) * edy) / edLen2));
        const cpx = hx0 + t * edx, cpy = hy0 + t * edy;
        const dx = ball.x - cpx, dy = ball.y - cpy;
        const hypDist = Math.sqrt(dx * dx + dy * dy);

        if (hypDist <= R) {
            // 斜辺に衝突！
            const overlap = R - hypDist;

            let nx: number, ny: number;
            if (hypDist > 0.01) {
                nx = dx / hypDist;
                ny = dy / hypDist;
            } else {
                // ボール中心が斜辺上 → 斜辺の法線で応答
                // TRIANGLE_BL: 斜辺(w,h) の外向き法線(空白側) = (h, -w) 正規化
                // TRIANGLE_BR: 斜辺(-w,h) の外向き法線(空白側) = (-h, -w) 正規化
                const len = Math.sqrt(w * w + h * h);
                if (block.type === 'TRIANGLE_BL') {
                    nx = h / len;
                    ny = -w / len;
                } else {
                    nx = -h / len;
                    ny = -w / len;
                }
            }
            return { hit: true, normalX: nx, normalY: ny, overlap };
        }

        // 斜辺に当たらなければ、通常のAABB判定にフォールスルー
        // （三角形の底辺や側辺はAABBの辺と同じ）
    }

    // ──────────────────────────────────
    // 通常ブロック（AABB）
    // ──────────────────────────────────
    let testX = ball.x;
    let testY = ball.y;

    if (ball.x < left) testX = left;
    else if (ball.x > right) testX = right;

    if (ball.y < top) testY = top;
    else if (ball.y > bottom) testY = bottom;

    const distX = ball.x - testX;
    const distY = ball.y - testY;
    const distance = Math.sqrt(distX * distX + distY * distY);

    if (distance <= R) {
        // 三角ブロックの場合、AABBヒットしても空白部分ならスキップ
        if (block.type === 'TRIANGLE_BL' || block.type === 'TRIANGLE_BR') {
            const lx = (ball.x - left) / w;
            const ly = (ball.y - top) / h;
            const rM = R / Math.min(w, h);

            if (block.type === 'TRIANGLE_BL' && ly < lx - rM) return NO_HIT;
            if (block.type === 'TRIANGLE_BR' && ly < (1 - lx) - rM) return NO_HIT;
        }

        if (distance === 0) {
            // ボール中心がブロック内部にある（完全めりこみ）
            const dLeft = ball.x - left;
            const dRight = right - ball.x;
            const dTop = ball.y - top;
            const dBottom = bottom - ball.y;
            const minDist = Math.min(dLeft, dRight, dTop, dBottom);

            if (minDist === dLeft)
                return { hit: true, normalX: -1, normalY: 0, overlap: R + dLeft };
            if (minDist === dRight)
                return { hit: true, normalX: 1, normalY: 0, overlap: R + dRight };
            if (minDist === dTop)
                return { hit: true, normalX: 0, normalY: -1, overlap: R + dTop };
            return { hit: true, normalX: 0, normalY: 1, overlap: R + dBottom };
        }

        const overlap = R - distance;
        const absDistX = Math.abs(distX);
        const absDistY = Math.abs(distY);

        if (absDistX >= absDistY) {
            return { hit: true, normalX: ball.x < (left + right) / 2 ? -1 : 1, normalY: 0, overlap };
        } else {
            return { hit: true, normalX: 0, normalY: ball.y < (top + bottom) / 2 ? -1 : 1, overlap };
        }
    }

    return NO_HIT;
}
