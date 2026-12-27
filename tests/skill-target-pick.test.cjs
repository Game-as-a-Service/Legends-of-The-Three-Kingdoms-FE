const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const killId = cardIdMatching((card) => card.name === '殺')

const seat = (id) => ({
    id, general: { name: id }, hp: 3, equipments: [], hand: { size: 1 }, delayScrolls: [], isOutofDistance: false, isDead: () => false,
    instance: { ...modal(), x: 0, y: 0 }, setPlayerSelected() {}, setOutOfDistance(value) { this.isOutofDistance = value },
})

function setup() {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    const player = makePlayer(game)
    game.me = player
    player.scene.tweens = { add() {}, killTweensOf() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.seats = game.seats = [seat('male'), seat('female')]
    player.handCards = [{ id: killId, name: cardData[killId].name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() {} }]
    player.hasHorseSkill = () => false
    player.confirmed = []
    player.beginPlayerPick({
        message: '結姻：請選擇一名已受傷的男性角色', candidates: [game.seats[0]],
        onConfirm: (target) => player.confirmed.push(target.id), onCancel() {},
    })
    return { game, player, male: game.seats[0], female: game.seats[1] }
}

test('幫技能選目標時點手牌：手牌不會被選起來，能選的目標也不變', () => {
    const { player, male, female } = setup()
    player.playCardHandler(player.handCards[0])
    assert.equal(player.selectedCard, null)
    assert.equal(male.isOutofDistance, false)
    assert.equal(female.isOutofDistance, true)
})

test('不符合條件的角色點了沒有作用，符合的才選得到', () => {
    const { player, male, female } = setup()
    female.isOutofDistance = false
    player.handlePlayerPickClick(female)
    assert.equal(player.playerPick.selected, null)
    player.handlePlayerPickClick(male)
    player.handleCheckClick()
    assert.deepEqual(player.confirmed, ['male'])
})
