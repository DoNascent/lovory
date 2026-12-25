# Lovory 3D 资产目录（Blender → GLB）

本目录用于存放 Blender 工程文件（`.blend`）以及导出给前端 Three.js 使用的压缩 `.glb` 模型资产。

## 导出规范
- 格式：`glTF Binary (.glb)`，开启 Draco / Meshopt 压缩
- 目标体积：单房间场景控制在 `1~3 MB` 内，确保移动端秒开
- 输出路径：导出后放置到 `frontend/public/models/` 目录，在 `RoomData.customGlbUrl` 中指定路径（如 `/models/cream-room.glb`）即可无缝替换程序化 3D 房间。
