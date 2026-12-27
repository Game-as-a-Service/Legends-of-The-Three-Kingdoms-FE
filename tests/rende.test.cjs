// 仁德：選完要交出的手牌後直接選接收者（不再有第二個選牌框），一次送出。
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
        setFillStyle() {
            return this
        },
        setStrokeStyle() {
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

function makeRealModalPlayer(useSkillEffect, hand = handIds) {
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
        hand: { size: hand.length, cardIds: [...hand] },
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
            container: (x, y, children) => ({
                x, y, setSize() {}, destroy() {}, getAt: (index) => children[index],
            }),
        },
        tweens: { add() {} },
    }
    player.cardRects = cardRects
    return { player, target }
}

for (const count of [1, 2, 3]) {
    test(`仁德：選 ${count} 張手牌後直接選人，送出一次請求`, async () => {
        const calls = []
        const { player, target } = makeRealModalPlayer(async (...args) => calls.push(args))
        const ids = handIds.slice(0, count)
        const modal = player.mainInstanceMap.selectCardModal
        const yes = modal.children[2]

        player.handleRenDeButtonClick()
        player.cardRects.slice(0, count).forEach((rect) => rect.click())
        same(modal.getData('selectedCardIds'), ids)
        yes.click()

        // 不再開第二個選牌框，直接進入選人
        assert.equal(modal.alpha, 0, '不應再開第二個選牌框')
        assert.equal(player.picks.length, 1)
        assert.equal(player.picks[0].message, `仁德：選擇接收這 ${count} 張牌的角色`)
        same(
            player.picks[0].candidates.map((p) => p.id),
            ['b'],
        )
        player.picks[0].onConfirm(target)
        await new Promise((resolve) => setImmediate(resolve))

        same(player.blocked, [])
        same(calls, [['仁德', 'ACCEPT', ids, 'b']])
    })
}

test('仁德：手上只有 1 張牌時，也能交給別人', async () => {
    const calls = []
    const { player, target } = makeRealModalPlayer(
        async (...args) => calls.push(args),
        handIds.slice(0, 1),
    )

    player.handleRenDeButtonClick()
    player.cardRects[0].click()
    player.mainInstanceMap.selectCardModal.children[2].click()

    assert.equal(player.picks.length, 1)
    player.picks[0].onConfirm(target)
    await new Promise((resolve) => setImmediate(resolve))
    same(calls, [['仁德', 'ACCEPT', handIds.slice(0, 1), 'b']])
})

test('仁德：在選牌框按取消 → 不送出請求、不進入選人', async () => {
    const calls = []
    const { player } = makeRealModalPlayer(async (...args) => calls.push(args))
    const modal = player.mainInstanceMap.selectCardModal

    player.handleRenDeButtonClick()
    player.cardRects[0].click()
    modal.children[3].click()
    await new Promise((resolve) => setImmediate(resolve))

    assert.equal(modal.alpha, 0)
    assert.equal(player.picks.length, 0)
    same(calls, [])
})

test('仁德：選人時取消 → 不送出請求', async () => {
    const calls = []
    const { player } = makeRealModalPlayer(async (...args) => calls.push(args))
    const modal = player.mainInstanceMap.selectCardModal

    player.handleRenDeButtonClick()
    player.cardRects.slice(0, 2).forEach((rect) => rect.click())
    modal.children[2].click()
    assert.equal(player.picks.length, 1)
    player.picks[0].onCancel()
    await new Promise((resolve) => setImmediate(resolve))

    assert.equal(modal.alpha, 0)
    same(calls, [])
})
