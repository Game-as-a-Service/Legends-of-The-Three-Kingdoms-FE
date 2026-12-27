const { assert, test, Game, makePlayer, modal, cardData, cardIdMatching, flush } = require('./helpers/harness.cjs')

const killId = cardIdMatching((card) => card.name === '殺')
const dodgeId = cardIdMatching((card) => card.name === '閃')
const reject = (message) => () => Promise.reject({ response: { data: { message } } })

// 用真正的 Game 建構子，請求才會經過攔截
function setup(api) {
    const text = { setOrigin() {} }
    const container = { setPosition() {}, setAlpha() {} }
    const game = new Game(
        { seats: [], me: { id: 'me', hp: 4, hand: { cardIds: [] } } },
        { add: { text: () => text, container: () => container } },
        api,
    )
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    const player = makePlayer(game)
    game.me = player
    player.seats = game.seats = []
    player.hand = { size: 2, cardIds: [killId, dodgeId] }
    const makeCard = (id) => ({ id, name: cardData[id].name, played: false, instance: { ...modal(), destroy() {}, setDepth() {} }, updateLocation() {} })
    player.addHandCard = (id) => player.handCards.push(makeCard(id))
    player.handCards = [killId, dodgeId].map(makeCard)
    return { game, player }
}

test('出牌被後端拒絕：牌回到手上，並說明原因', async () => {
    const { game, player } = setup({ playCard: reject('對象沒手牌或者裝備牌') })
    player.handCards[0].played = true
    game.playActiveKill(killId, 'target').catch(() => {})
    await flush()
    assert.deepEqual([...player.handCards.map((card) => card.id)], [killId, dodgeId])
    assert.equal(player.notices[0].message, '這個操作沒有成功：對象沒手牌或者裝備牌')
})

test('回應詢問被後端拒絕：重新開啟同一個詢問', async () => {
    const { game, player } = setup({ playCard: reject('請再試一次') })
    const ask = { event: 'AskDodgeEvent', data: { playerId: 'me' } }
    game.latestEventBatch = [ask]
    const reopened = []
    player.processEvent = (event) => reopened.push(event)
    game.gamePlayCardHandler({}, 'AskDodgeEvent')
    await flush()
    assert.deepEqual(reopened, [ask])
})

test('棄牌被後端拒絕：重新要求棄牌', async () => {
    const { game, player } = setup({ discardCards: reject('請再試一次') })
    game.latestEventBatch = [{ event: 'NotifyDiscardEvent', data: { discardPlayerId: 'me', discardCount: 1 } }]
    const asked = []
    player.askDiscardCards = (count) => asked.push(count)
    game.discardCards([killId])
    await flush()
    assert.deepEqual(asked, [1])
})
