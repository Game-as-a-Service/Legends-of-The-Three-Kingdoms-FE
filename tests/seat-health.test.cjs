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

const { resolveHealthStatus, resolveRoleId } = loadModule('src/utils/seatHealth.ts')

test('座位存活狀態：後端有 healthStatus 時以它為準（hp 0 也分得出瀕死與陣亡）', () => {
    assert.equal(resolveHealthStatus({ id: 'b', hp: 0, healthStatus: 'DEATH' }), 'DEATH')
    assert.equal(resolveHealthStatus({ id: 'b', hp: 0, healthStatus: 'DYING' }), 'DYING')
    assert.equal(resolveHealthStatus({ id: 'b', hp: 3, healthStatus: 'ALIVE' }), 'ALIVE')
    // healthStatus 說 DYING，即使 dyingPlayer 已清空也不推成陣亡
    assert.equal(
        resolveHealthStatus({ id: 'b', hp: 0, healthStatus: 'DYING' }, { dyingPlayer: '' }),
        'DYING',
    )
})

test('座位存活狀態：舊版後端沒有 healthStatus 時用 hp / dyingPlayer / gamePhase 推斷', () => {
    assert.equal(resolveHealthStatus({ id: 'b', hp: 2 }), 'ALIVE')
    assert.equal(resolveHealthStatus({ id: 'b', hp: 0 }, { dyingPlayer: 'b' }), 'DYING')
    assert.equal(
        resolveHealthStatus({ id: 'b', hp: 0 }, { dyingPlayer: 'b', gamePhase: 'GeneralDying' }),
        'DYING',
    )
    // 別人在求桃，hp 0 的這位是早就死掉的
    assert.equal(
        resolveHealthStatus({ id: 'b', hp: 0 }, { dyingPlayer: 'c', gamePhase: 'GeneralDying' }),
        'DEATH',
    )
    assert.equal(resolveHealthStatus({ id: 'b', hp: 0 }, { gamePhase: 'GeneralDying' }), 'DYING')
    assert.equal(
        resolveHealthStatus({ id: 'b', hp: 0 }, { dyingPlayer: '', gamePhase: 'Normal' }),
        'DEATH',
    )
    assert.equal(resolveHealthStatus({ id: 'b', hp: -1 }), 'DEATH')
})

test('座位存活狀態：收過 SettlementEvent 的玩家一律陣亡（陣亡當下 dyingPlayer 可能仍是死者）', () => {
    const context = { dyingPlayer: 'b', gamePhase: 'GeneralDying', settledPlayerIds: ['b'] }
    assert.equal(resolveHealthStatus({ id: 'b', hp: 0 }, context), 'DEATH')
    assert.equal(resolveHealthStatus({ id: 'b', hp: 0, healthStatus: 'DYING' }, context), 'DEATH')
    assert.equal(resolveHealthStatus({ id: 'c', hp: 0 }, { ...context, dyingPlayer: 'c' }), 'DYING')
})

test('身分：被遮蔽時用 SettlementEvent 公開的身分補上，不會蓋掉已知身分', () => {
    assert.equal(resolveRoleId('', 'Minister'), 'Minister')
    assert.equal(resolveRoleId(undefined, 'Rebel'), 'Rebel')
    assert.equal(resolveRoleId('Traitor', undefined), 'Traitor')
    assert.equal(resolveRoleId('Monarch', 'Rebel'), 'Monarch')
    assert.equal(resolveRoleId('', undefined), '')
    assert.equal(resolveRoleId('', 'unknown'), '')
})

function makeSeatGame() {
    const text = { setOrigin() {} }
    const container = { setPosition() {}, setAlpha() {} }
    return new Game(
        {
            seats: [
                { id: 'b', roleId: '', hp: 0, hand: { size: 0, cardIds: [] }, equipments: [] },
                { id: 'c', roleId: '', hp: 4, hand: { size: 4, cardIds: [] }, equipments: [] },
            ],
            me: { id: 'me', roleId: 'Monarch', hp: 4, hand: { size: 0, cardIds: [] } },
            round: { dyingPlayer: 'b' },
            gamePhase: 'GeneralDying',
        },
        { add: { text: () => text, container: () => container } },
        {},
    )
}

test('SettlementEvent：舊版後端也會把死者標陣亡並亮出身分，之後的座位資料不會把他改回瀕死', async () => {
    const game = makeSeatGame()
    const b = game.seats.find((p) => p.id === 'b')
    assert.equal(b.healthStatus, 'DYING')

    await game.eventHandler({ event: 'SettlementEvent', data: { playerId: 'b', role: 'Rebel' } })
    assert.equal(b.healthStatus, 'DEATH')
    assert.equal(b.roleId, 'Rebel')

    // 同一批的座位資料 dyingPlayer 還是 b、roleId 仍被遮蔽
    game.updatePlayerData = () => {}
    game.updateGameData({
        seats: [
            { id: 'b', roleId: '', hp: 0 },
            { id: 'c', roleId: '', hp: 4 },
        ],
        round: { dyingPlayer: 'b' },
        gamePhase: 'GeneralDying',
    })
    assert.equal(b.healthStatus, 'DEATH')
    assert.equal(b.roleId, 'Rebel')
    assert.equal(game.seats.find((p) => p.id === 'c').healthStatus, 'ALIVE')
})

test('座位資料帶 healthStatus：陣亡座位與自己都會更新狀態與公開身分', () => {
    const game = makeSeatGame()
    game.updatePlayerData = () => {}
    game.updateGameData({
        seats: [
            { id: 'b', roleId: 'Minister', hp: 0, healthStatus: 'DEATH' },
            { id: 'c', roleId: '', hp: 4, healthStatus: 'ALIVE' },
            { id: 'me', roleId: 'Monarch', hp: 0, healthStatus: 'DYING' },
        ],
        round: { dyingPlayer: 'me' },
        gamePhase: 'GeneralDying',
    })
    assert.equal(game.seats.find((p) => p.id === 'b').healthStatus, 'DEATH')
    assert.equal(game.seats.find((p) => p.id === 'b').roleId, 'Minister')
    assert.equal(game.me.healthStatus, 'DYING')
})

test('陣亡角色點了不會被選為目標', () => {
    const game = makeSeatGame()
    const b = game.seats.find((p) => p.id === 'b')
    b.setHealthStatus('DEATH')
    let picked = false
    game.me.playerPick = true
    game.me.handlePlayerPickClick = () => {
        picked = true
    }
    game.handleClickPlayer(b)
    assert.equal(picked, false)
    game.handleClickPlayer(game.seats.find((p) => p.id === 'c'))
    assert.equal(picked, true)
})
