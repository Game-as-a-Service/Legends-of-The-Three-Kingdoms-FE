const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const peachId = cardIdMatching((card) => card.name === '桃')

function setup(round = {}) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false, ...round }
    const player = makePlayer(game)
    game.me = player
    player.hp = 3
    player.scene.tweens = { add() {}, killTweensOf() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.seats = game.seats = []
    player.sent = []
    player.gamePlayCardHandler = (card) => player.sent.push(card.id)
    player.handCards = [{
        id: peachId, name: cardData[peachId].name, played: false, instance: { ...modal(), x: 0, y: 515, setDepth() {} },
        updateLocation() {}, playCard() { this.played = true },
    }]
    return { game, player, card: player.handCards[0] }
}
const wait = { event: 'WaitForWardEvent' }
const skip = { event: 'SkipWardEvent' }

test('等別人決定無懈可擊時不能選牌，有人放棄但還有人沒回應時也不行，結算後才可以', () => {
    const { game, player, card } = setup()
    game.trackWardWaiting([{ event: 'PlayCardEvent' }, wait])
    player.playCardHandler(card)
    assert.equal(player.selectedCard, null)
    game.trackWardWaiting([skip])
    player.playCardHandler(card)
    assert.equal(player.selectedCard, null)
    game.trackWardWaiting([{ event: 'DrawCardEvent' }])
    player.playCardHandler(card)
    assert.equal(player.selectedCard, card)
})

test('自己的判定階段不能選牌', () => {
    const { player, card } = setup({ roundPhase: 'Judgement' })
    player.playCardHandler(card)
    assert.equal(player.selectedCard, null)
})

test('選好牌之後輪到別人回應：按確定不送出，牌留在手上', () => {
    const { game, player, card } = setup()
    player.playCardHandler(card)
    game.gameData.round.activePlayer = 'other'
    player.handleCheckClick()
    assert.deepEqual(player.sent, [])
    assert.equal(card.played, false)
    assert.equal(player.selectedCard, null)
})
