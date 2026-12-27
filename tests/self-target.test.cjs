const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

function setup(cardName) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    const sent = []
    game.api = { playCard: async (_id, params) => sent.push(params) }
    const player = makePlayer(game)
    game.me = player
    player.isOutofDistance = false
    player.hp = 4
    player.hand = { size: 3 }
    player.general = { name: '甘寧' }
    player.hasHorseSkill = () => false
    player.setPlayerSelected = () => {}
    player.scene.tweens = { add: (tween) => tween.onComplete?.() }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.seats = game.seats = []
    if (cardName) {
        const id = cardIdMatching((card) => card.name === cardName)
        player.handCards = [{ id, name: cardData[id].name, played: false, instance: { ...modal(), x: 60, y: 515 }, playCard() {} }]
        player.playCardHandler(player.handCards[0])
        assert.equal(player.selectedCard, player.handCards[0])
    }
    return { game, player, sent }
}

for (const cardName of ['殺', '決鬥', '樂不思蜀', '過河拆橋', '順手牽羊']) {
    test(`${cardName}：點自己的武將沒有作用，不會把自己當目標`, async () => {
        const { game, player, sent } = setup(cardName)
        await game.handleClickPlayer(player)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.equal(sent.length, 0)
    })
}

test('丈八蛇矛：點自己的武將沒有作用', () => {
    const { game, player } = setup()
    player.viperSpearMode = true
    player.viperSpearTarget = null
    game.handleClickPlayer(player)
    assert.equal(player.viperSpearTarget, null)
})

test('青囊等可以選自己的技能，照樣選得到自己', () => {
    const { game, player } = setup()
    player.beginPlayerPick({ message: '青囊', candidates: [player], onConfirm() {}, onCancel() {} })
    game.handleClickPlayer(player)
    assert.equal(player.playerPick.selected, player)
})
