// 奇襲（甘寧）：出牌階段將一張黑色牌（手牌或裝備區）當過河拆橋使用。
const {
    assert,
    test,
    modal,
    makePlayer,
    makeGame,
    deferred,
    flush,
    cardData,
    cardIdMatching,
    redPeachId,
    redHorseId,
    blackKillId,
} = require('./helpers/harness.cjs')

// MainPlayer 在 vm context 裡執行，陣列跨 realm → 用 JSON 比較
const same = (actual, expected, message) =>
    assert.equal(JSON.stringify(actual), JSON.stringify(expected), message)

const blackClubId = cardIdMatching((card) => card.suit === 'club' && card.type !== 'equipment')
const blackWeaponId = cardIdMatching(
    (card) => card.type === 'equipment' && (card.suit === 'spade' || card.suit === 'club'),
)
const redScrollId = cardIdMatching((card) => card.type === 'scroll' && card.suit === 'heart')

// showKillBlockedReason 以確認框顯示；讀出訊息後關閉，避免擋住後續操作
function takeBlockedMessage(player) {
    const message = player.confirm?.message
    player.mainInstanceMap.confirmModal.setAlpha(0)
    player.confirm = undefined
    return message
}

function makeSeat(id, { handSize = 0, equipments = [], delayScrolls = [], dead = false } = {}) {
    return {
        id,
        hp: dead ? 0 : 4,
        hand: { size: handSize, cardIds: [] },
        equipments,
        delayScrolls,
        instance: { x: 100, y: 100 },
        isDead: () => dead,
        setPlayerSelected(value) {
            this.selected = value
        },
        setOutOfDistance(value) {
            this.isOutofDistance = value
        },
    }
}

function makeGanNingPlayer(useSkillEffect = async () => {}) {
    const game = makeGame()
    game.gameData.round = {
        roundPhase: 'Action',
        currentRoundPlayer: 'me',
        activePlayer: 'me',
        showKill: false,
    }
    const calls = []
    game.useSkillEffect = async (...args) => {
        calls.push(args)
        return useSkillEffect(...args)
    }
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.generalId = 'WU002'
    player.hasHorseSkill = () => false
    player.scene.tweens = { add() {} }
    player.hintInstance = {
        ...modal(),
        getAt: () => ({
            setText: (text) => {
                player.hint = text
            },
        }),
    }
    player.showConversionEquipmentOptions = (eligible, onSelect) => {
        player.equipmentOptions = player.equipments.filter(eligible)
        player.selectEquipment = onSelect
    }
    player.clearConversionEquipmentOptions = () => {
        player.equipmentOptions = []
    }
    const target = makeSeat('target', { handSize: 2 })
    const self = makeSeat('me', { handSize: 3 })
    const dead = makeSeat('dead', { handSize: 2, dead: true })
    const empty = makeSeat('empty')
    const equipOnly = makeSeat('equipOnly', { equipments: [redHorseId] })
    const judgeOnly = makeSeat('judgeOnly', { delayScrolls: [{ card: 'X' }] })
    player.seats = game.seats = [self, target, dead, empty, equipOnly, judgeOnly]
    player.handCards = [redPeachId, blackKillId, blackClubId].map((id) => ({
        id,
        name: cardData[id].name,
        played: false,
        instance: { ...modal(), x: 0, y: 0 },
        playCard() {
            this.played = true
        },
    }))
    return { player, game, calls, target, self, dead, empty, equipOnly, judgeOnly }
}

test('奇襲鈕只給甘寧（generalId WU002 或武將名）', () => {
    const { player } = makeGanNingPlayer()
    const labels = []
    player.createSkillButton = (_scene, label) => {
        labels.push(label)
        return {}
    }
    player.createQiXiButton({})
    player.generalId = 'WU006'
    player.createQiXiButton({})
    player.general = { name: '甘寧' }
    player.createQiXiButton({})
    same(labels, ['奇襲', '奇襲'])
})

test('奇襲只能在自己的出牌階段發動', () => {
    const { player, game } = makeGanNingPlayer()
    game.gameData.round.roundPhase = 'Discard'
    player.handleQiXiButtonClick()
    assert.equal(player.qiXiMode, false)
    assert.match(takeBlockedMessage(player), /出牌階段/)
    game.gameData.round.roundPhase = 'Action'
    player.event = 'AskDodgeEvent'
    player.handleQiXiButtonClick()
    assert.equal(player.qiXiMode, false)
    assert.match(takeBlockedMessage(player), /出牌階段/)
    player.event = ''
    player.discardMode = true
    player.handleQiXiButtonClick()
    assert.equal(player.qiXiMode, false)
    assert.match(takeBlockedMessage(player), /出牌階段/)
    player.discardMode = false
    player.handleQiXiButtonClick()
    assert.equal(player.qiXiMode, true)
})

test('奇襲：可選黑色手牌與黑色裝備，紅色牌不可選', () => {
    const { player } = makeGanNingPlayer()
    player.equipments = [blackWeaponId, '', redHorseId]
    player.handleQiXiButtonClick()
    assert.equal(player.qiXiMode, true)
    same(player.equipmentOptions, [blackWeaponId])
    same(
        player.handCards.map((card) => card.instance.alpha),
        [0.3, 1, 1],
    )
    player.playCardHandler(player.handCards[0])
    assert.equal(player.selectedCard, null)
    player.playCardHandler(player.handCards[1])
    assert.equal(player.selectedCard, player.handCards[1])
    player.handleQiXiEquipmentClick(redHorseId)
    assert.equal(player.selectedConversionEquipmentId, null)
})

test('奇襲：沒有黑色牌時不進入模式', () => {
    const { player } = makeGanNingPlayer()
    player.handCards = player.handCards.slice(0, 1)
    player.equipments = [redHorseId]
    player.handleQiXiButtonClick()
    assert.equal(player.qiXiMode, false)
    assert.match(takeBlockedMessage(player), /沒有黑色牌/)
})

test('奇襲目標：排除自己、死亡與沒有任何牌的角色', () => {
    const { player, game, target, self, dead, empty, equipOnly, judgeOnly } = makeGanNingPlayer()
    player.handleQiXiButtonClick()
    player.playCardHandler(player.handCards[1])
    assert.equal(self.isOutofDistance, true)
    assert.equal(dead.isOutofDistance, true)
    assert.equal(empty.isOutofDistance, true)
    assert.equal(target.isOutofDistance, false)
    assert.equal(equipOnly.isOutofDistance, false)
    assert.equal(judgeOnly.isOutofDistance, false)
    for (const invalid of [self, dead, empty]) {
        game.handleClickPlayer(invalid)
        assert.equal(game.selectTargetPlayers.length, 0)
    }
    for (const valid of [target, equipOnly, judgeOnly]) {
        game.handleClickPlayer(valid)
        assert.equal(game.selectTargetPlayers[0], valid)
    }
})

for (const useEquipment of [false, true]) {
    test(`奇襲：${useEquipment ? '裝備' : '手牌'}當過河拆橋送出正確 payload`, async () => {
        const { player, game, calls, target } = makeGanNingPlayer()
        player.equipments = [blackWeaponId]
        player.handleQiXiButtonClick()
        if (useEquipment) player.selectEquipment(blackWeaponId)
        else player.playCardHandler(player.handCards[2])
        game.handleClickPlayer(target)
        player.handleCheckClick()
        await flush()
        same(calls, [['奇襲', 'DISMANTLE', [useEquipment ? blackWeaponId : blackClubId], 'target']])
        assert.equal(player.qiXiMode, false)
        assert.equal(player.selectedCard, null)
        assert.equal(player.selectedConversionEquipmentId, null)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.equal(player.handCards[2].played, !useEquipment)
    })
}

test('奇襲：沒選目標不送出', async () => {
    const { player, calls } = makeGanNingPlayer()
    player.handleQiXiButtonClick()
    player.playCardHandler(player.handCards[1])
    player.handleCheckClick()
    await flush()
    same(calls, [])
    assert.equal(player.qiXiMode, true)
    assert.match(takeBlockedMessage(player), /請選擇一位有牌可拆/)
})

test('奇襲：再按一次奇襲鈕或取消都不送請求', async () => {
    for (const cancel of ['button', 'cancel']) {
        const { player, game, calls, target } = makeGanNingPlayer()
        player.handleQiXiButtonClick()
        player.playCardHandler(player.handCards[1])
        game.handleClickPlayer(target)
        if (cancel === 'button') player.handleQiXiButtonClick()
        else player.handleCancelClick()
        await flush()
        same(calls, [])
        assert.equal(player.qiXiMode, false)
        assert.equal(player.selectedCard, null)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.equal(target.selected, false)
    }
})

test('奇襲：送出中重複點擊確認只送一次', async () => {
    const request = deferred()
    const { player, game, calls, target } = makeGanNingPlayer(() => request.promise)
    player.handleQiXiButtonClick()
    player.playCardHandler(player.handCards[1])
    game.handleClickPlayer(target)
    player.handleCheckClick()
    player.handleCheckClick()
    player.handleQiXiButtonClick()
    player.handleCancelClick()
    assert.equal(calls.length, 1)
    assert.equal(player.qiXiMode, true)
    request.resolve()
    await flush()
    assert.equal(calls.length, 1)
    assert.equal(player.qiXiMode, false)
    assert.equal(player.qiXiSubmission, null)
})

test('奇襲：API 失敗顯示錯誤並保留選擇，可重試', async () => {
    let fail = true
    const { player, game, calls, target } = makeGanNingPlayer(async () => {
        if (fail) throw new Error('目標沒有牌')
    })
    player.handleQiXiButtonClick()
    player.playCardHandler(player.handCards[1])
    game.handleClickPlayer(target)
    player.handleCheckClick()
    await flush()
    assert.match(takeBlockedMessage(player), /奇襲發動失敗：目標沒有牌/)
    assert.equal(player.qiXiMode, true)
    assert.equal(player.qiXiSubmission, null)
    assert.equal(player.selectedCard, player.handCards[1])
    assert.equal(game.selectTargetPlayers[0], target)
    fail = false
    player.handleCheckClick()
    await flush()
    assert.equal(calls.length, 2)
    assert.equal(player.qiXiMode, false)
    assert.equal(player.handCards[1].played, true)
})

test('奇襲：新的詢問與強制棄牌會清掉奇襲模式', () => {
    for (const mandatoryDiscard of [false, true]) {
        const { player, game, target } = makeGanNingPlayer()
        player.equipments = [blackWeaponId]
        player.handleQiXiButtonClick()
        player.selectEquipment(blackWeaponId)
        game.handleClickPlayer(target)
        if (mandatoryDiscard) player.askDiscardCards(1)
        else player.processEvent({ event: 'AskDodgeEvent', data: {} })
        assert.equal(player.qiXiMode, false)
        assert.equal(player.selectedConversionEquipmentId, null)
        assert.equal(player.equipmentOptions.length, 0)
        assert.equal(game.selectTargetPlayers.length, 0)
    }
})

test('奇襲：選牌中不會被出牌階段的殘留狀態清理打斷', () => {
    const { player } = makeGanNingPlayer()
    // 只進入模式、尚未選牌（selectedCard 為空），仍視為進行中的選牌
    player.handleQiXiButtonClick()
    player.reactionType = 'AskDodgeEvent'
    player.clearStaleInteractionState()
    assert.equal(player.qiXiMode, true)
    assert.equal(player.reactionType, 'AskDodgeEvent')
})
