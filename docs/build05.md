# 0.5 构建与复测环境

项目从 PATH 调用 cargo、rustc 和系统链接器。使用已安装的工具链即可。下列版本为本次验证环境，其他版本需要单独验证。Windows 上采用 GNU 目标，要求 PATH 中有 64 位 MinGW GCC 和匹配的 Rust 标准库。若通过 rustup 管理，在已有工具链添加缺少的 wasm32-unknown-unknown 目标即可。无需在仓库中安装工具链。

| 环节 | 实测配置 |
| --- | --- |
| 内核 | rustc 1.100.1，cargo 1.100.1，x86_64-pc-windows-gnu 和 wasm32-unknown-unknown，core/Cargo.lock |
| 离线资源 | Python 3.14.3，标准库 |
| MSI | Windows x64，.NET Framework csc 14.8.10001.0，WebView2 SDK 1.0.4402.50，构建脚本核对下载哈希。打包用 Python 3.12.16 的 msilib |
| Android | JDK 21.0.9、Android API 34、Build Tools 34.0.0。设置 JAVA_HOME、ANDROID_SDK_ROOT，构建脚本支持 --r8 指定 R8 |
| 回归 | Node 24.24.0、Playwright 1.62.1、Edge、WebView2 159.0.4402.72、Gerbonara 1.6.3 |

在仓库根目录的 PowerShell 中执行以下命令。若已设置 CARGO_TARGET_DIR，按实际目录替换内核测试命令中的 core/target。

```powershell
rustc -vV
cargo test --manifest-path core/Cargo.toml --locked --offline
cargo build --manifest-path core/Cargo.toml --locked --offline --target wasm32-unknown-unknown --release
python tools/build.py
node tests/engine.mjs core/target/wasm32-unknown-unknown/release/trace_engine.wasm
node tests/engineering.cjs
node tests/desk.cjs
node tests/corpus.cjs ../corpus.json
node tests/mcp.cjs
```

Windows 打包用 `./native/windows/build.ps1 -Python $Python312`，其中 $Python312 为本机具备 msilib 的 Python 可执行文件路径。验证用 `./native/windows/test.ps1`。Android 兼容内核另设输出目录，RUSTFLAGS 为 `-C target-feature=-reference-types,-multivalue -C link-arg=--compress-relocations -C link-arg=--strip-debug`，用相同 cargo build 命令构建，再将产物传给 `python native/android/build.py --work ../android-build --wasm <wasm文件>`。本地签名密钥不随仓库分发，重建的包不会自动拥有原签名。

普通内核 SHA-256 为 `3ff07e32fe1ef10a5ade31250d16db72512708d4f1e1daf6de549ccb35c7056a`。Android 兼容内核为 `c9d34c4272a0ac053ab7ef2d2d6ef8517cf0bd79649431d6e018bd8f26a0fe3f`。内核可核对字节，安装包可能因签名与时间戳不同而变化。

发布文件用 `python tools/inventory.py` 核对本版清单，`python tests/release.py` 复核嵌入资源。核对时统一源码文本换行，二进制及 data 目录按原始字节校验。清单包括程序源码、工程资产、许可与安装包。变更源码后需复核差异才可更新清单。
