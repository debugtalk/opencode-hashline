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

重启 OpenCode 后，使用 `read` 工具读取文件，输出首行应包含 `[path/file.ts#XXXX]` 格式的内容哈希 tag，即表示 hashline 已生效。