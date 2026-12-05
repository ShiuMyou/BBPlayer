# Fork 工作区说明

本目录就是完整的工作区**和**项目根：仓库、构建配置、签名材料、产物、脚本全部在
`BBPlayer/` 之内，不存在需要修改同级目录才能推进的情况。

## 目录

```
BBPlayer/                 ← 工作区根 = 仓库根（分支 fork/arm64-build）
├── apps/ packages/ ...    上游源码（业务代码与上游 dev 一致）
├── .github/workflows/     含 fork 专用构建流 android-build.yml
├── .fork/                 本地材料，已在 .gitignore 中（不入库）
│   ├── secrets/           fork-release.p12 / credentials.json（签名私钥，勿外传）
│   ├── artifacts/         已构建的 APK、SHA256SUMS、build-info
│   ├── docs/FORK-BUILD.md 构建与校验完整说明
│   ├── tools/poll-run.sh  轮询 Actions 运行状态
│   └── artifacts/         只保留当前有效的产物
├── FORK.md                ← 本文件
└── .gitignore
```

## 远端

| remote | 地址 | 用途 |
| --- | --- | --- |
| `origin` | https://github.com/bbplayer-app/BBPlayer | 上游，仅用于同步 `dev` |
| `fork` | https://github.com/ShiuMyou/BBPlayer | 自己的 fork，构建分支在此 |

> 换个工作区时远端名可能相反（`origin` 指向自己的 fork）。以 `git remote -v`
> 为准，下面命令里的 `origin` / `fork` 按实际名字替换即可。

## 迁移注意

- 签名密钥只在 GitHub Actions secrets 里：`FORK_KEYSTORE_BASE64`、
  `FORK_KEYSTORE_PASSWORD`、`FORK_KEY_ALIAS`、`FORK_KEY_PASSWORD`。secret
  的值无法读回，**不要删除 GitHub 仓库或重建 fork**，否则已安装的 fork 版
  会因签名不一致而无法覆盖升级。
- 构建分支始终从上游 `dev` 重建后重放定制提交，业务代码不掺入 fork 改动。

## 常用命令（全部在项目根执行）

```bash
git checkout fork/arm64-build
gh workflow run android-build.yml -R ShiuMyou/BBPlayer --ref fork/arm64-build
.fork/tools/poll-run.sh <run-id>
git fetch origin dev && git merge origin/dev   # 同步上游
```

详细构建说明见 `.fork/docs/FORK-BUILD.md`。
