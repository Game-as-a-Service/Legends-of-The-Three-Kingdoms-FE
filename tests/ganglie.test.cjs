const { assert, test, loadModule, modal } = require('./helpers/harness.cjs')

const { handleAskSkillEffectEvent } = loadModule('src/events/askSkillEffectEvent.ts')

// vm 內建立的陣列與測試端不同 realm，deepStrictEqual 會因 prototype 不同而失敗
const plain = (value) => JSON.parse(JSON.stringify(value))

function makeGangLiePlayer(handCardIds = ['BH2028', 'BH3029', 'BS8008']) {
    const calls = []
    const player = {
        id: 'source',
        seats: [{ id: 'xiahou', hp: 3, general: { name: '夏侯惇' } }],
        hand: { cardIds: handCardIds },
        event: 'AskSkillEffectEvent',
        eventData: {},
        mainInstanceMap: { confirmModal: modal(), selectCardModal: modal() },
        game: { useSkillEffect: (...args) => calls.push(args) },
        useConfirmModal(options) {
            this.confirm = options
        },
        useSelectCardModal(options) {
            this.selection = options
            this.selectionOpened = (this.selectionOpened || 0) + 1
        },
        closeSelectCardModal() {
            this.selection = null
        },
    }
    return { player, calls }
}

// 後端第二段：playerId = 傷害來源、dataCardIds = []、dataPlayerId = 夏侯惇
const stage2Ask = () => ({
    event: 'AskSkillEffectEvent',
    data: {
        skillName: '剛烈',
        dataPlayerId: 'xiahou',
        dataCardIds: [],
        options: ['DISCARD', 'DAMAGE'],
    },
})

test('Gang Lie stage 1 still asks Xiahou Dun whether to activate', () => {
    const accept = makeGangLiePlayer()
    handleAskSkillEffectEvent(accept.player, {
        event: 'AskSkillEffectEvent',
        data: {
            skillName: '剛烈',
            dataPlayerId: 'source',
            dataCardIds: [],
            options: ['ACCEPT', 'SKIP'],
        },
    })
    assert.match(accept.player.confirm.message, /是否發動剛烈/)
    accept.player.confirm.handleConfirm()
    assert.deepEqual(plain(accept.calls), [['剛烈', 'ACCEPT', []]])

    const skip = makeGangLiePlayer()
    handleAskSkillEffectEvent(skip.player, {
        event: 'AskSkillEffectEvent',
        data: { skillName: '剛烈', dataPlayerId: 'source', options: ['ACCEPT', 'SKIP'] },
    })
    skip.player.confirm.handleCancel()
    assert.deepEqual(plain(skip.calls), [['剛烈', 'SKIP', []]])
})

test('Gang Lie stage 2 (empty dataCardIds) asks the source to discard two or take damage', () => {
    const { player, calls } = makeGangLiePlayer()
    handleAskSkillEffectEvent(player, stage2Ask())

    assert.doesNotMatch(player.confirm.message, /是否發動剛烈/)
    assert.match(player.confirm.message, /夏侯惇 發動剛烈：棄兩張手牌，或受到 1 點傷害/)
    assert.equal(player.confirm.confirmText, '棄兩張手牌')
    assert.equal(player.confirm.cancelText, '受 1 點傷害')

    player.confirm.handleConfirm()
    assert.deepEqual(plain(player.selection.cardIds), ['BH2028', 'BH3029', 'BS8008'])
    assert.equal(player.selection.maxSelectionCount, 2)
    assert.equal(player.selection.minSelectionCount, 2)
    player.selection.handleConfirm(['BH2028', 'BS8008'])
    assert.deepEqual(plain(calls), [['剛烈', 'DISCARD', ['BH2028', 'BS8008']]])
    assert.equal(player.event, '')
})

test('Gang Lie stage 2 sends DAMAGE when the source chooses to take damage', () => {
    const { player, calls } = makeGangLiePlayer()
    handleAskSkillEffectEvent(player, stage2Ask())
    player.confirm.handleCancel()
    player.confirm.handleCancel()
    assert.deepEqual(plain(calls), [['剛烈', 'DAMAGE', []]])
    assert.equal(player.event, '')
})

test('Gang Lie stage 2 card selection cancel returns to the choice without sending', () => {
    const { player, calls } = makeGangLiePlayer()
    handleAskSkillEffectEvent(player, stage2Ask())
    player.confirm.handleConfirm()
    player.selection.handleCancel()
    assert.equal(calls.length, 0)
    assert.match(player.confirm.message, /棄兩張手牌，或受到 1 點傷害/)
    player.confirm.handleCancel()
    assert.deepEqual(plain(calls), [['剛烈', 'DAMAGE', []]])
})

test('Gang Lie stage 2 only offers DAMAGE when the source has fewer than two hand cards', () => {
    const { player, calls } = makeGangLiePlayer(['BH2028'])
    handleAskSkillEffectEvent(player, stage2Ask())
    assert.match(player.confirm.message, /只能受到 1 點傷害/)
    assert.equal(player.confirm.confirmText, '受 1 點傷害')
    assert.equal(player.confirm.cancelText, '', '只有一個選項，不能出現兩個一樣的按鈕')
    player.confirm.handleConfirm()
    assert.equal(player.selectionOpened, undefined, 'no card selection is offered')
    assert.deepEqual(plain(calls), [['剛烈', 'DAMAGE', []]])
})
