// 仁德：一次把多張手牌交給同一位角色。
// 這裡用「真正的」useSelectCardModal / closeSelectCardModal（harness 的 makePlayer 會把它們換成 stub，
// 測不到選牌框確認鍵在 handleConfirm 之後才清空 modal 的問題），只 stub 掉 Phaser 物件。
const { assert, test, MainPlayer, cardData } = require('./helpers/harness.cjs')

// MainPlayer 在 vm context 裡執行，陣列跨 realm → 用 JSON 比較
const same = (actual, expected, message) =>
    assert.equal(JSON.stringify(actual), JSON.stringify(expected), message)

const handIds = Object.keys(cardData).slice(0, 3)

function fakeText() {
    return {
        width: 10,
        height: 10,
        text: '',
        handlers: {},
        setScale() {
            return this
        },
        setStyle() {
            return this
        },
        setFontSize() {
            return this
        },
        setText(text) {
            this.text = text
            return this
        },
        setOrigin() {
            return this
        },
        setPosition() {
            return this
        },
        setInteractive() {
            return this
        },
        off(event) {
            delete this.handlers[event]
            return this
        },
        on(event, handler) {
            this.handlers[event] = handler
            return this
        },
        click() {
            this.handlers.pointerdown()
        },
    }
}

function fakeSelectCardModal() {
    const data = {
        cards: [],
        cardInstance: [],
        selectedCard: null,
        selectedCardId: null,
        selectedCards: [],
        selectedCardIds: [],
    }
    const children = [{}, fakeText(), fakeText(), fakeText()]
    return {
        alpha: 0,
        children,
        setAlpha(value) {
            this.alpha = value
            return this
        },
        getData: (key) => data[key],
        setData: (key, value) => {
            data[key] = value
        },
        getAt: (index) => children[index],
        add() {},
        remove() {},
    }
}

function makeRealModalPlayer(useSkillEffect) {
    const target = {
        id: 'b',
        hp: 4,
        instance: { x: 1, y: 2 },
        isDead: () => false,
    }
    const player = new MainPlayer({
        id: 'me',
        seats: [target],
        game: { getActivePlayer: () => 'me', useSkillEffect },
        hand: { size: handIds.length, cardIds: [...handIds] },
        equipments: [],
    })
    player.healthStatus = 'ALIVE'
    player.mainInstanceMap = {
        confirmModal: { setAlpha() {} },
        selectCardModal: fakeSelectCardModal(),
    }
    player.useConfirmModal = (options) => options.handleConfirm()
    player.picks = []
    player.beginPlayerPick = (options) => player.picks.push(options)
    player.clearPlayerPick = () => {}
    player.blocked = []
    player.showKillBlockedReason = (message) => player.blocked.push(message)
    const cardRects = []
    player.scene = {
        add: {
            rectangle: () => {
                const rect = fakeText()
                cardRects.push(rect)
                return rect
            },
            text: () => fakeText(),
            container: () => ({ x: 0, y: 0, setSize() {}, destroy() {} }),
        },
        tweens: { add() {} },
    }
    player.cardRects = cardRects
    return { player, target }
}

for (const count of [2, 3]) {
    test(`仁德：${count} 張手牌全部交給同一人（真正的選牌框，第二個框全選）`, async () => {
        const calls = []
        const { player, target } = makeRealModalPlayer(async (...args) => calls.push(args))
        const ids = handIds.slice(0, count)
        const modal = player.mainInstanceMap.selectCardModal
        const yes = modal.children[2]

        player.handleRenDeButtonClick()
        // 第一個框：選 count 張要交出的牌
        player.cardRects.slice(0, count).forEach((rect) => rect.click())
        same(modal.getData('selectedCardIds'), ids)
        yes.click()

        // 第二個框（要交給同一位角色的牌）必須還開著，且列出剛剛選的牌
        assert.equal(modal.alpha, 1, '第二個選牌框被第一個框的確認鍵關掉了')
        assert.equal(modal.getData('cardInstance').length, count)
        player.cardRects.slice(-count).forEach((rect) => rect.click())
        same(modal.getData('selectedCardIds'), ids)
        yes.click()

        assert.equal(player.picks.length, 1)
        player.picks[0].onConfirm(target)
        await new Promise((resolve) => setImmediate(resolve))

        same(player.blocked, [])
        same(calls, [['仁德', 'ACCEPT', ids, 'b']])
    })
}
