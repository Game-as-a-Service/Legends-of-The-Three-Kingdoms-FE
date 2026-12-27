const { assert, fs, path, test, vm, root, loadModule } = require('./helpers/harness.cjs')
const { ref, shallowRef, isProxy, watch } = require('vue')
const EventEmitter = require('phaser/src/events/EventEmitter')

const Player = loadModule('src/classes/Player.ts', {
    '~/src/utils/domain': { roleMap: { Rebel: '反賊' }, suits: {} },
}).default

function componentRefs() {
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    const declarations = ['game', 'myGame', 'myScene'].map((name) => {
        const match = source.match(new RegExp(`^const ${name} = .+$`, 'm'))
        assert.ok(match, `Missing ${name} declaration`)
        return match[0]
    })
    return vm.runInNewContext(
        `${declarations.join('\n')}\n;({ game, myGame, myScene })`,
        { ref, shallowRef },
    )
}

function deathScene(refs) {
    const renderer = new EventEmitter()
    const object = () => ({
        setOrigin() {},
        setAngle() {},
        destroy() {},
    })
    const scene = {
        renderer,
        tweens: { killTweensOf() {}, add() {} },
        add: {
            rectangle: object,
            text: object,
            container: object,
        },
    }
    refs.game.value = { renderer, scene }
    refs.myScene.value = refs.game.value.scene
    const player = new Player({
        id: 'rebel',
        roleId: '',
        hp: 0,
        hand: { size: 0, cardIds: [] },
        equipments: [],
        delayScrolls: [],
        scene: refs.myScene.value,
    })
    // Mirror Phaser's shader lifecycle and context-sensitive listener removal.
    const pipeline = {
        renderer: player.scene.renderer,
        currentShader: null,
        set1f() {
            this.currentShader.set1f()
        },
        onPreRender() {
            this.set1f()
        },
        boot() {
            this.currentShader = { set1f() {} }
            this.renderer.on('prerender', this.onPreRender, this)
        },
        destroy() {
            this.renderer.off('prerender', this.onPreRender, this)
            this.currentShader = null
        },
    }
    const rectangle = {
        setFillStyle() {},
        setStrokeStyle() {},
        postFX: {
            addGlow() {
                pipeline.boot()
                return {}
            },
            clear() {
                pipeline.destroy()
            },
        },
    }
    player.instance = {
        getAt: () => rectangle,
        add() {},
        setAlpha(alpha) {
            this.alpha = alpha
        },
        postFX: {
            addColorMatrix: () => ({ grayscale() {} }),
            remove() {},
        },
    }
    player.roleText = {
        setText(text) {
            this.text = text
        },
    }
    refs.myGame.value = { seats: [player], scene: refs.myScene.value }
    return { renderer, player: refs.myGame.value.seats[0] }
}

test('deep refs reproduce the destroyed Glow shader error after a rebel dies', () => {
    const { renderer, player } = deathScene({
        game: ref(null),
        myGame: ref(null),
        myScene: ref(null),
    })
    player.startTurn()
    assert.equal(renderer.listenerCount('prerender'), 1)
    player.setRoleId('Rebel')
    player.setHealthStatus('DEATH')
    assert.equal(renderer.listenerCount('prerender'), 1)
    assert.throws(() => renderer.emit('prerender'), /null.*set1f/)
})

test('component refs preserve raw Phaser objects and clear Glow on rebel death', () => {
    const refs = componentRefs()
    const { renderer, player } = deathScene(refs)
    for (const value of [
        refs.game.value,
        refs.myScene.value,
        refs.myGame.value,
        player,
        player.instance,
        renderer,
    ]) assert.equal(isProxy(value), false)

    player.startTurn()
    assert.equal(renderer.listenerCount('prerender'), 1)
    assert.doesNotThrow(() => renderer.emit('prerender'))
    player.setRoleId('Rebel')
    player.setHealthStatus('DEATH')
    assert.equal(player.roleText.text, '反賊')
    assert.equal(player.isDead(), true)
    assert.equal(player.instance.alpha, 0.6)
    assert.ok(player.instanceMap.healthStatus)
    assert.equal(renderer.listenerCount('prerender'), 0)
    for (let frame = 0; frame < 3; frame++) {
        assert.doesNotThrow(() => renderer.emit('prerender'))
    }
    player.setHealthStatus('DEATH')
    assert.equal(renderer.listenerCount('prerender'), 0)
    player.setHealthStatus('ALIVE')
    assert.equal(player.instance.alpha, 1)
    assert.equal(player.instanceMap.healthStatus, undefined)
})

test('component refs still notify replacements without proxying nested instances', () => {
    for (const holder of Object.values(componentRefs())) {
        const replacements = []
        const stop = watch(holder, (value) => replacements.push(value), { flush: 'sync' })
        const instance = { nested: {} }
        holder.value = instance
        assert.equal(holder.value, instance)
        assert.equal(holder.value.nested, instance.nested)
        assert.equal(replacements[0], instance)
        holder.value = null
        assert.equal(replacements[1], null)
        stop()
    }
})

test('「瀕死」標籤不蓋住武將名、身分和裝備', () => {
    const { player } = deathScene({ game: ref(null), myGame: ref(null), myScene: ref(null) })
    let box = null
    player.scene.add.text = (x, y, content, style) => {
        const size = parseInt(style.fontSize)
        const halfWidth = (size * content.length) / 2 + style.padding.x
        const halfHeight = size / 2 + style.padding.y
        box = { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight }
        return { setOrigin() {}, setAlpha() {} }
    }
    player.setHealthStatus('DYING')
    assert.ok(player.instanceMap.healthStatus)
    assert.ok(box.bottom <= 4, '裝備列從 y 4 開始')
    assert.ok(box.top >= -70, '身分徽章到 y -70 為止')
    assert.ok(box.left >= 60, '三個字的武將名到 x 60 為止')
    assert.ok(box.right <= 100, '不超出卡片')
})
