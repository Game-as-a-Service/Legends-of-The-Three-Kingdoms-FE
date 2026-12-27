const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

function setup(showKill) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill }
    const player = makePlayer(game)
    game.me = player
    player.hp = 3
    player.generalId = 'SHU005'
    player.hasHorseSkill = () => false
    player.scene.tweens = { add() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    const seat = (id) => ({
        id, hp: 3, hand: { size: 2 }, equipments: [], delayScrolls: [], general: { name: '馬超' }, isOutofDistance: false,
        isDead: () => false, setPlayerSelected() {}, setOutOfDistance(value) { this.isOutofDistance = value },
    })
    player.seats = game.seats = [seat('b'), seat('c'), seat('d')]
    const id = cardIdMatching((card) => card.name === '閃')
    const card = { id, name: cardData[id].name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() {}, updateLocation() {} }
    player.handCards = [card]
    return { game, player, card }
}

test('這回合出過殺：按龍膽直接說明不能再出殺，不會選完目標才被拒絕', () => {
    const { game, player, card } = setup(true)
    player.playCardHandler(card)
    player.handleLongDanButtonClick()
    assert.equal(player.longDanMode, false)
    assert.match(player.confirm.message, /已經出過殺/)
    void game
})

test('先選了閃再按龍膽：要重新選牌，攻擊距離外的人不能選', () => {
    const { game, player, card } = setup(false)
    player.playCardHandler(card)
    player.handleLongDanButtonClick()
    assert.equal(player.longDanMode, true)
    assert.equal(player.selectedCard, null)
    player.playCardHandler(card)
    assert.equal(player.selectedCard, card)
    const [b, c] = game.seats
    assert.equal(b.isOutofDistance, false)
    assert.equal(c.isOutofDistance, true)
})

test('被問殺時，就算自己的回合出過殺，龍膽仍可以用', () => {
    const { player } = setup(true)
    player.event = 'AskKillEvent'
    player.handleLongDanButtonClick()
    assert.equal(player.longDanMode, true)
})
