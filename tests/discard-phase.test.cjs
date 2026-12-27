const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const killId = cardIdMatching((card) => card.name === '殺')
const dodgeId = cardIdMatching((card) => card.name === '閃')
const spearId = cardIdMatching((card) => card.name === '丈八蛇矛')

function setup(cardIds) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    game.api = { finishAction() {} }
    const player = makePlayer(game)
    game.me = player
    player.scene.tweens = { add() {}, killTweensOf() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.checkBtnInstance = modal()
    player.seats = game.seats = [{ id: 'target', general: { name: '張飛' }, isDead: () => false, setPlayerSelected() {}, setOutOfDistance() {} }]
    player.handCards = cardIds.map((id) => ({
        id, name: cardData[id].name, played: false, selected: false, instance: { ...modal(), x: 1000, y: 515, setDepth() {} },
        updateLocation(position) { this.position = position },
    }))
    return { game, player }
}

const positions = (player) => player.handCards.map((card) => ({ ...card.position }))

const notifyDiscard = (discardCount) => ({ event: 'NotifyDiscardEvent', data: { discardPlayerId: 'me', discardCount } })

test('棄牌階段開始時還選著一張牌：所有手牌都排進畫面，可以選來棄', async () => {
    const { game, player } = setup([killId, dodgeId, spearId])
    player.selectedCard = player.handCards[0]
    player.arrangeCards()
    assert.deepEqual(positions(player), [{ x: 60, y: 495 }, { x: 161, y: 515 }, { x: 262, y: 515 }])
    await game.eventHandler(notifyDiscard(2))
    assert.equal(player.selectedCard, null)
    assert.deepEqual(positions(player), [{ x: 60, y: 515 }, { x: 161, y: 515 }, { x: 262, y: 515 }])
    player.playCardHandler(player.handCards[1])
    player.playCardHandler(player.handCards[2])
    assert.equal(player.discardCards.length, 2)
})

test('棄牌途中重新排列：已選要棄的牌維持抬高', () => {
    const { player } = setup([killId, dodgeId])
    player.askDiscardCards(1)
    player.playCardHandler(player.handCards[1])
    player.arrangeCards()
    assert.deepEqual(player.handCards.map((card) => card.position.y), [515, 495])
})

test('丈八蛇矛選到一半就結束回合：收掉武器模式，棄牌不會變成出殺', async () => {
    const { game, player } = setup([killId, dodgeId])
    player.equipments = [spearId]
    player.handleWeaponClick()
    assert.equal(player.viperSpearMode, true)
    game.finishAction()
    assert.equal(player.viperSpearMode, false)
    await game.eventHandler(notifyDiscard(1))
    assert.equal(player.discardMode, true)
    assert.equal(player.viperSpearMode, false)
})

test('丈八蛇矛選好目標後棄兩張牌：仍是用丈八蛇矛出殺', () => {
    const { game, player } = setup([killId, dodgeId])
    const sent = []
    game.useViperSpearKill = (targetPlayerId, cardIds) => sent.push([targetPlayerId, ...cardIds])
    player.equipments = [spearId]
    player.handCards.forEach((card) => { card.discardCard = () => {} })
    player.handleWeaponClick()
    player.viperSpearTarget = { ...player.seats[0], instance: { x: 0, y: 0 } }
    player.startViperSpearDiscard()
    player.handCards.forEach((card) => player.playCardHandler(card))
    player.submitViperSpearKill()
    assert.deepEqual(sent, [['target', killId, dodgeId]])
})
