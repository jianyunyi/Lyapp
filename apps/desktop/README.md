# 行迹桌面工作台

桌面界面是 Vite/React 应用。请从仓库根目录启动开发服务器：

```powershell
pnpm dev:desktop
```

然后访问 <http://127.0.0.1:1420>。

不要直接双击 `index.html`。`file://` 页面无法加载 Vite 的 TypeScript 模块，浏览器会报 CORS 或 `ERR_FILE_NOT_FOUND`。
