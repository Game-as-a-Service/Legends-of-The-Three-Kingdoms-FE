export interface QianXunTarget {
    id?: string
    generalId?: string
    general?: { name?: string } | null
}

export const isSnatchOrContentmentImmune = (
    player: QianXunTarget | null | undefined,
) =>
    !!player && (player.generalId === 'WU007' || player.general?.name === '陸遜')

export const qianXunBlockedReason = (player: QianXunTarget) =>
    `${player.general?.name || player.id || '陸遜'} 謙遜：不能成為順手牽羊或樂不思蜀的目標。`
