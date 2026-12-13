const {
    assert, test, makePlayer, makeGame, modal, deferred, flush,
    cardData, cardIdMatching, blackKillId, redPeachId, PlayerStub,
} = require('./helpers/harness.cjs')

const blackClubId = cardIdMatching((card) => card.suit === 'club' && card.type === 'scroll')
const blackWeaponId = cardIdMatching((card) =>
    card.name === '諸葛連弩' && card.suit === 'club',
)

function makeQiXiPlayer(useSkillEffect = async () => {}) {
    const game = makeGame()
    game.gameData.round = {
        roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: true,
    }
    game.useSkillEffect = useSkillEffect
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.generalId = 'WU002'
    player.delayScrolls = []
    player.scene.tweens = { add() {} }
    player.hintInstance = {
        ...modal(), getAt: () => ({ setText: (text) => { player.hint = text } }),
    }
    player.showConversionEquipmentOptions = (eligible, onSelect) => {
        player.equipmentOptions = player.equipments.filter(eligible)
        player.selectEquipment = onSelect
    }
    player.clearConversionEquipmentOptions = () => { player.equipmentOptions = [] }
    player.handCards = [blackKillId, blackClubId, redPeachId].map((id) => ({
        id, name: cardData[id].name, played: false,
        instance: { ...modal(), x: 0, y: 0 },
        playCard() { this.played = true },
    }))
    const target = {
        id: 'target', hp: 4, hand: { size: 1 }, equipments: [], delayScrolls: [],
        instance: { x: 100, y: 100 },
        isDead() { return this.dead === true },
        setPlayerSelected(value) { this.selected = value },
        setOutOfDistance(value) { this.isOutofDistance = value },
    }
    player.seats = game.seats = [target]
    return { player, game, target }
}

test('Qi Xi button is exclusive to Gan Ning with name fallback', () => {
    const { player } = makeQiXiPlayer()
    const labels = []
    player.createSkillButton = (_scene, label) => { labels.push(label) }
    player.createQiXiButton({})
    player.generalId = 'SHU002'
    player.createQiXiButton({})
    player.general = { name: '甘寧' }
    player.createQiXiButton({})
    assert.deepEqual(labels, ['奇襲', '奇襲'])
})

test('Qi Xi selects spade/club hand and equipment cards regardless of Kill limits', () => {
    const { player, game, target } = makeQiXiPlayer()
    player.equipments = [blackWeaponId, 'ES2002', redPeachId]
    game.canAttack = () => { throw new Error('奇襲不檢查攻擊距離') }
    player.handleQiXiButtonClick()
    assert.equal(player.qiXiMode, true)
    assert.deepEqual(player.handCards.map((card) => card.instance.alpha), [1, 1, 0.3])
    assert.deepEqual(player.equipmentOptions, [blackWeaponId, 'ES2002'])
    player.playCardHandler(player.handCards[0])
    game.handleClickPlayer(target)
    assert.equal(game.selectTargetPlayers[0], target)
    player.selectEquipment(blackWeaponId)
    assert.equal(player.selectedCard, null)
    assert.equal(game.selectTargetPlayers.length, 0)
    assert.equal(player.selectedConversionEquipmentId, blackWeaponId)
    player.playCardHandler(player.handCards[1])
    assert.equal(player.selectedConversionEquipmentId, null)
    player.playCardHandler(player.handCards[2])
    assert.equal(player.selectedCard, player.handCards[1])
    player.playCardHandler(player.handCards[1])
    assert.equal(player.selectedCard, null)
})

test('Qi Xi validates own Action phase, live player, conflicts, sources and available targets', () => {
    const invalidStates = [
        ({ game }) => { game.gameData.round.roundPhase = 'Draw' },
        ({ game }) => { game.gameData.round.currentRoundPlayer = 'other' },
        ({ game }) => { game.gameData.round.activePlayer = 'other' },
        ({ player }) => { player.event = 'AskKillEvent' },
        ({ player }) => { player.reactionMode = true },
        ({ player }) => { player.discardMode = true },
        ({ player }) => { player.hp = 0 },
        ({ player }) => { player.healthStatus = 'DEATH' },
        ({ player }) => { player.viperSpearMode = true },
        ({ player }) => { player.mainInstanceMap.confirmModal.setAlpha(1) },
        ({ player }) => { player.handCards = [player.handCards[2]] },
        ({ target }) => { target.hand.size = 0 },
    ]
    for (const invalidate of invalidStates) {
        const context = makeQiXiPlayer()
        invalidate(context)
        context.player.handleQiXiButtonClick()
        assert.equal(context.player.qiXiMode, false)
        assert.ok(context.player.blockedReasonCount > 0)
    }
})

test('Qi Xi targets other live players with hand, equipment or judgement cards, not empty players', () => {
    const { player, game, target } = makeQiXiPlayer()
    player.handleQiXiButtonClick()
    player.playCardHandler(player.handCards[0])
    for (const area of ['hand', 'equipment', 'judgement']) {
        target.hand.size = area === 'hand' ? 1 : 0
        target.equipments = area === 'equipment' ? ['ES2002'] : []
        target.delayScrolls = area === 'judgement' ? [{ cardId: 'SH6045' }] : []
        game.handleClickPlayer(target)
        assert.equal(game.selectTargetPlayers[0], target)
        game.handleClickPlayer(target)
        assert.equal(game.selectTargetPlayers.length, 0)
    }
    target.delayScrolls = []
    target.equipments = ['', '', '', '']
    game.handleClickPlayer(target)
    game.handleClickPlayer(player)
    target.hand.size = 1
    target.dead = true
    game.handleClickPlayer(target)
    assert.equal(game.selectTargetPlayers.length, 0)
})

test('Qi Xi sends exact hand/equipment payload only on confirmation, with no early dismantle picker', async () => {
    for (const equipment of [false, true]) {
        const calls = []
        const { player, game, target } = makeQiXiPlayer(async (...args) =>
            calls.push(args.map((value) => Array.isArray(value) ? Array.from(value) : value)),
        )
        game.useDismantleEffect = () => { throw new Error('尚未生效不能拆牌') }
        player.equipments = [blackWeaponId]
        player.handleQiXiButtonClick()
        if (equipment) player.selectEquipment(blackWeaponId)
        else player.playCardHandler(player.handCards[0])
        game.handleClickPlayer(target)
        assert.equal(calls.length, 0)
        assert.equal(player.mainInstanceMap.selectCardModal.alpha, 0)
        player.handleCheckClickInternal()
        await flush()
        assert.deepEqual(calls, [['奇襲', 'DISMANTLE', [equipment ? blackWeaponId : blackKillId], 'target']])
        assert.equal(player.handCards[0].played, !equipment)
        assert.equal(player.qiXiMode, false)
        assert.equal(player.selectedCard, null)
        assert.equal(player.selectedConversionEquipmentId, null)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.equal(player.mainInstanceMap.checkModal.alpha, 0)
        assert.equal(player.equipments[0], blackWeaponId, '裝備由後端更新移除')
    }
})

test('Qi Xi validates source and current target again before submitting', async () => {
    for (const invalidate of [
        ({ player }) => { player.handCards[0].played = true },
        ({ player }) => { player.handCards = [] },
        ({ target }) => { target.hand.size = 0 },
        ({ target }) => { target.dead = true },
        ({ game }) => { game.selectTargetPlayers = [] },
        ({ game }) => { game.gameData.round.roundPhase = 'Discard' },
    ]) {
        let calls = 0
        const context = makeQiXiPlayer(async () => { calls++ })
        context.player.handleQiXiButtonClick()
        context.player.playCardHandler(context.player.handCards[0])
        context.game.handleClickPlayer(context.target)
        invalidate(context)
        await context.player.submitQiXi()
        assert.equal(calls, 0)
        assert.ok(context.player.blockedReasonCount > 0)
    }
})

test('Qi Xi cancellation clears conversion UI without submitting', () => {
    for (const cancel of ['handleQiXiButtonClick', 'handleCancelClick']) {
        const { player, game, target } = makeQiXiPlayer(() => { throw new Error('取消不送出') })
        player.equipments = [blackWeaponId]
        player.handleQiXiButtonClick()
        player.selectEquipment(blackWeaponId)
        game.handleClickPlayer(target)
        player[cancel]()
        assert.equal(player.qiXiMode, false)
        assert.equal(player.selectedConversionEquipmentId, null)
        assert.equal(game.selectTargetPlayers.length, 0)
        assert.equal(target.selected, false)
        assert.equal(target.isOutofDistance, false)
        assert.deepEqual(player.equipmentOptions, [])
        assert.deepEqual(player.handCards.map((card) => card.instance.alpha), [1, 1, 1])
    }
})

test('Qi Xi prevents double submissions and selection changes; API errors preserve selection for retry', async () => {
    const pending = deferred()
    let calls = 0
    const { player, game, target } = makeQiXiPlayer(() => {
        calls++
        return calls === 1 ? pending.promise : Promise.resolve()
    })
    player.handleQiXiButtonClick()
    const card = player.handCards[0]
    player.playCardHandler(card)
    game.handleClickPlayer(target)
    const submission = player.submitQiXi()
    await player.submitQiXi()
    player.handleCancelClick()
    player.handleQiXiButtonClick()
    player.playCardHandler(player.handCards[1])
    game.handleClickPlayer(target)
    assert.equal(calls, 1)
    assert.equal(player.selectedCard, card)
    assert.equal(game.selectTargetPlayers[0], target)
    pending.reject(new Error('400 invalid target'))
    await submission
    assert.equal(player.qiXiSubmission, null)
    assert.equal(player.qiXiMode, true)
    assert.equal(card.played, false)
    assert.ok(player.confirm.message.includes('400 invalid target'))
    player.confirm.handleConfirm()
    await player.submitQiXi()
    assert.equal(calls, 2)
    assert.equal(player.qiXiMode, false)
})

test('Qi Xi late HTTP responses preserve the new dismantle inquiry', async () => {
    for (const reject of [false, true]) {
        const pending = deferred()
        const { player, game, target } = makeQiXiPlayer(() => pending.promise)
        player.handleQiXiButtonClick()
        player.playCardHandler(player.handCards[0])
        game.handleClickPlayer(target)
        const submission = player.submitQiXi()
        player.processEvent({
            event: 'AskChooseDismantleCardEvent',
            data: {
                playerId: 'me', targetPlayerId: 'target', handCardCount: 1,
                equipmentCardIds: [], delayScrollCardIds: [],
            },
        })
        const selection = player.selection
        if (reject) pending.reject(new Error('network failure'))
        else pending.resolve()
        await submission
        assert.equal(player.qiXiMode, false)
        assert.equal(player.reactionType, 'useDismantleEffect')
        assert.equal(player.selection, selection)
        assert.equal(player.mainInstanceMap.selectCardModal.alpha, 1)
        if (reject) assert.ok(player.notices.at(-1).message.includes('network failure'))
        const effects = []
        game.useDismantleEffect = (...args) => effects.push(args)
        player.selection.handleConfirm('handCard-0')
        assert.deepEqual(effects, [['target', undefined, 0]])
    }
})

test('Qi Xi late HTTP response does not clear a new Ward response', async () => {
    const pending = deferred()
    const { player, game, target } = makeQiXiPlayer(() => pending.promise)
    player.handleQiXiButtonClick()
    player.playCardHandler(player.handCards[0])
    game.handleClickPlayer(target)
    const submission = player.submitQiXi()
    const data = { playerId: 'me' }
    player.processEvent({ event: 'AskPlayWardEvent', data })
    pending.resolve()
    await submission
    assert.equal(player.qiXiMode, false)
    assert.equal(player.event, 'AskPlayWardEvent')
    assert.equal(player.eventData, data)
    assert.equal(player.mainInstanceMap.checkModal.alpha, 1)
    assert.equal(player.hintInstance.alpha, 1)
})

test('Qi Xi keeps deliberate conversion state during stale-state cleanup and cancels on discard', () => {
    const { player } = makeQiXiPlayer()
    player.handleQiXiButtonClick()
    player.clearStaleInteractionState()
    assert.equal(player.qiXiMode, true)
    player.askDiscardCards(1)
    assert.equal(player.qiXiMode, false)
    assert.equal(player.discardMode, true)
})

test('Qi Xi does not bypass open modals or enable Viper Spear', () => {
    const { player, game, target } = makeQiXiPlayer()
    player.equipments = [cardIdMatching((card) => card.name === '丈八蛇矛')]
    player.handleQiXiButtonClick()
    assert.equal(player.canTriggerViperSpear(), false)
    player.mainInstanceMap.confirmModal.setAlpha(1)
    player.playCardHandler(player.handCards[0])
    player.selectEquipment(player.equipments[0])
    assert.equal(player.selectedCard, null)
    assert.equal(player.selectedConversionEquipmentId, null)
    player.mainInstanceMap.confirmModal.setAlpha(0)
    player.playCardHandler(player.handCards[0])
    player.mainInstanceMap.confirmModal.setAlpha(1)
    game.handleClickPlayer(target)
    assert.equal(game.selectTargetPlayers.length, 0)
})

test('Qi Xi refreshes removed sources and cancels when Action phase ends', () => {
    const original = PlayerStub.prototype.updatePlayerData
    PlayerStub.prototype.updatePlayerData = function (data) {
        this.equipments = data.equipments
    }
    try {
        const { player, game, target } = makeQiXiPlayer()
        player.bindWeaponInteraction = () => {}
        player.equipments = [blackWeaponId]
        player.handleQiXiButtonClick()
        player.selectEquipment(blackWeaponId)
        game.handleClickPlayer(target)
        player.updatePlayerData({ equipments: [], hand: player.hand })
        assert.equal(player.selectedConversionEquipmentId, null)
        assert.equal(game.selectTargetPlayers.length, 0)
        player.playCardHandler(player.handCards[0])
        game.gameData.round.roundPhase = 'Discard'
        player.updatePlayerData({ equipments: [], hand: player.hand })
        assert.equal(player.qiXiMode, false)
        assert.equal(player.selectedCard, null)
        assert.equal(game.selectTargetPlayers.length, 0)
    } finally {
        if (original) PlayerStub.prototype.updatePlayerData = original
        else delete PlayerStub.prototype.updatePlayerData
    }
})
