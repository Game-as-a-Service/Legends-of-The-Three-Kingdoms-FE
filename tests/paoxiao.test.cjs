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

// 咆哮（張飛）：鎖定技，出牌階段使用殺無次數限制。
// 後端以 round.showKill 記錄本回合是否已出過殺；張飛即使 showKill=true 也能再出殺。

const KILL_IDS = Object.keys(cardData).filter((id) => cardData[id].name === '殺')
const PEACH_ID = cardIdMatching((card) => card.name === '桃')
const VIPER_SPEAR_ID = cardIdMatching((card) => card.name === '丈八蛇矛')
const KILL_BLOCKED = /本回合已經出過一張殺/

function makeHandCard(id) {
    return {
        id,
        name: cardData[id].name,
        played: false,
        selected: false,
        instance: { ...modal(), alpha: 1, x: 1000, y: 515, setDepth() {}, destroy() {} },
        updateLocation() {},
        playCard() {
            this.played = true
        },
        discardCard() {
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

function makeState({ generalId, generalName, equipments = ['', '', '', ''], showKill = true }) {
    const game = makeGame()
    game.gameData.round = {
        roundPhase: 'Action',
        currentRoundPlayer: 'me',
        activePlayer: 'me',
        showKill,
    }
    const calls = []
    game.api = {
        playCard: async (gameId, params) => calls.push(['playCard', params]),
        useEquipmentEffect: async (gameId, params) => calls.push(['useEquipmentEffect', params]),
    }
    game.assertCanAct = () => {}
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.generalId = generalId
    player.general = { name: generalName }
    player.hasHorseSkill = () => false
    player.equipments = equipments
    player.delayScrolls = []
    player.gamePlayCardHandler = game.gamePlayCardHandler
    player.scene.tweens = { add: (tween) => tween.onComplete?.() }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.weaponActionBorder = modal()
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    player.bindWeaponInteraction = () => {}
    player.arrangeCards = () => {}
    player.askDiscardCards = (count) => {
        player.discardMode = true
        player.discardCount = count
    }
    const cardIds = [KILL_IDS[0], KILL_IDS[1], PEACH_ID]
    player.hand = { size: cardIds.length, cardIds: [...cardIds] }
    player.handCards = cardIds.map(makeHandCard)
    const a = makeSeat('A')
    const b = makeSeat('B')
    player.seats = game.seats = [a, b]
    return { game, player, calls, a, b }
}

const isBlocked = (player) =>
    player.mainInstanceMap.confirmModal.alpha === 1 && KILL_BLOCKED.test(player.confirm?.message)

test('咆哮：張飛本回合已出過殺，仍可選取並打出第二張殺', async () => {
    const { game, player, calls, a } = makeState({ generalId: 'SHU003', generalName: '張飛' })
    assert.equal(player.canUseAnotherActiveKill(), true)
    const kill = player.handCards[0]
    player.playCardHandler(kill)
    assert.equal(isBlocked(player), false, '張飛不應被出殺次數限制擋下')
    assert.equal(player.selectedCard, kill)

    game.handleClickPlayer(a)
    player.handleCheckClick()
    await flush()
    assert.equal(isBlocked(player), false)
    assert.equal(calls.length, 1)
    assert.equal(calls[0][0], 'playCard')
    assert.equal(calls[0][1].cardId, kill.id)
    assert.equal(calls[0][1].targetPlayerId, 'A')
})

test('咆哮：僅以武將名稱或 generalId 判定張飛都成立', () => {
    const byId = makeState({ generalId: 'SHU003', generalName: '' }).player
    const byName = makeState({ generalId: '', generalName: '張飛' }).player
    assert.equal(byId.canUseAnotherActiveKill(), true)
    assert.equal(byName.canUseAnotherActiveKill(), true)
})

test('咆哮：沒有咆哮也沒有諸葛連弩的甘寧，第二張殺仍被擋', async () => {
    const { game, player, calls, a } = makeState({ generalId: 'WU002', generalName: '甘寧' })
    assert.equal(player.canUseAnotherActiveKill(), false)
    player.playCardHandler(player.handCards[0])
    assert.equal(isBlocked(player), true)
    assert.equal(player.selectedCard, null)
    game.handleClickPlayer(a)
    player.handleCheckClick()
    await flush()
    assert.deepEqual(calls, [])
})

test('咆哮：張飛裝備丈八蛇矛，本回合已出過殺仍可發動丈八蛇矛出殺', () => {
    const { game, player, calls, a } = makeState({
        generalId: 'SHU003',
        generalName: '張飛',
        equipments: [VIPER_SPEAR_ID, '', '', ''],
    })
    let viperCall = null
    game.useViperSpearKill = (targetPlayerId, cardIds) => {
        viperCall = { targetPlayerId, cardIds }
    }
    assert.equal(player.canTriggerViperSpear(), true)
    player.handleWeaponClick()
    assert.equal(player.viperSpearMode, true)
    game.handleClickPlayer(a)
    assert.equal(player.viperSpearTarget, a)
    player.handleCheckClick()
    assert.equal(player.discardMode, true)
    assert.equal(isBlocked(player), false)
    player.discardCards = [player.handCards[1], player.handCards[2]]
    player.submitViperSpearKill()
    assert.deepEqual(viperCall, {
        targetPlayerId: 'A',
        cardIds: [player.handCards[1].id, player.handCards[2].id],
    })
    assert.deepEqual(calls, [])
})
