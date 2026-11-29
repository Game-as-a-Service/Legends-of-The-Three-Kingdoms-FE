// 座位存活狀態判斷（純函式，方便測試）。
// 後端有 seats[].healthStatus 時以它為準；舊版後端沒有這個欄位時用 hp / round.dyingPlayer / gamePhase 推斷，
// 並以 SettlementEvent（陣亡結算）補強：瀕死與陣亡的 hp 都是 0，光看 hp 分不出來。
export type HealthStatus = 'ALIVE' | 'DYING' | 'DEATH'

export interface SeatHealthInput {
    id: string
    hp: number
    healthStatus?: string | null
}

export interface SeatHealthContext {
    dyingPlayer?: string | null
    gamePhase?: string | null
    // 已收到 SettlementEvent 的玩家 id（一旦陣亡就不會復活）
    settledPlayerIds?: Iterable<string>
}

const HEALTH_STATUSES: HealthStatus[] = ['ALIVE', 'DYING', 'DEATH']

export const isHealthStatus = (value: unknown): value is HealthStatus =>
    typeof value === 'string' && (HEALTH_STATUSES as string[]).includes(value)

export const resolveHealthStatus = (
    seat: SeatHealthInput,
    context: SeatHealthContext = {},
): HealthStatus => {
    const settled = new Set(context.settledPlayerIds || [])
    if (settled.has(seat.id)) return 'DEATH'
    if (isHealthStatus(seat.healthStatus)) return seat.healthStatus
    // 舊版後端 fallback
    if (seat.hp > 0) return 'ALIVE'
    if (context.dyingPlayer === seat.id) return 'DYING'
    // 求桃階段但不知道是誰瀕死：保守當瀕死，等 SettlementEvent 再標陣亡
    if (context.gamePhase === 'GeneralDying' && !context.dyingPlayer) return 'DYING'
    return 'DEATH'
}

const ROLE_IDS = ['Monarch', 'Minister', 'Rebel', 'Traitor']

// 身分被遮蔽（'' 或未知值）時，用 SettlementEvent 公開的身分補上
export const resolveRoleId = (
    roleId: string | null | undefined,
    revealedRole: string | null | undefined,
): string => {
    if (roleId && ROLE_IDS.includes(roleId)) return roleId
    if (revealedRole && ROLE_IDS.includes(revealedRole)) return revealedRole
    return roleId || ''
}
