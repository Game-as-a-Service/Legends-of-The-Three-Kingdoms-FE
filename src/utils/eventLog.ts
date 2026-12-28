// 出牌紀錄：後端有些事件只給固定的一句話（「玩家摸牌」「玩家出裝備卡」），看不出是誰、是哪張牌，
// 有幾句還寫錯字（「要否要」「發動效果麒麟弓效果」）。這裡用事件裡的資料換成看得懂的句子；
// 沒有對應、或資料不齊時，照原本的文字顯示。

interface LogEvent {
    event?: string
    message?: string
    data?: any
}

type NameOf = (id: string) => string | undefined

const LINES: Record<string, (d: any, player: NameOf, card: NameOf) => string | false> = {
    DrawCardEvent: (d, player) => d.size > 0 && `${player(d.drawCardPlayerId)} 摸 ${d.size} 張牌`,
    PlayEquipmentEvent: (d, player, card) => `${player(d.playerId)} 裝備 ${card(d.cardId)}`,
    PeachEvent: (d, player) =>
        d.to > d.from && `${player(d.playerId)} 回復 ${d.to - d.from} 點體力`,
    SomethingForNothingEvent: (d, player) => `${player(d.playerId)} 的無中生有生效`,
    FinishActionEvent: (d, player) => `${player(d.playerId)} 結束出牌`,
    NotifyDiscardEvent: (d, player) =>
        d.discardCount > 0
            ? `${player(d.discardPlayerId)} 需要棄 ${d.discardCount} 張牌`
            : `${player(d.discardPlayerId)} 不用棄牌`,
    SkipEquipmentEffectEvent: (d, player, card) => `${player(d.playerId)} 不發動 ${card(d.cardId)}`,
    UseQilinBowCardEffectEvent: () => '麒麟弓發動',
    RemoveHorseEvent: (d, player, card) => `${player(d.playerId)} 的 ${card(d.mountCardId)} 被移除`,
    // 牌面寫的是「青虹劍」，紀錄用同一個名字
    BlackPommelEffectEvent: (d, player) =>
        `${player(d.attackerPlayerId)} 發動青虹劍，無視 ${player(d.targetPlayerId)} 的防具`,
    GreenDragonCrescentBladeTriggerEvent: (d, player) =>
        `${player(d.attackerPlayerId)} 發動青龍偃月刀，對 ${player(d.targetPlayerId)} 再出一張殺`,
    StonePiercingAxeTriggerEvent: (d, player) =>
        `${player(d.attackerPlayerId)} 發動貫石斧，棄兩張牌讓殺命中 ${player(d.targetPlayerId)}`,
    ViperSpearKillTriggerEvent: (d, player) =>
        `${player(d.attackerPlayerId)} 發動丈八蛇矛，用兩張手牌當殺`,
    HuJiaEffectEvent: (d, player) =>
        d.accepted
            ? `${player(d.playerId)} 替 ${player(d.caoCaoPlayerId)} 出閃`
            : `${player(d.playerId)} 不替 ${player(d.caoCaoPlayerId)} 出閃`,
}

export const eventLogText = (event: LogEvent, playerName: NameOf, cardName: NameOf) => {
    const original = event.message?.replace('要否要', '是否要')
    const line = LINES[event.event || '']
    if (!line || !event.data) return original
    let complete = true
    const named = (lookup: NameOf) => (id: string) => {
        const name = id ? lookup(id) : undefined
        if (!name) complete = false
        return name
    }
    const text = line(event.data, named(playerName), named(cardName))
    return text && complete ? text : original
}
