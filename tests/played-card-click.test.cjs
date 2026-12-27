const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const equipmentId = cardIdMatching((card) => card.name === '諸葛連弩')
const peachId = cardIdMatching((card) => card.name === '桃')

function setup(cardId) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    const player = makePlayer(game)
    game.me = player
    player.hp = 3
    player.scene.tweens = { add() {}, killTweensOf() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.seats = game.seats = []
    player.sent = []
    player.gamePlayCardHandler = (card) => player.sent.push(card.id)
    const card = {
        id: cardId, name: cardData[cardId].name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() { this.played = true },
    }
    player.handCards = [card]
    return { player, card }
}

test('連點兩下裝備牌：只送出一次', () => {
    const { player, card } = setup(equipmentId)
    player.playCardHandler(card)
    player.playCardHandler(card)
    assert.deepEqual(player.sent, [equipmentId])
})

test('出桃後，飛到中間的那張桃再點也不會被選起來', () => {
    const { player, card } = setup(peachId)
    player.playCardHandler(card)
    player.handleCheckClick()
    assert.deepEqual(player.sent, [peachId])
    player.playCardHandler(card)
    assert.equal(player.selectedCard, null)
    player.handleCheckClick()
    assert.deepEqual(player.sent, [peachId])
})
