const { assert, test, loadModule, makePlayer, makeGame, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const { handleAskSkillEffectEvent } = loadModule('src/events/askSkillEffectEvent.ts')
const plain = (value) => JSON.parse(JSON.stringify(value))
const peachId = cardIdMatching((card) => card.name === '桃')
const bowId = cardIdMatching((card) => card.name === '麒麟弓')
const armorId = cardIdMatching((card) => card.name === '八卦陣')

// 座位順序：大喬 → 攻擊者張飛 → 甘寧（距離 2）→ 陸遜（距離 2）→ 黃蓋（距離 1）
function askLiuLi({ hand = [peachId], equipments = ['', '', '', ''], halberdEvents = [] } = {}) {
    const calls = []
    const game = makeGame()
    game.gameData.round = { currentRoundPlayer: '張飛' }
    game.useSkillEffect = (...args) => calls.push(args)
    game.hintInstance = null
    const player = makePlayer(game)
    game.me = player
    player.hp = 3
    player.general = { name: '大喬' }
    player.hasHorseSkill = () => false
    player.hand = { size: hand.length, cardIds: hand }
    player.equipments = equipments
    player.seats = game.seats = ['張飛', '甘寧', '陸遜', '黃蓋'].map((name) => ({
        id: name, hp: 4, general: { name }, hand: { size: 2 }, equipments: ['', '', '', ''],
        isDead: () => false, hasHorseSkill: () => false, setPlayerSelected() {}, setOutOfDistance() {},
    }))
    game.getAliveSeats = () => [player, ...player.seats]
    player.beginPlayerPick = (options) => { player.pick = options }
    player.clearPlayerPick = () => {}
    halberdEvents.forEach((event) => game.eventHandler(event))
    handleAskSkillEffectEvent(player, {
        event: 'AskSkillEffectEvent',
        data: { skillName: '流離', dataPlayerId: '張飛', options: ['ACCEPT', 'SKIP'] },
    })
    return { player, calls }
}
const targets = (player) => plain(player.pick.candidates.map((seat) => seat.id))

test('流離：可以轉移給武器攻擊範圍內的人，不只距離 1（陸遜也可以，謙遜不擋殺）', () => {
    const { player, calls } = askLiuLi({ equipments: [bowId, '', '', ''] })
    player.confirm.handleConfirm()
    player.selection.handleConfirm(peachId)
    assert.deepEqual(targets(player), ['甘寧', '陸遜', '黃蓋'])
    player.pick.onConfirm(player.seats[1])
    assert.deepEqual(plain(calls), [['流離', 'ACCEPT', [peachId], '甘寧']])
})

test('流離：可以棄裝備；棄掉武器後，攻擊範圍不再計入武器', () => {
    const { player } = askLiuLi({ equipments: [bowId, '', '', ''] })
    player.confirm.handleConfirm()
    assert.deepEqual(plain(player.selection.cardIds), [peachId, bowId])
    player.selection.handleConfirm(bowId)
    assert.deepEqual(targets(player), ['黃蓋'])
})

test('流離：沒有手牌但有裝備時仍可發動', () => {
    const { player } = askLiuLi({ hand: [], equipments: ['', armorId, '', ''] })
    assert.equal(player.confirm.confirmText, '發動流離')
    player.confirm.handleConfirm()
    assert.deepEqual(plain(player.selection.cardIds), [armorId])
})

const halberd = (targetPlayerIds) => ({
    event: 'HeavenlyDoubleHalberdKillTriggerEvent', data: { attackerPlayerId: '不在場', cardId: 'BS8008', targetPlayerIds },
})

test('流離：方天畫戟的殺不能轉移給這張殺的其他目標', () => {
    const { player } = askLiuLi({ equipments: [bowId, '', '', ''], halberdEvents: [halberd(['me', '陸遜'])] })
    player.confirm.handleConfirm()
    player.selection.handleConfirm(peachId)
    assert.deepEqual(targets(player), ['甘寧', '黃蓋'])
})
