# 前端互動測試

`npm run test:interaction` 會跑 `tests/*.test.cjs`（`node --test`），每個檔案在獨立的 process 執行。

## 新增測試的規則

-   **每個功能／修正的測試放在自己的檔案**：`tests/<feature>.test.cjs`（例：`tests/yiji.test.cjs`）。
    不要再往 `pending-interaction.test.cjs` 檔尾追加。多支 PR 同時在同一個檔尾追加，每 merge 一支、其他就會衝突。
-   共用工具從 harness 取用：

    ```js
    const {
        assert,
        test,
        makePlayer,
        makeGame,
        loadModule,
        flush,
    } = require('./helpers/harness.cjs')
    ```

-   `tests/helpers/harness.cjs` 只在需要**新的共用工具**（例如新的 import stub）時才修改；
    功能專用的 helper 放在各自的測試檔裡。
