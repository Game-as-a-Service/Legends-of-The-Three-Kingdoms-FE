// 空城（諸葛亮，鎖定技）：沒有手牌時，不能成為殺或決鬥的目標。
// 後端會以 400 拒絕；前端在所有選殺／決鬥目標的地方先擋掉（純函式，方便測試）。
export interface KongChengTarget {
    id?: string
    generalId?: string
    general?: { name?: string } | null
    hand?: { size?: number } | null
    isDead?: () => boolean
}

export const KONG_CHENG_GENERAL_ID = 'SHU004'

export const hasKongCheng = (player: KongChengTarget | null | undefined) =>
    !!player && (player.generalId === KONG_CHENG_GENERAL_ID || player.general?.name === '諸葛亮')

// 目前受空城保護：有空城、存活、手牌數為 0（沒有手牌數資料時不擋，交給後端判斷）
export const isKillOrDuelImmune = (player: KongChengTarget | null | undefined) =>
    !!player && hasKongCheng(player) && !player.isDead?.() && player.hand?.size === 0

export const kongChengBlockedReason = (player: KongChengTarget | null | undefined) =>
    `${player?.general?.name || player?.id || '諸葛亮'} 空城：沒有手牌時不能成為殺或決鬥的目標。`
