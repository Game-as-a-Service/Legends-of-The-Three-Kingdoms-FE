const { assert, test, loadModule, makePlayer, modal } = require('./helpers/harness.cjs')

const { handleAskSkillEffectEvent } = loadModule('src/events/askSkillEffectEvent.ts')

// 沒有牌可用時只剩一個選擇，畫面上只能有一個按鈕（不能是兩個一樣的「略過」）
function ask(skillName, data = {}) {
    const calls = []
    const player = makePlayer({ useSkillEffect: (...args) => calls.push([...args]), canSnatch: () => false })
    player.hand = { size: 0, cardIds: [] }
    player.handCards = []
    player.seats = [{ id: 'b', hp: 4, general: { name: '甘寧' }, hand: { size: 0 }, equipments: [] }]
    const confirms = []
    player.useConfirmModal = (options) => confirms.push(options)
    handleAskSkillEffectEvent(player, {
        event: 'AskSkillEffectEvent',
        data: { skillName, dataPlayerId: 'b', dataCardIds: [], options: ['ACCEPT', 'SKIP'], ...data },
    })
    return { calls, options: confirms.at(-1) }
}

for (const [skillName, label, choice] of [
    ['反饋', '略過', 'SKIP'],
    ['鬼才', '略過', 'SKIP'],
    ['流離', '略過', 'SKIP'],
    ['激將', '拒絕', 'DECLINE'],
]) {
    test(`${skillName}：沒有可用的牌時只顯示一個按鈕`, () => {
        const { calls, options } = ask(skillName)
        assert.equal(options.confirmText, label)
        assert.equal(options.cancelText, '')
        options.handleConfirm()
        assert.equal(calls[0][0], skillName)
        assert.equal(calls[0][1], choice)
    })
}

test('護駕：手上沒有閃時只顯示「拒絕」一個按鈕', () => {
    const calls = []
    const player = makePlayer({ useHuJiaEffect: (...args) => calls.push([...args]) })
    player.hand = { size: 0, cardIds: [] }
    player.handCards = []
    let options = null
    player.useConfirmModal = (value) => { options = value }
    player.hintInstance = modal()
    player.processEvent({ event: 'AskHuJiaEffectEvent', data: { playerId: 'me', dodgeCardIdsInHand: [] } })
    assert.equal(options.confirmText, '拒絕')
    assert.equal(options.cancelText, '')
    options.handleConfirm()
    assert.equal(calls[0][0], 'DECLINE')
})

test('提示訊息只有「知道了」一個按鈕', () => {
    const player = makePlayer({ getActivePlayer: () => 'me', gameData: { round: {} }, selectTargetPlayers: [] })
    let options = null
    player.useConfirmModal = (value) => { options = value }
    player.showKillBlockedReason('測試')
    assert.equal(options.confirmText, '知道了')
    assert.equal(options.cancelText, '')
})

test('青龍偃月刀：手上沒有殺時只能跳過，不會打開空的選牌框', async () => {
    const calls = []
    const player = makePlayer({ useGreenDragonCrescentBladeEffect: async (...args) => calls.push([...args]) })
    player.handCards = [{ id: 'BH2028', name: '閃', instance: modal() }]
    player.processEvent({ event: 'AskGreenDragonCrescentBladeEffectEvent', data: { attackerPlayerId: 'me' } })
    assert.match(player.confirm.message, /沒有可以當殺的牌/)
    assert.equal(player.confirm.confirmText, '跳過')
    assert.equal(player.confirm.cancelText, '')
    player.confirm.handleConfirm()
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(calls[0].join(), 'SKIP,')
})
