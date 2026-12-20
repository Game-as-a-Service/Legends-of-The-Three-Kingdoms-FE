const {
    assert, test, loadModule, makePlayer, makeGame, modal, cardData, cardIdMatching, flush,
} = require('./helpers/harness.cjs')

const { isSnatchOrContentmentImmune } = loadModule('src/utils/qianXun.ts')
const SNATCH = cardIdMatching((card) => card.name === '順手牽羊')
const CONTENTMENT = cardIdMatching((card) => card.name === '樂不思蜀')
const DISMANTLE = cardIdMatching((card) => card.name === '過河拆橋')
const DUEL = cardIdMatching((card) => card.name === '決鬥')
const DIAMOND_HAND = cardIdMatching((card) => card.suit === 'diamond')
const DIAMOND_EQUIPMENT = cardIdMatching((card) =>
    card.type === 'equipment' && card.suit === 'diamond',
)
const HINT = /陸遜 謙遜：不能成為順手牽羊或樂不思蜀的目標/

function makeSeat(id, generalId, name) {
    return {
        id, generalId, general: { name }, hp: 3, hand: { size: 2 },
        equipments: ['', '', '', ''], delayScrolls: [],
        instance: { x: 100, y: 100 },
        selected: false, isOutofDistance: false,
        isDead() { return false },
        setPlayerSelected(value) { this.selected = value },
        setOutOfDistance(value) { this.isOutofDistance = value },
        updatePlayerData(data) { Object.assign(this, data) },
    }
}

function makeState(cardId) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me' }
    const calls = []
    game.api = { playCard: async (_id, params) => calls.push(params) }
    game.useSkillEffect = async (...args) => calls.push(args)
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.generalId = 'WU006'
    player.equipments = ['', '', '', '']
    player.hasHorseSkill = () => false
    player.gamePlayCardHandler = game.gamePlayCardHandler
    player.scene.tweens = { add: (tween) => tween.onComplete?.() }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    const card = {
        id: cardId, name: cardData[cardId].name, played: false,
        instance: { ...modal(), x: 1000, y: 515 },
        playCard() { this.played = true },
    }
    player.handCards = [card]
    player.hand = { size: 1, cardIds: [cardId] }
    const luXun = makeSeat('luXun', 'WU007', '陸遜')
    const farTarget = makeSeat('farTarget', 'WU001', '孫權')
    const target = makeSeat('target', 'WU004', '黃蓋')
    player.seats = game.seats = [luXun, farTarget, target]
    return { game, player, card, calls, luXun, target, farTarget }
}

test('謙遜 identifies Lu Xun by general ID or name, without requiring hand data', () => {
    assert.equal(isSnatchOrContentmentImmune({ generalId: 'WU007' }), true)
    assert.equal(isSnatchOrContentmentImmune({ general: { name: '陸遜' } }), true)
    assert.equal(isSnatchOrContentmentImmune({ generalId: 'WU001' }), false)
    assert.equal(isSnatchOrContentmentImmune(undefined), false)
})

for (const cardId of [SNATCH, CONTENTMENT]) {
    test(`謙遜: ${cardData[cardId].name} dims Lu Xun and rejects clicks without sending a request`, async () => {
        const { game, player, card, calls, luXun, target, farTarget } = makeState(cardId)
        player.playCardHandler(card)
        assert.equal(luXun.isOutofDistance, true)
        assert.equal(target.isOutofDistance, false)
        assert.equal(farTarget.isOutofDistance, cardId === SNATCH, 'preserve Snatch distance limit')
        assert.equal(game.canSnatch(player, luXun), false)

        luXun.isOutofDistance = false
        game.handleClickPlayer(luXun)
        assert.equal(luXun.isOutofDistance, true, 'click must refresh stale eligibility')
        assert.equal(luXun.selected, false)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.equal(player.selectedCard, card)
        assert.match(player.confirm.message, HINT)
        assert.deepEqual(calls, [])
        player.confirm.handleConfirm()

        game.handleClickPlayer(target)
        if (cardId === CONTENTMENT) player.handleCheckClick()
        await flush()
        assert.equal(calls.length, 1)
        assert.equal(calls[0].targetPlayerId, target.id)
        assert.equal(calls[0].cardId, cardId)
    })

    test(`謙遜: cancelling ${cardData[cardId].name} restores the seat appearance`, () => {
        const { player, card, luXun } = makeState(cardId)
        player.playCardHandler(card)
        player.playCardHandler(card)
        assert.equal(player.selectedCard, null)
        assert.equal(luXun.isOutofDistance, false)
    })
}

test('謙遜: Contentment rechecks the target before consuming the card or submitting', () => {
    const { game, player, card, calls, luXun } = makeState(CONTENTMENT)
    player.playCardHandler(card)
    game.selectTargetPlayers = [luXun]
    player.handleCheckClick()
    assert.match(player.confirm.message, HINT)
    assert.equal(player.selectedCard, card)
    assert.equal(card.played, false)
    assert.deepEqual(calls, [])
    game.gamePlayCardHandler(card)
    assert.deepEqual(calls, [])
})

test('謙遜: direct Snatch submission is also blocked', async () => {
    const { game, player, card, calls, luXun } = makeState(SNATCH)
    player.selectedCard = card
    await game.playTargetAreaScroll(luXun.id)
    assert.match(player.confirm.message, HINT)
    assert.equal(card.played, false)
    assert.deepEqual(calls, [])
})

for (const equipment of [false, true]) {
    test(`謙遜: Guo Se from ${equipment ? 'equipment' : 'hand'} dims and blocks Lu Xun`, async () => {
        const { game, player, card, calls, luXun, target } = makeState(DIAMOND_HAND)
        player.guoSeMode = true
        if (equipment) {
            player.equipments[0] = DIAMOND_EQUIPMENT
            player.handleGuoSeEquipmentClick(DIAMOND_EQUIPMENT)
        } else {
            player.handleGuoSeCardClick(card)
        }
        assert.equal(luXun.isOutofDistance, true)
        assert.equal(target.isOutofDistance, false)
        game.handleClickPlayer(luXun)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.match(player.confirm.message, HINT)
        player.confirm.handleConfirm()
        game.selectTargetPlayers = [luXun]
        await player.submitGuoSe()
        assert.deepEqual(calls, [])
        assert.equal(card.played, false)
        game.selectTargetPlayers = []
        game.handleClickPlayer(target)
        await player.submitGuoSe()
        assert.equal(calls.length, 1)
        assert.equal(calls[0][0], '國色')
        assert.equal(calls[0][1], 'CONTENTMENT')
        assert.equal(calls[0][2][0], equipment ? DIAMOND_EQUIPMENT : DIAMOND_HAND)
        assert.equal(calls[0][3], target.id)
    })

    test(`謙遜: deselecting Guo Se ${equipment ? 'equipment' : 'hand'} clears dimming`, () => {
        const { player, card, luXun } = makeState(DIAMOND_HAND)
        player.guoSeMode = true
        const select = () => equipment
            ? player.handleGuoSeEquipmentClick(DIAMOND_EQUIPMENT)
            : player.handleGuoSeCardClick(card)
        select()
        assert.equal(luXun.isOutofDistance, true)
        select()
        assert.equal(luXun.isOutofDistance, false)
    })
}

test('謙遜: player updates refresh eligibility without reselecting the card', () => {
    const { game, player, card, luXun } = makeState(CONTENTMENT)
    player.playCardHandler(card)
    game.updatePlayerData([{ id: luXun.id, generalId: 'WU001', general: { name: '孫權' } }])
    assert.equal(luXun.isOutofDistance, false)
    game.updatePlayerData([{ id: luXun.id, generalId: 'WU007', general: { name: '陸遜' } }])
    assert.equal(luXun.isOutofDistance, true)
    assert.equal(player.selectedCard, card)
})

for (const cardId of [DISMANTLE, DUEL]) {
    test(`謙遜: ${cardData[cardId].name} can still target Lu Xun after switching cards`, async () => {
        const { game, player, card, calls, luXun } = makeState(CONTENTMENT)
        player.playCardHandler(card)
        const otherCard = { ...card, id: cardId, name: cardData[cardId].name }
        player.playCardHandler(otherCard)
        assert.equal(luXun.isOutofDistance, false)
        game.handleClickPlayer(luXun)
        if (cardId === DUEL) player.handleCheckClick()
        await flush()
        assert.equal(calls.length, 1)
        assert.equal(calls[0].targetPlayerId, luXun.id)
    })
}
