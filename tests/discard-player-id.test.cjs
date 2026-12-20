const { assert, test, makeGame } = require('./helpers/harness.cjs')

// 棄牌：要送 { playerId, cardIds }，後端才能檢查呼叫者是不是目前回合的玩家
test('棄牌送出 playerId 與 cardIds', () => {
    const game = makeGame()
    const calls = []
    game.api = { discardCards: (gameId, params) => calls.push([gameId, params]) }
    game.assertCanAct = () => {}
    game.gameId = 'g1'
    game.me.id = 'me'
    game.discardCards(['SA1', 'SB2'])
    assert.equal(calls.length, 1)
    assert.equal(calls[0][0], 'g1')
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1])), {
        playerId: 'me',
        cardIds: ['SA1', 'SB2'],
    })
})
