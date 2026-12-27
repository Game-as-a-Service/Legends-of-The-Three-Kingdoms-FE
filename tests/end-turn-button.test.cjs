const { assert, fs, path, test, vm, root, makeGame } = require('./helpers/harness.cjs')
const { parse } = require('@vue/compiler-sfc')

const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')

// 取出「結束回合」按鈕真正的 v-if
function endTurnCondition() {
    const find = (node) => {
        if (node.tag === 'button' && node.loc.source.includes('結束回合')) return node
        for (const child of node.children || []) {
            const found = find(child)
            if (found) return found
        }
    }
    const button = find(parse(source).descriptor.template.ast)
    assert.ok(button, 'Missing 結束回合 button')
    return button.props.find((prop) => prop.name === 'if').exp.loc.source
}

// 用元件真正的 hasPendingAsk 計算式與真正的 Game.isEventAskingMe 判斷按鈕是否顯示
function isShown(events, { activePlayer = 'me', currentRoundPlayer = 'me', roundPhase = 'Action' } = {}) {
    const assignment = source.match(/hasPendingAsk\.value = (res\.events\.some\([\s\S]+?\n {28}\))/)
    assert.ok(assignment, 'Missing hasPendingAsk assignment')
    const hasPendingAsk = vm.runInNewContext(assignment[1], {
        res: { events },
        myGame: { value: makeGame() },
    })
    return vm.runInNewContext(endTurnCondition(), {
        isConnected: true,
        startGameFlag: true,
        playerId: 'me',
        round: { activePlayer, currentRoundPlayer, roundPhase },
        isWaitingForWard: makeGame().trackWardWaiting(events),
        hasPendingAsk,
    })
}

const gangLieAsk = (playerId) => ({
    event: 'AskSkillEffectEvent',
    data: { skillName: '剛烈', playerId, options: ['DISCARD', 'DAMAGE'] },
})

test('結束回合：自己的回合且沒有待回應的詢問時顯示', () => {
    assert.equal(isShown([]), true)
    assert.equal(isShown([{ event: 'PlayCardEvent', data: { playerId: 'me' } }]), true)
})

test('結束回合：剛烈還沒選完時不顯示', () => {
    assert.equal(isShown([gangLieAsk('me')]), false)
})

test('結束回合：瀕死正在問自己要不要出桃時不顯示', () => {
    assert.equal(isShown([{ event: 'AskPeachEvent', data: { playerId: 'me' } }]), false)
})

test('結束回合：需要棄牌時不顯示', () => {
    const notify = (discardCount) => ({
        event: 'NotifyDiscardEvent',
        data: { discardPlayerId: 'me', discardCount },
    })
    assert.equal(isShown([notify(2)]), false)
    assert.equal(isShown([notify(0)]), true)
})

test('結束回合：不是自己的回合或正在等別人時不顯示', () => {
    assert.equal(isShown([], { currentRoundPlayer: 'other', activePlayer: 'other' }), false)
    assert.equal(isShown([gangLieAsk('other')], { activePlayer: 'other' }), false)
})

test('結束回合：正在等別人決定要不要出無懈可擊時不顯示', () => {
    assert.equal(isShown([{ event: 'WaitForWardEvent', data: {} }]), false)
})

test('結束回合：還在判定階段時不顯示', () => {
    assert.equal(isShown([], { roundPhase: 'Judgement' }), false)
})

test('按結束回合後、回應回來之前又選了牌：輪到別人時收掉，點玩家不會送出', async () => {
    const { assert, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')
    const game = makeGame()
    const sent = []
    game.api = { playCard: async (_id, params) => sent.push(params) }
    const round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    game.gameData.round = round
    const player = makePlayer(game)
    game.me = player
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.scene.tweens = { add() {} }
    player.hasHorseSkill = () => false
    const seat = { id: 'b', hp: 3, general: { name: '甘寧' }, hand: { size: 2 }, equipments: [], delayScrolls: [], isOutofDistance: false, isDead: () => false, setPlayerSelected() {}, setOutOfDistance() {} }
    player.seats = game.seats = [seat]
    const id = cardIdMatching((card) => card.name === '過河拆橋')
    player.handCards = [{ id, name: cardData[id].name, played: false, instance: { ...modal(), x: 0, y: 515 }, playCard() {}, updateLocation() {} }]
    player.playCardHandler(player.handCards[0])
    assert.equal(player.selectedCard, player.handCards[0])

    game.updateGameData({ round: { ...round, currentRoundPlayer: 'b', activePlayer: 'b' } })
    assert.equal(player.selectedCard, null)
    await game.handleClickPlayer(seat)
    assert.equal(sent.length, 0)
})
