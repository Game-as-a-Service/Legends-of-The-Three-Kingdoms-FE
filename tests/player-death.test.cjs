const { assert, test, logs, makePlayer, makeGame, modal, deferred } = require('./helpers/harness.cjs')

function makeDeathGame() {
    const game = makeGame()
    const player = makePlayer(game)
    game.me = player
    player.disabledContainers = []
    player.disableContainerInput = (container) => player.disabledContainers.push(container)
    player.scene.tweens = { killTweensOf() {}, add() {} }
    player.checkBtnInstance = modal()
    player.skipInstance = modal()
    player.hintInstance = modal()
    player.hintInstance.getAt = () => ({ setText() {} })
    return game
}

function target(id = 'other') {
    return {
        id,
        hp: 4,
        equipments: [],
        healthStatus: 'ALIVE',
        isDead() {
            return this.healthStatus === 'DEATH'
        },
        setRoleId(role) {
            this.roleId = role
        },
        setHealthStatus(status) {
            this.healthStatus = status
        },
        setPlayerSelected() {},
        setOutOfDistance() {},
    }
}

test('own settlement clears pending input using the merged healthStatus model', async () => {
    const game = makeDeathGame()
    const player = game.me
    player.event = 'AskPeachEvent'
    player.eventData = { playerId: 'me' }
    player.pendingEventResponse = {}
    player.reactionMode = true
    player.reactionType = 'AskPeachEvent'
    player.discardMode = true
    player.discardCount = 2
    player.discardCards = [{}]
    player.guoSeMode = true
    player.longDanMode = true
    player.wuShengMode = true
    player.viperSpearMode = true
    player.heavenlyDoubleHalberdMode = true
    player.selectedCard = { instance: { x: 0, y: 0 }, selected: true }
    for (const container of Object.values(player.mainInstanceMap)) container.setAlpha(1)

    await game.eventHandler({ event: 'SettlementEvent', data: { playerId: 'me', role: 'Monarch' } })
    assert.equal(player.isDead(), true)
    assert.equal(player.roleId, 'Monarch')
    assert.equal(player.event, '')
    assert.equal(player.eventData, null)
    assert.equal(player.pendingEventResponse, null)
    assert.equal(player.selectedCard, null)
    assert.equal(player.discardCount, 0)
    assert.equal(player.discardCards.length, 0)
    for (const flag of [
        'reactionMode', 'discardMode', 'guoSeMode', 'longDanMode', 'wuShengMode',
        'viperSpearMode', 'heavenlyDoubleHalberdMode',
    ]) assert.equal(player[flag], false)
    for (const container of Object.values(player.mainInstanceMap)) {
        assert.equal(container.alpha, 0)
        assert.ok(player.disabledContainers.includes(container))
    }
    assert.equal(game.isEventAskingMe({ event: 'AskPlayWardEvent' }), false)
})

test('DYING does not cancel a living player question or block API responses', () => {
    const game = makeDeathGame()
    game.me.event = 'AskPeachEvent'
    game.me.eventData = { playerId: 'me' }
    game.me.setHealthStatus('DYING')
    assert.equal(game.me.isDead(), false)
    assert.equal(game.me.event, 'AskPeachEvent')
    let calls = 0
    game.api.playCard = () => calls++
    game.skipPlayCard()
    assert.equal(calls, 1)
})

test('death in a seat snapshot also cancels pending input', () => {
    const game = makeDeathGame()
    game.me.event = 'AskKillEvent'
    game.refreshSeatHealth([{ id: 'me', hp: 0, healthStatus: 'DEATH' }], {})
    assert.equal(game.me.isDead(), true)
    assert.equal(game.me.event, '')
})

test('dead players cannot reopen questions, select cards, or submit late responses', async () => {
    const game = makeDeathGame()
    const player = game.me
    player.setHealthStatus('DEATH')
    const event = { event: 'AskKillEvent', data: { playerId: 'me' } }
    player.processEvent(event)
    player.playCardHandler({})
    player.handleCheckClick()
    player.askDiscardCards(2)
    assert.equal(player.event, '')
    assert.equal(player.selectedCard, null)
    assert.equal(player.discardMode, false)
    const { MainPlayer } = require('./helpers/harness.cjs')
    const guardedPlayer = new MainPlayer({ id: 'dead', hand: { cardIds: [] }, equipments: [] })
    guardedPlayer.healthStatus = 'DEATH'
    guardedPlayer.mainInstanceMap = player.mainInstanceMap
    guardedPlayer.useConfirmModal({ message: 'late question' })
    guardedPlayer.useSelectCardModal({})
    assert.equal(player.mainInstanceMap.confirmModal.alpha, 0)
    assert.equal(player.mainInstanceMap.selectCardModal.alpha, 0)
    await player.submitPendingEventResponse(event, () => assert.fail('dead response'))
    assert.ok(logs.some(([level, message]) => level === 'warn' && message.includes('死亡角色')))
})

for (const outcome of ['accepted', 'rejected']) {
    test(`own death invalidates an in-flight ${outcome} response`, async () => {
        const game = makeDeathGame()
        const player = game.me
        const event = { event: 'AskPeachEvent', data: { playerId: 'me' } }
        player.event = event.event
        player.eventData = event.data
        const response = deferred()
        const pending = player.submitPendingEventResponse(event, () => response.promise)
        await game.eventHandler({ event: 'SettlementEvent', data: { playerId: 'me', role: 'Rebel' } })
        if (outcome === 'accepted') response.resolve()
        else response.reject(new Error('late rejection'))
        await pending
        assert.equal(player.event, '')
        assert.equal(player.eventData, null)
        assert.equal(player.pendingEventResponse, null)
        assert.equal(player.mainInstanceMap.confirmModal.alpha, 0)
        assert.equal(player.mainInstanceMap.selectCardModal.alpha, 0)
        assert.equal(player.notices.length, outcome === 'rejected' ? 1 : 0)
    })
}

test('dead targets are removed from selections and distance despite stale positive HP', async () => {
    const game = makeDeathGame()
    const other = target()
    game.seats = [other]
    game.me.seats = game.seats
    game.selectTargetPlayers = [other]
    game.me.playerPick = { candidates: [other], selected: other, selectedList: [other] }
    await game.eventHandler({ event: 'SettlementEvent', data: { playerId: 'other', role: 'Minister' } })
    assert.equal(game.selectTargetPlayers.length, 0)
    assert.equal(game.me.playerPick.candidates.length, 0)
    assert.equal(game.me.playerPick.selected, null)
    assert.equal(game.me.playerPick.selectedList.length, 0)
    assert.equal(game.getAliveSeats().includes(other), false)
    assert.equal(game.canAttack(game.me, other), false)
    assert.equal(game.canSnatch(game.me, other), false)
    game.handleClickPlayer(other)
    assert.equal(game.selectTargetPlayers.length, 0)
})

test('all outgoing actions reject a dead actor before calling an API', () => {
    const game = makeDeathGame()
    game.me.setHealthStatus('DEATH')
    game.api = new Proxy({}, { get: () => () => assert.fail('dead actor API') })
    const actions = [
        () => game.gamePlayCardHandler({}, ''),
        () => game.skipPlayCard(),
        () => game.finishAction(),
        () => game.discardCards([]),
        () => game.useEquipmentEffect('', '', 'equipmentSkip'),
        () => game.chooseHorseCard(''),
        () => game.activateYinYangSwords('SKIP'),
        () => game.useYinYangSwordsEffect('ATTACKER_DRAWS', ''),
        () => game.useGreenDragonCrescentBladeEffect('SKIP', ''),
        () => game.useStonePiercingAxeEffect('SKIP', []),
        () => game.useViperSpearKill('other', []),
        () => game.playActiveKill('BS8008', 'other'),
        () => game.respondToBorrowedSword('BS8008', 'other'),
        () => game.declineBorrowedSword(),
        () => game.useHeavenlyDoubleHalberdKill('BS8008', []),
        () => game.useJianXiongEffect('SKIP'),
        () => game.useHuJiaEffect('DECLINE'),
        () => game.useSkillEffect('反間', 'DAMAGE', [], 'other'),
        () => game.useDismantleEffect('other'),
        () => game.useSnatchEffect('other'),
        () => game.chooseCardFromBountifulHarvest('BS8008'),
    ]
    for (const action of actions) assert.throws(action, /角色已死亡/)
})

test('dead targets block target APIs without restoring the old scroll play order', async () => {
    const game = makeDeathGame()
    const other = target()
    other.healthStatus = 'DEATH'
    game.seats = [other]
    game.api = new Proxy({}, { get: () => () => assert.fail('dead target API') })
    assert.throws(() => game.playActiveKill('BS8008', 'other'), /目標已死亡/)
    assert.throws(() => game.useSkillEffect('反間', 'DAMAGE', [], 'other'), /目標已死亡/)
    assert.throws(() => game.useSkillEffect('遺計', 'ACCEPT', [], undefined, ['other']), /目標已死亡/)
    assert.throws(() => game.useDismantleEffect('other'), /目標已死亡/)
    assert.throws(() => game.useSnatchEffect('other'), /目標已死亡/)
    await assert.rejects(game.playTargetAreaScroll('other'), /目標已死亡/)
})

test('another player death leaves a living actor confirmation visible', async () => {
    const game = makeDeathGame()
    game.seats = [target()]
    game.me.mainInstanceMap.confirmModal.setAlpha(1)
    await game.eventHandler({ event: 'SettlementEvent', data: { playerId: 'other', role: 'Rebel' } })
    assert.equal(game.me.isDead(), false)
    assert.equal(game.me.mainInstanceMap.confirmModal.alpha, 1)
})

test('target death during scroll submission prevents a stale completion from playing the card', async () => {
    const game = makeDeathGame()
    const other = target()
    game.seats = [other]
    game.me.selectedCard = { id: 'SS3016', playCard: () => assert.fail('stale completion') }
    game.api.playCard = async () => other.setHealthStatus('DEATH')
    await assert.rejects(game.playTargetAreaScroll('other'), /目標已死亡/)
})
