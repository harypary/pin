// 効果音・BGMは無効（スマホで動作しないため削除）

export async function initSoundManager(): Promise<void> { }
export function setSoundState(_enabled: boolean): void { }
export async function startBGM(): Promise<void> { }
export async function stopBGM(): Promise<void> { }

export function playBlockBreak(): void { }
export function playHardBreak(): void { }
export function playBallBounce(): void { }
export function playBombExplode(): void { }
export function playBallAdd(): void { }
export function playGameOver(): void { }
export function playBossDown(): void { }
export function playShoot(): void { }
export function playRandomScatter(): void { }
