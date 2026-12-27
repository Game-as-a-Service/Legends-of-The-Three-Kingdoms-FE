const { assert, test, makePlayer, makeGame, modal, deferred, flush, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const equipmentId = cardIdMatching((card) => card.name === '諸葛連弩')
const drawId = cardIdMatching((card) => card.name === '無中生有')
const myTurn = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }

function setup() {
    const sent = []
    const requests = []
    const send = (name) => (_gameId, params) => {
        sent.push([name, params.cardId].filter(Boolean).join(' '))
        requests.push(deferred())
        return requests.at(-1).promise
    }
    const game = makeGame()
    // makeGame 不經過建構子，這裡照建構子的做法接上 api
    game.api = game.watchRejectedRequests({ playCard: send('playCard'), finishAction: send('finishAction') })
    game.gameData.round = { ...myTurn }
    const player = makePlayer(game)
    game.me = player
    player.hp = 3
    player.hand = { size: 2, cardIds: [equipmentId, drawId] }
    player.scene.tweens = { add() {}, killTweensOf() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.seats = game.seats = []
    player.gamePlayCardHandler = (card) => game.gamePlayCardHandler(card, '')
    player.restoreHandCards = () => {}
    player.handCards = [equipmentId, drawId].map((id) => ({
        id, name: cardData[id].name, played: false, instance: { ...modal(), x: 0, y: 515, setDepth() {} },
        updateLocation() {}, playCard() { this.played = true },
    }))
    return { game, player, sent, requests }
}

test('結束回合連按兩下：只送出一次', () => {
    const { game, sent } = setup()
    game.finishAction()
    game.finishAction()
    assert.deepEqual(sent, ['finishAction'])
})

test('出牌後牌局還沒更新：不能再出下一張或結束回合，更新後就可以', () => {
    const { game, player, sent, requests } = setup()
    const [equipment, draw] = player.handCards
    player.playCardHandler(equipment)
    player.playCardHandler(draw)
    game.finishAction()
    assert.deepEqual(sent, [`playCard ${equipmentId}`])
    assert.equal(draw.played, false)

    game.updateGameData({ round: { ...myTurn } })
    requests[0].resolve()
    player.playCardHandler(draw)
    assert.deepEqual(sent, [`playCard ${equipmentId}`, `playCard ${drawId}`])
})

test('操作被拒絕：馬上可以再操作', async () => {
    const { game, sent, requests } = setup()
    game.finishAction()
    requests[0].reject(new Error('拒絕'))
    await flush()
    game.finishAction()
    assert.deepEqual(sent, ['finishAction', 'finishAction'])
})

test('更新比回應晚兩秒才到：這段時間仍不能再操作', async () => {
    const { game, sent, requests } = setup()
    game.finishAction()
    requests[0].resolve()
    await new Promise((resolve) => setTimeout(resolve, 2000))
    game.finishAction()
    assert.deepEqual(sent, ['finishAction'])
})

test('後端接受了但一直沒收到牌局更新：過一會兒仍可以再操作', async () => {
    const { game, sent, requests } = setup()
    game.pendingRequestTimeoutMs = 20
    game.finishAction()
    requests[0].resolve()
    await new Promise((resolve) => setTimeout(resolve, 60))
    game.finishAction()
    assert.deepEqual(sent, ['finishAction', 'finishAction'])
})
