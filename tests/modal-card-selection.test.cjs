const { EventEmitter } = require('node:events')
const { assert, test, loadModule, PlayerStub } = require('./helpers/harness.cjs')

const tooltip = { bindCardTooltip: () => () => {} }
const Card = loadModule('src/classes/Card.ts', {
    '~/src/utils/cardTooltip': tooltip,
}).default
const MainPlayer = loadModule('src/classes/MainPlayer.ts', {
    './index': { Player: PlayerStub, Card },
    '~/src/utils/cardTooltip': tooltip,
}).default

class DisplayObject extends EventEmitter {
    constructor(x = 0, y = 0, children = []) {
        super()
        Object.assign(this, { x, y, children, data: {}, alpha: 1, visible: true })
    }
    setOrigin() { return this }
    setSize() { return this }
    setDepth(depth) { this.depth = depth; return this }
    setInteractive() { return this }
    fillStyle() { return this }
    fillRect() { return this }
    setPosition(x, y) { Object.assign(this, { x, y }); return this }
    setText(text) { this.text = text; return this }
    setAlpha(alpha) { this.alpha = alpha; return this }
    setVisible(visible) { this.visible = visible; return this }
    setFillStyle(color) { this.fillColor = color; return this }
    setStrokeStyle(width, color) {
        this.lineWidth = width
        this.strokeColor = color
        return this
    }
    setData(key, value) { this.data[key] = value; return this }
    getData(key) { return this.data[key] }
    getAt(index) { return this.children[index] }
    add(items) { this.children.push(...(Array.isArray(items) ? items : [items])); return this }
    remove(item) { this.children = this.children.filter((child) => child !== item); return this }
    off(event) { this.removeAllListeners(event); return this }
    destroy() { this.destroyed = true; this.removeAllListeners() }
}

function fixture() {
    const calls = []
    const player = new MainPlayer({
        id: 'me',
        hand: { cardIds: [] },
        equipments: [],
        game: { chooseCardFromBountifulHarvest: (id) => calls.push(id) },
    })
    player.scene = {
        add: {
            graphics: () => new DisplayObject(),
            rectangle: (x, y, width, height, color) =>
                new DisplayObject(x, y).setFillStyle(color).setStrokeStyle(0, 0),
            text: (x, y, text) => new DisplayObject(x, y).setText(text),
            container: (x, y, children) => new DisplayObject(x, y, children),
        },
        sound: { add: () => ({ play() {} }) },
        tweens: { add: () => assert.fail('Modal selection must not animate card positions') },
    }
    player.applyModalMessageLayout = () => {}
    player.bindModalHandCardBlocker = () => {}
    player.showKillBlockedReason = (message) => calls.push(message)
    player.createSelectCardModal(player.scene)
    const popup = player.mainInstanceMap.selectCardModal
    return { player, popup, calls }
}

function containerOf(card) { return card.instance ?? card }
function click(card) { containerOf(card).getAt(0).emit('pointerdown') }
function expectHighlight(card, selected) {
    const background = containerOf(card).getAt(0)
    assert.equal(background.fillColor, selected ? 0xffedb3 : 0xffffff)
    assert.equal(background.lineWidth, selected ? 4 : card.instance ? 2 : 0)
    if (selected) assert.equal(background.strokeColor, 0xffc107)
    if (card.instance) assert.equal(card.selected, selected)
}

test('Bountiful Harvest highlights the latest choice, survives rapid toggles, and submits its ID', () => {
    const { player, popup, calls } = fixture()
    player.processEvent({
        event: 'BountifulHarvestEvent',
        data: { nextChoosingPlayerId: 'me', assignmentCardIds: ['BH0036', 'SDA079'] },
    })
    const [first, second] = popup.getData('cardInstance')
    click(first)
    expectHighlight(first, true)
    click(second)
    expectHighlight(first, false)
    expectHighlight(second, true)
    for (let i = 0; i < 20; i++) {
        click(second)
        expectHighlight(second, i % 2 !== 0)
        assert.equal(second.y, 0)
    }
    assert.equal(popup.getData('selectedCardId'), 'SDA079')
    popup.getAt(2).emit('pointerdown')
    assert.deepEqual(calls, ['SDA079'])
    assert.equal(popup.alpha, 0)
    assert.equal(first.destroyed, true)
    assert.equal(second.destroyed, true)
})

for (const type of ['small', 'big']) {
    test(`${type} modal keeps a single highlight when switching among hand, card, and delayed scroll`, () => {
        const { player, popup, calls } = fixture()
        player.useSelectCardModal({
            type,
            handCardCount: 1,
            cardIds: ['SDA079', 'SHA027'],
            delayScrolls: [{ cardId: 'SS6006', effectName: '樂不思蜀' }],
            handleConfirm: (id) => calls.push(id),
        })
        const compact = popup.getData('cardInstance')
        const choices = type === 'small'
            ? compact
            : [compact[0], ...popup.getData('cards'), compact[1]]
        const positions = choices.map((card) => ({
            x: containerOf(card).x,
            y: containerOf(card).y,
        }))
        for (const choice of [...choices, ...choices.slice().reverse()]) {
            // Clear first so each step also exercises deselection.
            const previous = popup.getData('selectedCard')
            if (previous) click(previous)
            click(choice)
            for (const candidate of choices) expectHighlight(candidate, candidate === choice)
            assert.equal(popup.getData('selectedCards').length, 1)
            click(choice)
            expectHighlight(choice, false)
            assert.equal(popup.getData('selectedCard'), null)
            assert.equal(popup.getData('selectedCardId'), null)
            assert.equal(popup.getData('selectedCards').length, 0)
            assert.equal(popup.getData('selectedCardIds').length, 0)
            click(choice)
        }
        // Change directly between every representation without clearing the previous selection.
        for (const choice of choices) {
            if (popup.getData('selectedCard') === choice) click(choice)
            click(choice)
            for (const candidate of choices) expectHighlight(candidate, candidate === choice)
        }
        choices.forEach((card, index) => {
            assert.equal(containerOf(card).x, positions[index].x)
            assert.equal(containerOf(card).y, positions[index].y)
        })
        popup.getAt(2).emit('pointerdown')
        assert.deepEqual(calls, ['SS6006'], 'Delayed scroll submits its actual card ID')
        assert.equal(popup.getData('selectedCard'), null)
    })
}

test('multi-select preserves highlights across pages, enforces the limit, and resets on reopen', () => {
    const { player, popup, calls } = fixture()
    const ids = Object.keys(require('../assets/cards.json')).slice(0, 11)
    player.useSelectCardModal({
        type: 'small',
        cardIds: ids,
        paginateCards: true,
        minSelectionCount: 1,
        maxSelectionCount: 2,
        handleConfirm: (selected) => calls.push(Array.from(selected)),
    })
    const instances = [...popup.getData('cardInstance')]
    const cards = instances.filter((item) => item.children.length === 2)
    click(cards[0])
    click(cards[1])
    click(cards[2])
    expectHighlight(cards[2], false)
    expectHighlight(cards[0], true)
    expectHighlight(cards[1], true)
    instances.find((item) => item.text === '下一頁').emit('pointerdown')
    assert.equal(cards[0].visible, false)
    assert.equal(cards[10].visible, true)
    click(cards[10])
    expectHighlight(cards[10], false)
    instances.find((item) => item.text === '上一頁').emit('pointerdown')
    expectHighlight(cards[0], true)
    click(cards[0])
    expectHighlight(cards[0], false)
    instances.find((item) => item.text === '下一頁').emit('pointerdown')
    click(cards[10])
    expectHighlight(cards[10], true)
    popup.getAt(2).emit('pointerdown')
    assert.deepEqual(calls, [[ids[1], ids[10]]])
    assert.equal(popup.getData('selectedCardIds').length, 0)
    assert.ok(instances.every((item) => item.destroyed))
    player.useSelectCardModal({ type: 'small', cardIds: ['SDA079'] })
    const [reopened] = popup.getData('cardInstance')
    expectHighlight(reopened, false)
    assert.equal(popup.getData('selectedCardId'), null)
    player.closeSelectCardModal()
})

test('牌很多時選牌框仍全部排在框內，不重疊，每張都點得到', () => {
    const allIds = Object.keys(require('../assets/cards.json'))
    for (const count of [1, 5, 6, 8, 13, 20]) {
        for (const kind of ['cards', 'hidden']) {
            const { player, popup } = fixture()
            player.useSelectCardModal(
                kind === 'cards'
                    ? { type: 'small', cardIds: allIds.slice(0, count) }
                    : { type: 'small', handCardCount: count },
            )
            const spots = popup.getData('cardInstance').map((item) => item.children[0])
            assert.equal(spots.length, count)
            for (const { x, y } of spots) {
                assert.ok(x >= 10 && x <= 590, `${kind} ${count} 張：x=${x} 超出選牌框`)
                assert.ok(y >= 110 && y <= 300, `${kind} ${count} 張：y=${y} 超出選牌框`)
            }
            assert.equal(new Set(spots.map(({ x, y }) => `${x},${y}`)).size, count)
        }
    }
})

test('選牌框裡按錯時跳出的提示蓋在選牌框上面，才按得到「知道了」', () => {
    const { player, popup } = fixture()
    player.createConfirmModal(player.scene)
    assert.ok(player.mainInstanceMap.confirmModal.depth > popup.depth)
})
