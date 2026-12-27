const { assert, test, makePlayer, makeGame, modal, deferred, flush, cardData, cardIdMatching } = require('./helpers/harness.cjs')

for (const cardName of ['過河拆橋', '順手牽羊']) {
    test(`${cardName}：後端回應前連點兩下目標，只送出一次；回應後可以再出下一張`, async () => {
        const game = makeGame()
        game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
        const player = makePlayer(game)
        game.me = player
        player.scene.tweens = { add() {} }
        player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
        const target = {
            id: 'target', hp: 3, hand: { size: 2 }, equipments: [], delayScrolls: [], general: { name: '黃蓋' },
            instance: { x: 100, y: 100 }, isDead: () => false, setPlayerSelected() {}, setOutOfDistance() {},
        }
        player.seats = game.seats = [target]
        game.canSnatch = () => true
        const id = cardIdMatching((card) => card.name === cardName)
        const makeCard = () => ({ id, name: cardData[id].name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() { this.played = true }, updateLocation() {} })
        const sent = []
        const requests = [deferred(), deferred()]
        game.api = { playCard: (_gameId, params) => { sent.push(params); return requests[sent.length - 1].promise } }

        player.selectedCard = makeCard()
        game.handleClickPlayer(target)
        game.handleClickPlayer(target)
        assert.equal(sent.length, 1)

        requests[0].resolve()
        await flush()
        player.selectedCard = makeCard()
        game.handleClickPlayer(target)
        assert.equal(sent.length, 2)
        requests[1].resolve()
        await flush()
    })
}
