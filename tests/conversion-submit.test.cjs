const {
    assert, test, makePlayer, makeGame, modal, deferred, flush, logs, cardData, cardIdMatching, blackKillId,
} = require('./helpers/harness.cjs')

const dodgeId = cardIdMatching((card) => card.name === '閃' && card.suit === 'diamond')

function setup(generalId, cardId) {
    const request = deferred()
    const sent = []
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    game.useSkillEffect = (...args) => {
        sent.push(args)
        return request.promise
    }
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.generalId = generalId
    player.scene.tweens = { add() {} }
    player.scene.playCardEffect = () => {}
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    player.handCards = [{
        id: cardId, name: cardData[cardId].name, played: false,
        instance: { ...modal(), x: 60, y: 515 },
        playCard() { this.played = true },
    }]
    const target = {
        id: 'target', hp: 4, hand: { size: 1 }, equipments: [], delayScrolls: [], general: { name: '黃蓋' },
        instance: { x: 100, y: 100 }, isDead: () => false, setPlayerSelected() {}, setOutOfDistance() {},
    }
    player.seats = game.seats = [target]
    player.selectedCard = player.handCards[0]
    game.selectTargetPlayers = [target]
    logs.length = 0
    return { player, request, sent }
}

const cases = [
    ['國色', () => { const s = setup('WU006', dodgeId); s.player.guoSeMode = true; return s }],
    ['龍膽', () => { const s = setup('SHU005', dodgeId); s.player.longDanMode = true; return s }],
    ['奇襲', () => { const s = setup('WU002', blackKillId); s.player.qiXiMode = true; return s }],
]
for (const [skill, make] of cases) {
    test(`${skill}：連按兩次「確定」只送出一次，也不會記錄成「沒有任何動作」`, async () => {
        const { player, request, sent } = make()
        player.handleCheckClick()
        player.handleCheckClick()
        assert.equal(sent.length, 1)
        assert.equal(sent[0][0], skill)
        assert.equal(logs.filter(([level]) => level === 'error').length, 0)
        request.resolve()
        await flush()
        assert.equal(player.conversionSubmitting, false)
    })
}
