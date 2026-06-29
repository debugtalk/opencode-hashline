# npm 发布说明

## 包名

公网 [npmjs.com](https://www.npmjs.com/) 上 **`opencode-hashline` 已被他人占用**（非本仓库）。本仓库发布为：

**`@debugtalk/opencode-hashline`**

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

```bash
npm install @debugtalk/opencode-hashline --save-dev
```

```json
{ "plugin": ["@debugtalk/opencode-hashline"] }
```