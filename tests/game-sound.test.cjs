const { assert, fs, path, test, vm, root, loadModule } = require('./helpers/harness.cjs')
const ts = require('typescript')
const { ref, watch, shallowRef, effectScope } = require('vue')
const { parse, compileTemplate } = require('@vue/compiler-sfc')

const { useGameSound } = loadModule('composables/useGameSound.ts', {
    vue: { ref, watch },
})
const sceneSource = fs.readFileSync(path.join(root, 'src/classes/BattleScene.ts'), 'utf8')
const sceneExports = {}
vm.runInNewContext(
    ts.transpileModule(sceneSource, {
        compilerOptions: {
            target: ts.ScriptTarget.ES2020,
            module: ts.ModuleKind.CommonJS,
        },
    }).outputText,
    { exports: sceneExports, Phaser: { Scene: class {} }, console: { log() {} } },
)
const BattleScene = sceneExports.default

function makeScene() {
    const scene = new BattleScene()
    scene.sound = {
        mute: false,
        playing: false,
        stopCount: 0,
        setMute(muted) { this.mute = muted },
        stopAll() { this.playing = false; this.stopCount++ },
    }
    scene.create()
    return scene
}

test('scene starts muted and disabling sound immediately stops active effects', () => {
    const scene = makeScene()
    assert.equal(scene.audioMute, true)
    assert.equal(scene.sound.mute, true)
    scene.setAudioMuted(false)
    assert.equal(scene.audioMute, false)
    assert.equal(scene.sound.mute, false)
    scene.sound.playing = true
    scene.setAudioMuted(true)
    assert.equal(scene.sound.playing, false)
    assert.equal(scene.sound.mute, true)
    assert.equal(scene.audioMute, true)
})

test('switch synchronizes before scene readiness, on toggles, and on scene replacement', () => {
    const scope = effectScope()
    try {
        scope.run(() => {
            const scene = shallowRef(null)
            const { audioMuted, toggleSound } = useGameSound(scene)
            assert.equal(audioMuted.value, true)
            toggleSound()
            assert.equal(audioMuted.value, false)
            scene.value = makeScene()
            assert.equal(scene.value.audioMute, false)
            assert.equal(scene.value.sound.mute, false)
            scene.value.sound.playing = true
            toggleSound()
            assert.equal(audioMuted.value, true)
            assert.equal(scene.value.audioMute, true)
            assert.equal(scene.value.sound.playing, false)
            toggleSound()
            const replacement = makeScene()
            scene.value = replacement
            assert.equal(replacement.audioMute, false)
            assert.equal(replacement.sound.mute, false)
            scene.value = null
            assert.doesNotThrow(toggleSound)
        })
    } finally {
        scope.stop()
    }
})

test('a new page session defaults to muted', () => {
    const scope = effectScope()
    try {
        scope.run(() => {
            const scene = shallowRef(makeScene())
            const { audioMuted } = useGameSound(scene)
            assert.equal(audioMuted.value, true)
            assert.equal(scene.value.sound.mute, true)
        })
    } finally {
        scope.stop()
    }
})

test('card playback respects the scene mute flag without affecting animations', () => {
    const Card = loadModule('src/classes/Card.ts').default
    const scene = makeScene()
    let plays = 0
    let animations = 0
    scene.tweens = { add() { animations++ } }
    const card = Object.create(Card.prototype)
    Object.assign(card, {
        scene,
        instance: {},
        audio: { play() { plays++ } },
        arrangeCards() {},
    })
    card.playCard()
    assert.equal(plays, 0)
    scene.setAudioMuted(false)
    card.playCard()
    assert.equal(plays, 1)
    scene.setAudioMuted(true)
    card.playCard()
    assert.equal(plays, 1)
    assert.equal(animations, 3)
})

test('sound switch renders accessible state and is outside lobby/demo conditions', () => {
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    const { descriptor } = parse(source)
    const result = compileTemplate({
        source: descriptor.template.content,
        filename: 'PhaserGame.vue',
        id: 'game-sound-test',
    })
    assert.deepEqual(result.errors, [])
    assert.match(descriptor.template.content, /role="switch"/)
    assert.match(descriptor.template.content, /:aria-checked="!audioMuted"/)
    assert.match(descriptor.template.content, /aria-label="遊戲音效"/)
    assert.match(descriptor.template.content, /@click="toggleSound"/)
    assert.ok(
        descriptor.template.content.indexOf('role="switch"') <
        descriptor.template.content.indexOf('v-if="!demo"'),
    )
})
