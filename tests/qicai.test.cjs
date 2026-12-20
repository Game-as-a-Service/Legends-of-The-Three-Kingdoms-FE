const {
    assert,
    test,
    modal,
    makePlayer,
    makeGame,
    flush,
    cardData,
    cardIdMatching,
} = require('./helpers/harness.cjs')

// 奇才（黃月英）：鎖定技，使用錦囊牌無距離限制。標準版錦囊只有順手牽羊有距離限制。
// 座位：我 → A → B → C；我到 A、C 距離 1，到 B 距離 2。

const SNATCH_ID = cardIdMatching((card) => card.name === '順手牽羊')
const PEACH_ID = cardIdMatching((card) => card.name === '桃')

function makeHandCard(id) {
    return {
        id,
        name: cardData[id].name,
        played: false,
        instance: { ...modal(), alpha: 1, x: 1000, y: 515, setDepth() {}, destroy() {} },
        updateLocation() {},
        playCard() {
            this.played = true
        },
    }
}

function makeSeat(id) {
    return {
        id,
        hp: 3,
        generalId: 'WU002',
        general: { name: '甘寧' },
        hand: { size: 2, cardIds: [] },
        equipments: ['', '', '', ''],
        delayScrolls: [],
        instance: { x: 100, y: 100 },
        isOutofDistance: false,
        isDead() {
            return false
        },
        hasHorseSkill() {
            return false
        },
        setPlayerSelected() {},
        setOutOfDistance(value) {
            this.isOutofDistance = value
        },
    }
}

function makeState({ generalId, generalName }) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me' }
    const calls = []
    game.api = { playCard: async (gameId, params) => calls.push(['playCard', params]) }
    game.assertCanAct = () => {}
    const player = makePlayer(game)
    game.me = player
    player.hp = 3
    player.generalId = generalId
    player.general = { name: generalName }
    player.hasHorseSkill = () => false
    player.equipments = ['', '', '', '']
    player.delayScrolls = []
    player.gamePlayCardHandler = game.gamePlayCardHandler
    player.scene.tweens = { add: (tween) => tween.onComplete?.() }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.weaponActionBorder = modal()
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    player.bindWeaponInteraction = () => {}
    const cardIds = [SNATCH_ID, PEACH_ID]
    player.hand = { size: cardIds.length, cardIds: [...cardIds] }
    player.handCards = cardIds.map(makeHandCard)
    const a = makeSeat('A')
    const b = makeSeat('B')
    const c = makeSeat('C')
    player.seats = game.seats = [a, b, c]
    return { game, player, calls, a, b, c }
}

test('奇才：黃月英出順手牽羊時，距離 2 的角色也可以選', async () => {
    const { game, player, calls, a, b, c } = makeState({
        generalId: 'SHU007',
        generalName: '黃月英',
    })
    player.playCardHandler(player.handCards[0])
    assert.equal(a.isOutofDistance, false)
    assert.equal(b.isOutofDistance, false, '奇才無距離限制，距離 2 的 B 不能被淡化')
    assert.equal(c.isOutofDistance, false)

    game.handleClickPlayer(b)
    await flush()
    assert.equal(calls.length, 1)
    assert.equal(calls[0][1].targetPlayerId, 'B')
    assert.equal(calls[0][1].cardId, SNATCH_ID)
})

test('奇才：沒有奇才的角色出順手牽羊，距離 2 的角色仍不可選', () => {
    const { player, a, b, c } = makeState({ generalId: 'WU002', generalName: '甘寧' })
    player.playCardHandler(player.handCards[0])
    assert.equal(a.isOutofDistance, false)
    assert.equal(b.isOutofDistance, true)
    assert.equal(c.isOutofDistance, false)
})

test('奇才：陣亡角色仍不可選', () => {
    const { player, b } = makeState({ generalId: 'SHU007', generalName: '黃月英' })
    b.hp = 0
    player.playCardHandler(player.handCards[0])
    assert.equal(b.isOutofDistance, true)
})
