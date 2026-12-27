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

test('選好殺和目標後改點裝備：裝備打出，殺的目標和「確定」一起收掉', () => {
    const { game, player } = setup()
    const sent = []
    player.gamePlayCardHandler = (card) => sent.push(card.id)
    player.hasHorseSkill = () => false
    const seat = { id: 'b', hp: 4, general: { name: '甘寧' }, hand: { size: 1 }, equipments: [], delayScrolls: [], isDead: () => false, setPlayerSelected(value) { this.selected = value }, setOutOfDistance() {} }
    player.seats = game.seats = [seat]
    const [kill, armor] = ['殺', '八卦陣'].map((name) => {
        const id = cardIdMatching((card) => card.name === name)
        return { id, name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() { this.played = true } }
    })
    player.handCards = [kill, armor]
    player.playCardHandler(kill)
    game.handleClickPlayer(seat)
    assert.equal(game.selectTargetPlayers.length, 1)

    player.playCardHandler(armor)

    assert.deepEqual(sent, [armor.id])
    assert.equal(player.selectedCard, null)
    assert.equal(game.selectTargetPlayers.length, 0)
    assert.equal(seat.selected, false)
    assert.equal(player.mainInstanceMap.checkModal.alpha, 0)
    assert.equal(kill.played, false)
})

test('自己回合出過殺，之後被問閃：點到殺沒有作用，不會跳出「已經出過一張殺」', () => {
    const { game, player } = setup()
    game.gameData.round.showKill = true
    player.event = 'AskDodgeEvent'
    player.blocked = []
    player.showKillBlockedReason = (message) => player.blocked.push(message)
    const id = cardIdMatching((card) => card.name === '殺')
    const kill = { id, name: '殺', played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() {} }
    player.handCards = [kill]
    player.playCardHandler(kill)
    assert.equal(player.blocked.length, 0)
    assert.equal(player.selectedCard, null)

    player.event = ''
    player.playCardHandler(kill)
    assert.match(player.blocked[0], /已經出過一張殺/)
})

for (const hasWeapon of [true, false]) {
    test(`選好殺和目標後改點借刀殺人（場上${hasWeapon ? '有' : '沒有'}武器）：殺的目標和提示一起收掉`, () => {
        const { game, player } = setup()
        player.hasHorseSkill = () => false
        const weaponId = cardIdMatching((card) => card.name === '青龍偃月刀')
        const seat = {
            id: 'b', hp: 4, general: { name: '甘寧' }, hand: { size: 1 }, equipments: [hasWeapon ? weaponId : '', '', '', ''], delayScrolls: [],
            isDead: () => false, setPlayerSelected(value) { this.selected = value }, setOutOfDistance() {},
        }
        player.seats = game.seats = [seat]
        const [kill, borrowed] = ['殺', '借刀殺人'].map((name) => {
            const id = cardIdMatching((card) => card.name === name)
            return { id, name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() {}, updateLocation() {} }
        })
        player.handCards = [kill, borrowed]
        player.playCardHandler(kill)
        game.handleClickPlayer(seat)
        assert.equal(player.hintInstance.alpha, 1)

        player.playCardHandler(borrowed)

        assert.equal(player.hintInstance.alpha, 0)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.equal(seat.selected, false)
        assert.equal(player.selectedCard, hasWeapon ? borrowed : null)
        assert.equal(player.mainInstanceMap.checkModal.alpha, hasWeapon ? 1 : 0)
    })
}
