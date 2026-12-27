const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const duelId = cardIdMatching((card) => card.name === '決鬥')
const invasionId = cardIdMatching((card) => card.name === '南蠻入侵')

// 動畫（500 毫秒）結束前的狀態：tween 先收著，由測試決定何時結束
function setup() {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    const player = makePlayer(game)
    game.me = player
    const tweens = []
    player.scene.tweens = { add: (config) => tweens.push(config), killTweensOf() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.seats = game.seats = []
    player.handCards = [duelId, invasionId].map((id) => ({
        id, name: cardData[id].name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() { this.played = true },
    }))
    return { game, player, finishTweens: () => tweens.splice(0).forEach((tween) => tween.onComplete?.()) }
}

test('取消選牌後馬上改選另一張：動畫結束後選取還在，按確定會送出', () => {
    const { player, finishTweens } = setup()
    const sent = []
    player.gamePlayCardHandler = (card) => sent.push(card.id)
    const [duel, invasion] = player.handCards
    player.playCardHandler(duel)
    player.playCardHandler(duel)
    player.playCardHandler(invasion)
    finishTweens()
    assert.equal(player.selectedCard, invasion)
    player.handleCheckClick()
    assert.deepEqual(sent, [invasionId])
})

test('按「取消」後馬上選另一張：動畫結束後選取還在', () => {
    const { player, finishTweens } = setup()
    const [duel, invasion] = player.handCards
    player.playCardHandler(duel)
    player.handleCancelClick()
    assert.equal(player.selectedCard, null)
    player.playCardHandler(invasion)
    finishTweens()
    assert.equal(player.selectedCard, invasion)
})
