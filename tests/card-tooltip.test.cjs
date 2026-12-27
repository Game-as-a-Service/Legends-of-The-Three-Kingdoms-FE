const { EventEmitter } = require('node:events')
const { assert, test, loadModule, fs, path, root } = require('./helpers/harness.cjs')

const effects = loadModule('src/utils/cardEffects.ts')
const { bindCardTooltip, CARD_TOOLTIP_DELAY } = loadModule('src/utils/cardTooltip.ts', {
    './cardEffects': effects,
})

class Target extends EventEmitter {
    active = true
    visible = true
    alpha = 1
    input = { enabled: true }
    parentContainer = null
    destroy() {
        this.active = false
        this.emit('destroy')
    }
}

function fixture() {
    let now = 0
    const timers = []
    const texts = []
    const scene = {
        input: new EventEmitter(),
        events: new EventEmitter(),
        scale: { width: 800, height: 600 },
        time: {
            delayedCall(delay, callback) {
                const timer = {
                    at: now + delay, callback, removed: false,
                    remove() { this.removed = true },
                }
                timers.push(timer)
                return timer
            },
        },
        add: {
            text(x, y, content, style) {
                const text = {
                    x, y, content, style, width: 320, height: 180, destroyed: false,
                    setOrigin(value) { this.origin = value; return this },
                    setDepth(value) { this.depth = value; return this },
                    setScrollFactor(value) { this.scrollFactor = value; return this },
                    setPosition(x, y) { this.x = x; this.y = y; return this },
                    destroy() { this.destroyed = true },
                }
                texts.push(text)
                return text
            },
        },
    }
    const target = new Target()
    let clicks = 0
    target.on('pointerdown', () => clicks++)
    const clear = bindCardTooltip(scene, target, '殺')
    const pointer = { id: 0, x: 100, y: 150, wasTouch: false }
    return {
        scene, target, pointer, texts, timers, clear,
        get clicks() { return clicks },
        get visibleTexts() { return texts.filter((text) => !text.destroyed) },
        enter() { target.emit('pointerover', pointer) },
        move(x, y) {
            pointer.x = x
            pointer.y = y
            scene.input.emit('pointermove', pointer)
        },
        advance(ms) {
            const end = now + ms
            while (true) {
                const next = timers.filter((timer) => !timer.removed && timer.at <= end)
                    .sort((a, b) => a.at - b.at)[0]
                if (!next) break
                now = next.at
                next.removed = true
                next.callback()
            }
            now = end
        },
    }
}

test('the standard card effect table covers every card ID, including the legacy sword name', () => {
    const cards = JSON.parse(fs.readFileSync(path.join(root, 'assets/cards.json'), 'utf8'))
    for (const [id, card] of Object.entries(cards)) {
        const description = effects.getCardEffect(card.name)
        assert.ok(description, `${id}: missing ${card.name}`)
        assert.ok(description.category)
        assert.ok(description.effect.length > 10)
    }
    assert.equal(effects.getCardEffect('青虹劍'), effects.getCardEffect('青釭劍'))
    assert.equal(effects.getCardEffect('不存在的牌'), undefined)
    assert.equal(effects.getCardEffect('toString'), undefined)
    assert.match(effects.getCardEffect('閃電').effect, /黑桃2至9.*3點雷電傷害/)
    assert.match(effects.getCardEffect('諸葛連弩').effect, /攻擊範圍1/)
    assert.match(effects.getCardEffect('寒冰劍').effect, /EX/)
    assert.match(effects.getCardEffect('仁王盾').effect, /黑色/)
})

test('no tooltip at 1999ms, then the effect appears at exactly 2000ms', () => {
    const f = fixture()
    assert.equal(CARD_TOOLTIP_DELAY, 2000)
    f.enter()
    f.advance(1999)
    assert.equal(f.visibleTexts.length, 0)
    f.advance(1)
    assert.equal(f.visibleTexts.length, 1)
    assert.match(f.visibleTexts[0].content, /^殺｜基本牌\n.*1點傷害/)
    assert.equal(f.visibleTexts[0].depth, 10000)
    assert.equal(f.visibleTexts[0].scrollFactor, 0)
    assert.equal(f.visibleTexts[0].input, undefined, 'tooltip must not intercept clicks')
})

test('movement inside a card immediately hides the tooltip and restarts the two-second wait', () => {
    const f = fixture()
    f.enter()
    f.advance(2000)
    f.move(101, 150)
    assert.equal(f.visibleTexts.length, 0)
    f.advance(1999)
    assert.equal(f.visibleTexts.length, 0)
    f.advance(1)
    assert.equal(f.visibleTexts.length, 1)
    f.move(102, 150)
    f.advance(1000)
    f.move(103, 150)
    f.advance(1999)
    assert.equal(f.visibleTexts.length, 0)
    f.advance(1)
    assert.equal(f.visibleTexts.length, 1)
})

test('identical pointer coordinates do not restart the wait; another pointer is ignored', () => {
    const f = fixture()
    f.enter()
    f.advance(1500)
    f.move(100, 150)
    f.scene.input.emit('pointermove', { id: 1, x: 200, y: 200 })
    f.advance(500)
    assert.equal(f.visibleTexts.length, 1)
})

test('leaving a card cancels both a pending timer and a visible tooltip', () => {
    const f = fixture()
    f.enter()
    f.advance(1999)
    f.target.emit('pointerout')
    f.advance(1)
    assert.equal(f.texts.length, 0)
    f.enter()
    f.advance(2000)
    f.target.emit('pointerout')
    assert.equal(f.visibleTexts.length, 0)
    f.advance(5000)
    assert.equal(f.visibleTexts.length, 0)
})

test('switching cards never displays the old effect, even with a late pointerout', () => {
    const f = fixture()
    const other = new Target()
    bindCardTooltip(f.scene, other, '桃')
    f.enter()
    f.advance(1999)
    other.emit('pointerover', f.pointer)
    f.target.emit('pointerout')
    f.advance(1999)
    assert.equal(f.visibleTexts.length, 0)
    f.advance(1)
    assert.match(f.visibleTexts[0].content, /^桃｜基本牌/)
    assert.equal(f.scene.input.listenerCount('pointermove'), 1)
    f.target.emit('pointerover', f.pointer)
    assert.equal(f.visibleTexts.length, 0)
})

test('clicking hides the tooltip without changing the card click handler', () => {
    const f = fixture()
    f.enter()
    f.advance(2000)
    f.target.emit('pointerdown')
    assert.equal(f.visibleTexts.length, 0)
    assert.equal(f.clicks, 1)
    f.advance(2000)
    assert.equal(f.visibleTexts.length, 0)
    f.enter()
    f.advance(2000)
    f.scene.input.emit('pointerdown')
    assert.equal(f.visibleTexts.length, 0)
})

test('destroying the target or explicitly clearing it cancels pending and visible hints', () => {
    for (const elapsed of [1999, 2000]) {
        for (const action of ['destroy', 'clear']) {
            const f = fixture()
            f.enter()
            f.advance(elapsed)
            if (action === 'destroy') f.target.destroy()
            else f.clear()
            f.advance(2000)
            assert.equal(f.visibleTexts.length, 0)
        }
    }
})

test('hidden modal ancestors, removed cards, and disabled hit areas cannot leave stale hints', () => {
    for (const elapsed of [1999, 2000]) {
        for (const property of ['visible', 'alpha', 'active', 'input']) {
            const f = fixture()
            const parent = new Target()
            f.target.parentContainer = parent
            f.enter()
            f.advance(elapsed)
            if (property === 'input') f.target.input.enabled = false
            else parent[property] = property === 'alpha' ? 0 : false
            f.scene.events.emit('postupdate')
            f.advance(2000)
            assert.equal(f.visibleTexts.length, 0, `${property} at ${elapsed}ms`)
        }
    }
})

test('visibility is rechecked by the timer before creating a tooltip', () => {
    const f = fixture()
    f.enter()
    f.target.visible = false
    f.advance(2000)
    assert.equal(f.texts.length, 0)
})

test('scene shutdown destroys hints and releases shared listeners; restarting can show hints again', () => {
    const f = fixture()
    f.enter()
    f.advance(2000)
    f.scene.events.emit('shutdown')
    assert.equal(f.visibleTexts.length, 0)
    assert.equal(f.scene.input.listenerCount('pointermove'), 0)
    assert.equal(f.scene.input.listenerCount('pointerdown'), 0)
    assert.equal(f.scene.events.listenerCount('postupdate'), 0)
    assert.equal(f.scene.events.listenerCount('destroy'), 0)
    f.advance(2000)
    f.enter()
    f.advance(2000)
    assert.equal(f.visibleTexts.length, 1)
    f.scene.events.emit('destroy')
    assert.equal(f.visibleTexts.length, 0)
    assert.equal(f.scene.events.listenerCount('shutdown'), 0)
})

test('tooltip placement stays within the canvas at every corner', () => {
    for (const [x, y] of [[0, 0], [799, 0], [0, 599], [799, 599]]) {
        const f = fixture()
        f.pointer.x = x
        f.pointer.y = y
        f.enter()
        f.advance(2000)
        const text = f.visibleTexts[0]
        assert.ok(text.x >= 8)
        assert.ok(text.y >= 8)
        assert.ok(text.x + text.width <= 792)
        assert.ok(text.y + text.height <= 592)
    }
})

test('touch input never starts a hover tooltip', () => {
    const f = fixture()
    f.pointer.wasTouch = true
    f.enter()
    f.advance(5000)
    assert.equal(f.texts.length, 0)
})

function rendererFixture() {
    const f = fixture()
    const rectangles = []
    f.scene.sound = { add() { return null } }
    f.scene.tweens = { add() {} }
    f.scene.add.rectangle = () => {
        const rectangle = new Target()
        rectangle.setStrokeStyle = () => rectangle
        rectangle.setInteractive = () => rectangle
        rectangles.push(rectangle)
        return rectangle
    }
    f.scene.add.graphics = () => ({
        lineStyle() {}, strokeRect() {}, strokeRoundedRect() {},
    })
    f.scene.add.container = (x, y, children = []) => {
        const container = new Target()
        container.x = x
        container.y = y
        container.children = []
        container.add = (items) => {
            for (const child of items) {
                child.parentContainer = container
                container.children.push(child)
            }
            return container
        }
        container.setPosition = (x, y) => { container.x = x; container.y = y; return container }
        container.setDepth = (value) => { container.depth = value; return container }
        container.add(children)
        return container
    }
    return {
        ...f, rectangles,
        hints: () => f.texts.filter((text) => text.style.backgroundColor === '#1f2937' && !text.destroyed),
    }
}

test('a real rendered Card shows its effect while preserving click and pointerout behavior', () => {
    const Card = loadModule('src/classes/Card.ts', {
        '~/src/utils/cardTooltip': { bindCardTooltip },
    }).default
    const f = rendererFixture()
    let clickedCard
    let arrangements = 0
    const card = new Card({
        cardId: 'SSA001', x: 100, y: 150, scene: f.scene,
        playCardHandler(selected) { clickedCard = selected },
    })
    card.arrangeCards = () => arrangements++
    const rectangle = f.rectangles[0]
    rectangle.emit('pointerover', f.pointer)
    f.advance(1999)
    assert.equal(f.hints().length, 0)
    f.advance(1)
    assert.match(f.hints()[0].content, /^決鬥｜錦囊牌/)
    assert.equal(card.instance.depth, 100)
    rectangle.emit('pointerdown')
    assert.equal(clickedCard, card)
    assert.equal(f.hints().length, 0)
    rectangle.emit('pointerout')
    assert.equal(arrangements, 1)
    for (const action of ['updateLocation', 'playCard', 'discardCard']) {
        rectangle.emit('pointerover', f.pointer)
        f.advance(2000)
        assert.equal(f.hints().length, 1)
        card[action]({ x: 300, y: 300 })
        assert.equal(f.hints().length, 0, `${action} clears the effect hint`)
    }
})

test('a real equipment row shows its effect and still selects its owning player', () => {
    const Player = loadModule('src/classes/Player.ts', {
        '~/src/utils/cardTooltip': { bindCardTooltip },
    }).default
    const f = rendererFixture()
    const player = Object.create(Player.prototype)
    player.scene = f.scene
    let selectedPlayer
    player.handleClickPlayer = (selected) => { selectedPlayer = selected }
    player.initEquipmentInstance({ name: '丈八蛇矛', rank: 12, suit: 'spade' })
    const hitArea = f.rectangles[0]
    hitArea.emit('pointerover', f.pointer)
    f.advance(2000)
    assert.match(f.hints()[0].content, /^丈八蛇矛｜武器/)
    hitArea.emit('pointerdown')
    assert.equal(selectedPlayer, player)
    assert.equal(f.hints().length, 0)
})

test('card and alternate renderers are wired; anonymous opponent hand cards stay private', () => {
    const card = fs.readFileSync(path.join(root, 'src/classes/Card.ts'), 'utf8')
    const player = fs.readFileSync(path.join(root, 'src/classes/Player.ts'), 'utf8')
    const main = fs.readFileSync(path.join(root, 'src/classes/MainPlayer.ts'), 'utf8')
    assert.match(card, /bindCardTooltip\(scene, rectangle, card\.name\)/)
    assert.equal((card.match(/this\.clearTooltip\(\)/g) || []).length, 3)
    assert.match(player, /bindCardTooltip\(this\.scene, hitArea, weapon\.name\)/)
    assert.match(player, /bindCardTooltip\(this\.scene, delayScrollText, delayScrolls\[i\]\.effectName\)/)
    assert.match(main, /bindCardTooltip\(this\.scene, hitArea, weaponCard\.name\)/)
    assert.match(main, /bindCardTooltip\(this\.scene, hitArea, threeKingdomsCards\[cardId\]\.name\)/)
    assert.match(main, /bindCardTooltip\(this\.scene, r, threeKingdomsCards\[cardIds\[i\]\]\.name\)/)
    assert.match(main, /bindCardTooltip\(this\.scene, r, delayScrolls\[i\]\.effectName\)/)
    const anonymousHand = main.slice(main.indexOf('for (let i = 0; i < handCardCount; i++)'),
        main.indexOf('let updateCardPage:'))
    assert.doesNotMatch(anonymousHand, /bindCardTooltip/)
})
