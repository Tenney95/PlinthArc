# Z-Image-Turbo 试跑

这个试跑覆盖三步。用已有权重生成 `model.json`，核对权重身份，再调用本机 `sd-cli` 出一张图。生成成功后，标准输出提供实际设备、权重摘要、种子和分段耗时。模型库、常驻引擎与 H3 由后续里程碑实现。[底层架构](ARCHITECTURE.md)

## 准备引擎与权重

使用 Rust 1.89 或更高版本。引擎参数按 stable-diffusion.cpp 提交 `52491bd9f1fc15281791723bdff13baab7fd6819` 对照。使用这个提交构建 `sd-cli`，并把其可执行文件的路径交给 PlinthArc。CLI 记录用户提供的引擎版本。[引擎构建说明](https://github.com/leejet/stable-diffusion.cpp/blob/52491bd9f1fc15281791723bdff13baab7fd6819/docs/build.md)

- RTX 4070 Ti 12 GB 和 RTX 4090 24 GB 使用 `-DSD_CUDA=ON -DCMAKE_CUDA_ARCHITECTURES=89`。
- Apple Silicon 使用 `-DSD_METAL=ON`。
- 执行 `sd-cli --list-devices` 查看设备名。下文用 `CUDA0` 举例，Apple Silicon 一般显示 `MTL0`。

首轮对照用三份独立权重，约 5.6 GiB。已有同等组件时，在命令中填入实际文件名和来源。三份文件只需在同一目录树内，路径相对于 `model.json` 的位置，可使用已有 ComfyUI 模型树。

| 角色 | 首轮文件 |
|---|---|
| 扩散模型 | [z_image_turbo-Q3_K.gguf](https://huggingface.co/leejet/Z-Image-Turbo-GGUF/blob/c61c0e422dc8b541b7548cf33a4ef8302b0f8085/z_image_turbo-Q3_K.gguf) |
| 文本编码器 | [Qwen3-4B-Instruct-2507-Q4_K_M.gguf](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf) |
| FLUX VAE | [ae.safetensors](https://huggingface.co/Comfy-Org/Z-Image-Turbo/blob/6fc90a3b1b653e935a0d175e260736de25b84df5/split_files/vae/ae.safetensors) |

## 构建和生成

在 PlinthArc 仓库根目录运行。以下为 Bash / zsh 写法，`ARC_MODEL_ROOT` 可以填现有模型目录，`SD_CLI` 填本机引擎路径。新建时用 `init-model-dir` 创建分类目录。

```sh
cargo build --release --locked
PLINTH=./target/release/plintharc
ARC_MODEL_ROOT=model
SD_CLI=/path/to/sd-cli

"$PLINTH" init-model-dir "$ARC_MODEL_ROOT"
```

将扩散权重、文本编码器和 VAE 放入对应目录后登记模型。沿用已有目录树时，按实际位置填写相对于根目录的三个路径即可。`loras/` 可用于归档 LoRA，当前试跑加载扩散模型、文本编码器和 VAE 三个组件。

```sh
"$PLINTH" prepare "$ARC_MODEL_ROOT" \
  --revision pilot-layout-1 --variant q3-k-q4-k-m \
  --diffusion-model diffusion_models/z_image_turbo-Q3_K.gguf \
  --text-encoder text_encoders/Qwen3-4B-Instruct-2507-Q4_K_M.gguf \
  --vae vae/ae.safetensors \
  --source diffusion_model https://huggingface.co/leejet/Z-Image-Turbo-GGUF/tree/c61c0e422dc8b541b7548cf33a4ef8302b0f8085 Apache-2.0 \
  --source text_encoder https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9 Apache-2.0 \
  --source vae https://huggingface.co/Comfy-Org/Z-Image-Turbo/tree/6fc90a3b1b653e935a0d175e260736de25b84df5 Apache-2.0

"$PLINTH" verify "$ARC_MODEL_ROOT/model.json"

"$PLINTH" generate --manifest "$ARC_MODEL_ROOT/model.json" \
  --engine "$SD_CLI" --backend CUDA0 \
  --prompt 'A red sailboat on a calm lake at dusk, editorial photography' \
  --width 512 --height 512 --steps 8 --seed 42 --output smoke-512.png
```

先让两张 CUDA 卡使用同一组权重，固定 512×512、8 步和种子 42。若 4070 Ti 遇到显存不足，在下一次显式加 `--offload-to-cpu`。记录该模式的耗时，把 4090 的 1024×1024 对照单独记。后端在默认模式下可自动决定权重放置，回执中的 `force_cpu_offload` 记录是否由用户强制指定卸载。

输出使用支持硬链接的本地文件系统和新文件名，例如 APFS、NTFS 或 ext4。原权重在验证及生成期间保持可读且内容稳定。Windows PowerShell 中用 `& .\target\release\plintharc.exe` 调用程序，换行符用反引号，或把每条命令写在一行。

`preflight_ms` 包含组件 SHA-256 和引擎设备检查。`engine_ms` 包含本次进程的装载、采样、解码及生成文件。`total_ms` 计到 PNG 验证并发布。这个版本每次启动新引擎进程，适用于冷进程及重复启动对照。

## 已验证的结果

Apple M3、24 GiB 统一内存，使用 `MTL0` 和上述三份权重。512×512、8 步、种子 42 的单次试跑生成了可完整解码的 PNG，校验与设备检查 15.94 秒，引擎 303.41 秒，端到端 319.36 秒。启动前已枚举设备，系统的 Metal 着色器缓存已预热。RTX 4070 Ti 和 RTX 4090 的同配置实测待完成。

## 从 Arc 界面生成

先按上面的 `prepare` 命令给已有权重生成一次 `model.json`。如果已有该清单，直接在 Arc 设置里选择它所在的模型目录。产物目录可以选在另一块磁盘，须为支持硬链接的已存在目录。输出文件采用按运行 ID 命名的 PNG。

在仓库根目录构建并启动本机网页服务。把引擎路径换成绝对路径。

```sh
pnpm --dir ui install --frozen-lockfile
pnpm --dir ui build
cargo run --release --locked -- serve --engine /absolute/path/to/sd-cli
```

浏览器打开终端给出的 `http://127.0.0.1:47361`，点击左侧工具栏上的设置。在「文件与目录」里，模型目录和产物目录都能手动输入、用「选择」调用系统目录选择器，或用「打开」在文件管理器查看当前路径。选择结果在点击「保存设置」后生效。「推理」页可以填写设备名。

「外观」页可以切换深色、浅色和跟随系统。主题立即生效，并记在当前浏览器或桌面端。

目录操作在运行 Rust 服务的机器上执行。浏览器调用系统目录选择器需要图形桌面会话。Linux 网页用 Zenity 或 KDialog 选择目录，用 `xdg-open` 打开目录。Windows 的网页选择器和打开操作支持本地及外接磁盘。也可直接输入绝对路径。服务进程持有应用数据目录锁，已开启一个服务时直接打开它的地址。

启动 Tauri 桌面开发版时，先结束独立的网页服务。在 `ui` 目录运行以下命令。桌面版可以用系统对话框选择文件夹，浏览器也可打开桌面内置服务的相同地址。[Tauri 开发环境](https://v2.tauri.app/start/prerequisites/)

```sh
PLINTHARC_ENGINE=/absolute/path/to/sd-cli pnpm tauri dev
```

Windows PowerShell 先执行 `$env:PLINTHARC_ENGINE = 'C:\path\to\sd-cli.exe'`，再执行 `pnpm tauri dev`。用于推理的可执行文件由启动者提供，界面显示本机设置的引擎。

画布默认有一组相连的「模型」和「图像生成」节点。选择当前登记的 Z-Image-Turbo，在图像生成节点填写提示词，然后点击「生成图片」。新建的生成节点须先接上模型。可拖动端口连线，也可以依次点击模型输出端口和生成输入端口。拖动节点标题可移动节点。

触控板双指滑动可平移画布，捏合或张开可缩放。鼠标可按住空格或中键拖动画布，按住 ⌘ 或 Ctrl 滚动可在指针位置缩放。右下角小地图支持点击定位、拖动视口和滚轮缩放。点阵按钮可显示或隐藏网格，连线按钮可在曲线、隐藏和直角之间循环。点击百分比可选预设缩放比例，点击扫描框图标可将画布适配到所有节点。

生成完成后，图像生成节点提供结果入口。历史里可以下载 PNG 或将参数复制回画布。节点、位置、连线和各自草稿保存在当前浏览器或桌面 WebView 中。设置和运行记录保存在 PlinthArc 的本机 SQLite 库，权重和 PNG 保存在用户配置的目录。画布使用 GPUCanvas 自动渲染，支持 GPU 的环境优先使用 GPU，其余环境由库回退到 DOM。
