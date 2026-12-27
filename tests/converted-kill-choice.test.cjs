const { assert, test, loadModule, makePlayer, flush, cardData, cardIdMatching, redPeachId, redHorseId, blackKillId } = require('./helpers/harness.cjs')

const { handleAskSkillEffectEvent } = loadModule('src/events/askSkillEffectEvent.ts')
const plain = (value) => JSON.parse(JSON.stringify(value))
const dodgeId = cardIdMatching((card) => card.name === '閃')
const blackScrollId = cardIdMatching((card) => card.name === '閃電' && card.suit === 'spade')

function makeKiller(name, handIds, game) {
    const player = makePlayer(game)
    player.general = { name }
    player.handCards = handIds.map((id) => ({ id, name: cardData[id].name, instance: { setAlpha() {} } }))
    player.hand = { size: handIds.length, cardIds: handIds }
    player.equipments = ['', '', '', redHorseId]
    return player
}

const cases = [
    ['關羽（武聖：紅色手牌和裝備）', '關羽', [blackKillId, redPeachId, blackScrollId], [blackKillId, redPeachId, redHorseId]],
    ['趙雲（龍膽：閃）', '趙雲', [blackKillId, dodgeId, redPeachId], [blackKillId, dodgeId]],
    ['其他武將（只有殺）', '甘寧', [blackKillId, dodgeId, redPeachId], [blackKillId]],
]
for (const [label, name, handIds, expected] of cases) {
    test(`青龍偃月刀追殺可以選的牌：${label}`, async () => {
        const calls = []
        const player = makeKiller(name, handIds, { useGreenDragonCrescentBladeEffect: async (...args) => calls.push(args) })
        player.processEvent({ event: 'AskGreenDragonCrescentBladeEffectEvent', data: { attackerPlayerId: 'me' } })
        player.confirm.handleConfirm()
        assert.deepEqual(plain(player.selection.cardIds), expected)
        player.selection.handleConfirm(expected.at(-1))
        await flush()
        assert.deepEqual(plain(calls), [['KILL', expected.at(-1)]])
    })
    test(`激將代出殺可以選的牌：${label}`, () => {
        const calls = []
        const player = makeKiller(name, handIds, { useSkillEffect: (...args) => calls.push(args) })
        player.seats = [{ id: 'liu', hp: 4, general: { name: '劉備' } }]
        handleAskSkillEffectEvent(player, { event: 'AskSkillEffectEvent', data: { skillName: '激將', dataPlayerId: 'liu' } })
        player.confirm.handleConfirm()
        assert.deepEqual(plain(player.selection.cardIds), expected)
        player.selection.handleConfirm(expected.at(-1))
        assert.deepEqual(plain(calls), [['激將', 'ACCEPT', [expected.at(-1)]]])
    })
}
