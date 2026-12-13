const {
    assert,
    fs,
    path,
    test,
    vm,
    http,
    ts,
    root,
    logs,
    PlayerStub,
    loadModule,
    MainPlayer,
    Game,
    modal,
    makePlayer,
    makeGame,
    deferred,
    flush,
    cardData,
    cardIdMatching,
    redPeachId,
    redScrollId,
    redWeaponId,
    redCrossbowId,
    redHorseId,
    blackKillId,
} = require('./helpers/harness.cjs')

const { handleAskSkillEffectEvent } = loadModule('src/events/askSkillEffectEvent.ts')

// vm 內建立的陣列與測試端不同 realm，deepStrictEqual 會因 prototype 不同而失敗
const plain = (value) => JSON.parse(JSON.stringify(value))

function makeYiJiPlayer() {
    const calls = []
    const player = {
        id: 'me',
        seats: [
            { id: 'p2', hp: 3 },
            { id: 'p3', hp: 0 },
            { id: 'p4', hp: 4 },
        ],
        event: 'AskSkillEffectEvent',
        eventData: {},
        mainInstanceMap: { confirmModal: modal(), selectCardModal: modal() },
        game: { useSkillEffect: (...args) => calls.push(args) },
        formatCardLabel: (id) => `card:${id}`,
        useConfirmModal(options) {
            this.confirm = options
        },
        useSelectCardModal(options) {
            this.selection = options
        },
        closeSelectCardModal() {
            this.selection = null
        },
        beginPlayerPick(options) {
            this.pick = options
        },
        clearPlayerPick() {
            this.pick = null
        },
    }
    return { player, calls }
}

const yiJiAsk = (options, dataCardIds = []) => ({
    event: 'AskSkillEffectEvent',
    data: { skillName: '遺計', dataCardIds, options },
})

test('Yi Ji stage 1 asks whether to peek and sends ACCEPT or SKIP', () => {
    const accept = makeYiJiPlayer()
    handleAskSkillEffectEvent(accept.player, yiJiAsk(['ACCEPT', 'SKIP']))
    assert.match(accept.player.confirm.message, /觀看牌堆頂兩張牌，然後交給任意角色/)
    accept.player.confirm.handleConfirm()
    accept.player.confirm.handleConfirm()
    assert.deepEqual(plain(accept.calls), [['遺計', 'ACCEPT', []]])

    const skip = makeYiJiPlayer()
    handleAskSkillEffectEvent(skip.player, yiJiAsk(['ACCEPT', 'SKIP']))
    skip.player.confirm.handleCancel()
    assert.deepEqual(plain(skip.calls), [['遺計', 'SKIP', []]])
    assert.equal(skip.player.event, '')
})

test('Yi Ji stage 2 splits the peeked cards between another player and self', () => {
    const { player, calls } = makeYiJiPlayer()
    handleAskSkillEffectEvent(player, yiJiAsk(['DISTRIBUTE'], ['BH2028', 'BH3029']))

    assert.deepEqual(plain(player.selection.cardIds), ['BH2028', 'BH3029'])
    player.selection.handleConfirm(['BH2028'])
    assert.match(player.confirm.message, /card:BH2028/)
    player.confirm.handleCancel() // 交給其他角色
    assert.deepEqual(
        plain(player.pick.candidates.map((p) => p.id)),
        ['p2', 'p4'],
        'dead players are not candidates',
    )
    player.pick.onCancel() // back to the recipient question, nothing sent
    assert.equal(calls.length, 0)
    player.confirm.handleCancel()
    player.pick.onConfirm({ id: 'p4' })

    assert.match(player.confirm.message, /card:BH3029/)
    player.confirm.handleConfirm() // 交給自己
    assert.deepEqual(plain(calls), [
        ['遺計', 'DISTRIBUTE', ['BH2028', 'BH3029'], null, ['p4', 'me']],
    ])
    assert.equal(player.event, '')
})

test('Yi Ji stage 2 can give everything to self in one step', () => {
    const { player, calls } = makeYiJiPlayer()
    handleAskSkillEffectEvent(player, yiJiAsk(['DISTRIBUTE'], ['BH2028', 'BH3029']))
    player.selection.handleCancel() // 全部交給自己
    assert.deepEqual(plain(calls), [
        ['遺計', 'DISTRIBUTE', ['BH2028', 'BH3029'], null, ['me', 'me']],
    ])
})

test('Yi Ji stage 2 can give both cards to one other player', () => {
    const { player, calls } = makeYiJiPlayer()
    handleAskSkillEffectEvent(player, yiJiAsk(['DISTRIBUTE'], ['BH2028', 'BH3029']))
    player.selection.handleConfirm(['BH2028', 'BH3029'])
    player.confirm.handleCancel()
    player.pick.onConfirm({ id: 'p2' })
    assert.deepEqual(plain(calls), [
        ['遺計', 'DISTRIBUTE', ['BH2028', 'BH3029'], null, ['p2', 'p2']],
    ])
})
