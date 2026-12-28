const { assert, fs, path, test, root, loadModule } = require('./helpers/harness.cjs')

const cards = JSON.parse(fs.readFileSync(path.join(root, 'assets/cards.json'), 'utf8'))
const players = { Dino: '呂蒙', Tux: '張飛' }

// 頁面真的有用這個函式組出紀錄
const page = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
const log = (event, message, data) => {
    if (!/let eventMessage = eventLogText\(/.test(page)) return message
    const { eventLogText } = loadModule('src/utils/eventLog.ts')
    return eventLogText({ event, message, data }, (id) => players[id], (id) => cards[id]?.name)
}

test('摸牌、裝備、回血：看得出是誰、是什麼', () => {
    assert.equal(log('DrawCardEvent', '玩家摸牌', { size: 2, cards: [], drawCardPlayerId: 'Dino' }), '呂蒙 摸 2 張牌')
    assert.equal(log('PlayEquipmentEvent', '玩家出裝備卡', { playerId: 'Tux', cardId: 'ES2015', deprecatedCardId: '' }), '張飛 裝備 八卦陣')
    assert.equal(log('PeachEvent', '玩家出桃', { playerId: 'Tux', from: 0, to: 1 }), '張飛 回復 1 點體力')
})

test('結束出牌、要棄幾張：看得出是誰、幾張', () => {
    assert.equal(log('FinishActionEvent', '結束出牌', { playerId: 'Dino' }), '呂蒙 結束出牌')
    assert.equal(log('NotifyDiscardEvent', '通知棄牌', { discardCount: 2, discardPlayerId: 'Dino' }), '呂蒙 需要棄 2 張牌')
    assert.equal(log('NotifyDiscardEvent', '通知棄牌', { discardCount: 0, discardPlayerId: 'Dino' }), '呂蒙 不用棄牌')
})

test('武器和護駕：看得出是誰發動', () => {
    const hit = { attackerPlayerId: 'Dino', targetPlayerId: 'Tux' }
    assert.equal(log('BlackPommelEffectEvent', '青釭劍發動，殺無視防具', hit), '呂蒙 發動青虹劍，無視 張飛 的防具')
    assert.equal(log('GreenDragonCrescentBladeTriggerEvent', '青龍偃月刀發動', hit), '呂蒙 發動青龍偃月刀，對 張飛 再出一張殺')
    assert.equal(log('UseQilinBowCardEffectEvent', '發動效果麒麟弓效果', { mountCardId: 'EHK052' }), '麒麟弓發動')
    assert.equal(log('RemoveHorseEvent', '移除馬匹', { playerId: 'Tux', mountCardId: 'EH5044' }), `張飛 的 ${cards.EH5044.name} 被移除`)
    assert.equal(log('HuJiaEffectEvent', '護駕回應', { playerId: 'Tux', caoCaoPlayerId: 'Dino', accepted: false }), '張飛 不替 呂蒙 出閃')
})

test('「要否要」改成「是否要」', () => {
    assert.equal(log('AskDodgeEvent', '請問 呂蒙 要否要出閃', { playerId: 'Dino' }), '請問 呂蒙 是否要出閃')
})

test('沒有對應的事件、資料不齊、找不到名字：照原本的文字', () => {
    assert.equal(log('RoundEndEvent', '回合已結束', ''), '回合已結束')
    assert.equal(log('DrawCardEvent', '玩家摸牌', null), '玩家摸牌')
    assert.equal(log('DrawCardEvent', '玩家摸牌', { size: 2, drawCardPlayerId: '沒有這個人' }), '玩家摸牌')
    assert.equal(log('PlayEquipmentEvent', '玩家出裝備卡', { playerId: 'Tux', cardId: '沒有這張' }), '玩家出裝備卡')
})
