const { assert, test, makeGame, makePlayer, flush, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const killIds = Object.keys(cardData).filter((id) => cardData[id].name === '殺').slice(0, 3)
const crossbowId = cardIdMatching((card) => card.name === '諸葛連弩')

function setup(generalName, { fail = false, round = {} } = {}) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false, ...round }
    game.api = {
        useSkillEffect: async () => {
            if (fail) throw Object.assign(new Error('拒絕'), { response: { status: 400, data: { message: '拒絕' } } })
        },
    }
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.general = { name: generalName, camp: '蜀' }
    player.roleId = 'Monarch'
    player.hand = { size: killIds.length, cardIds: [...killIds] }
    player.seats = game.seats = [{
        id: 'b', hp: 2, general: { name: '關羽', hp: 4, gender: 'male', camp: '蜀' }, hand: { size: 1 },
        equipments: [], isDead: () => false, hasHorseSkill: () => false,
    }]
    game.canAttack = () => true
    player.hasOpenModal = () => false
    player.blocked = []
    player.showKillBlockedReason = (message) => player.blocked.push(message)
    player.confirms = []
    player.useConfirmModal = (options) => player.confirms.push(options)
    return { game, player }
}

const buttons = { 制衡: ['孫權', 'handleZhiHengButtonClick'], 反間: ['周瑜', 'handleFanJianButtonClick'], 結姻: ['孫尚香', 'handleJieYinButtonClick'] }
for (const [skill, [general, handler]] of Object.entries(buttons)) {
    test(`${skill}：這回合用過之後再按，直接說明不能用，不讓玩家重新選牌`, async () => {
        const { game, player } = setup(general)
        player[handler]()
        assert.equal(player.confirms.length, 1, '第一次可以發動')
        await game.useSkillEffect(skill, 'ACCEPT', [killIds[0]], 'b')
        await flush()
        player[handler]()
        assert.equal(player.confirms.length, 1)
        assert.match(player.blocked.at(-1), new RegExp(`${skill}每回合限發動一次`))
        // 換到別人的回合，再輪到自己
        game.seats = []
        game.updateGameData({ round: { currentRoundPlayer: 'b' } })
        game.updateGameData({ round: { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me' } })
        player[handler]()
        assert.equal(player.confirms.length, 2, '下一回合可以再發動')
    })
}

test('後端沒有接受的技能不算用過', async () => {
    const { game, player } = setup('孫權', { fail: true })
    await assert.rejects(game.useSkillEffect('制衡', 'ACCEPT', [killIds[0]]))
    await flush()
    player.handleZhiHengButtonClick()
    assert.equal(player.confirms.length, 1)
})

test('激將：這回合已經出過殺，直接說明不能用；有諸葛連弩時可以', () => {
    const { player } = setup('劉備', { round: { showKill: true } })
    player.handleJiJiangButtonClick()
    assert.equal(player.confirms.length, 0)
    assert.match(player.blocked.at(-1), /已經出過殺/)
    player.equipments = [crossbowId]
    player.handleJiJiangButtonClick()
    assert.equal(player.confirms.length, 1)
})
