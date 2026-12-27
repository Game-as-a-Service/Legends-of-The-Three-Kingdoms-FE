const { assert, fs, path, test, vm, root, makeGame } = require('./helpers/harness.cjs')

const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')

function secondGame() {
    const branch = source.match(/if \(res\.event === 'createGameEvent'\) \{([\s\S]*?)\n                    \} else if/)
    const oldSeats = [{ id: 'Dino', generalId: 'WU003' }]
    const context = {
        res: { data: { seats: [{ id: 'Dino', roleId: 'MINISTER' }] } },
        destroyed: 0,
        seats: { value: oldSeats }, players: { value: oldSeats },
        gameProcess: { value: 'selectGeneralEnd' }, startGameFlag: { value: true },
        chooseGeneralCards: { value: ['WU001', 'WEI001'] },
        round: { value: { currentRoundPlayer: 'Dino' } }, hasPendingAsk: { value: true }, isWaitingForWard: { value: true },
        syncSelectedPlayersFromGameData() {
            context.selected = [...context.seats.value, ...context.players.value].filter((seat) => seat.generalId).map((seat) => seat.id)
        },
    }
    context.myGame = { value: { destroy: () => context.destroyed++ } }
    vm.runInNewContext(`{${branch[1]}\n}`, context)
    return context
}

test('沒有重新整理就開下一局：上一局的畫面、武將和已選名單都清掉', () => {
    const context = secondGame()
    assert.equal(context.destroyed, 1)
    assert.equal(context.myGame.value, null)
    assert.equal(context.chooseGeneralCards.value.length, 0)
    assert.equal(context.selected.length, 0)
    assert.equal(context.gameProcess.value, 'initial')
    assert.equal(context.hasPendingAsk.value, false)
})

test('清掉一局：停止動畫，畫面上每樣東西都真的刪掉，看不見的按鈕不會還點得到', () => {
    const game = makeGame()
    const calls = []
    const list = ['座位', '取消鈕', '手牌'].map((name) => ({ name, destroy() { calls.push(name); list.splice(list.indexOf(this), 1) } }))
    game.scene = {
        tweens: { killAll: () => calls.push('動畫') },
        // 和 Phaser 一樣：removeAll 只從清單移除，不會 destroy
        children: { list, removeAll: () => list.splice(0) },
    }
    game.destroy()
    assert.deepEqual(calls, ['動畫', '座位', '取消鈕', '手牌'])
    assert.equal(list.length, 0)
})

test('選武將失敗：武將會再顯示出來', async () => {
    const start = source.indexOf('const selectGeneral = async'), end = source.indexOf('const chooseGeneralCardsMap')
    const context = {
        gameProcess: { value: 'initial' }, me: { value: { roleId: 'MINISTER' } }, gameId: { value: 'g' }, playerId: { value: 'Dino' },
        monarchChooseGeneral: async () => {}, api: { selectGeneral: async () => { throw new Error('斷線') } },
    }
    vm.runInNewContext(`${source.slice(start, end)}\nthis.selectGeneral = selectGeneral`, context)
    await assert.rejects(context.selectGeneral('WU001'))
    assert.equal(context.gameProcess.value, 'initial')
})
