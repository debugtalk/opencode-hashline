# npm 发布说明

## 包名

本仓库在 [npmjs.com](https://www.npmjs.com/) 上发布为：**`@debugtalk/opencode-hashline`**

`package.json` 中已设置：

```json
"publishConfig": {
  "access": "public",
  "registry": "https://registry.npmjs.org"
}
```

本地若默认 registry 为内网（如 `bnpm`），发布时必须显式指定公网 registry（见下方命令）。

## 发布前

```bash
npm run check && bun test tests/
npm pack --dry-run
```

## 发布

```bash
npm publish --registry https://registry.npmjs.org
# 若开启 2FA：
npm publish --registry https://registry.npmjs.org --otp=XXXXXX
```

## 用户安装

通过 `opencode plugin` 命令一键安装（会自动下载插件包并写入配置）：

```bash
opencode plugin @debugtalk/opencode-hashline
```

安装后**重启 OpenCode** 即可生效。

### 安装做了什么

1. 插件包下载到 `~/.cache/opencode/packages/@debugtalk/opencode-hashline/`
2. 插件声明写入 `opencode.json`（项目级 `.opencode/opencode.json` 或全局 `~/.config/opencode/opencode.json`）：
   ```json
   { "plugin": ["@debugtalk/opencode-hashline"] }
   ```

### 手动安装（不推荐）

如果无法使用 `opencode plugin`，也可手动操作：

```bash
npm install @debugtalk/opencode-hashline --save-dev
```

然后在 `opencode.json` 中手动添加：

```json
{ "plugin": ["@debugtalk/opencode-hashline"] }
```

### 验证安装

重启 OpenCode 后，有以下几种方法确认插件已生效：

**方法一：查看日志（最可靠）**

```bash
grep "opencode-hashline" ~/.local/share/opencode/log/opencode.log
```

- 看到 `Plugin loaded` → 加载成功
- 看到 `failed to load plugin` 错误 → 加载失败，检查插件版本
- 无任何输出 → 插件未被安装或配置

**方法二：观察编辑行为变化**

在 OpenCode 会话中，让 AI 读取一个文件并修改其中一行。如果插件生效，AI 会使用 `[path#TAG] SWAP N.=M:` 格式进行编辑，而非传统的 `oldString → newString` 精确字符串匹配。

**方法三：检查全局配置**

确认 `~/.config/opencode/opencode.json`（或项目 `.opencode/opencode.json`）中包含：

```json
{ "plugin": ["@debugtalk/opencode-hashline"] }
```

> **说明**：hashline 的 `[path#TAG]` 标记注入到发给 LLM 的工具输出中，用于确保编辑基于最新文件快照。用户界面不会直接展示 TAG，AI 会自动使用它构造编辑指令。