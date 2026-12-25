# Lovory · 爱物集屋

> 为所爱之人、所爱之物、所爱之事，珍藏一间温暖的立体小屋。

## 项目简介

**Lovory（爱物集屋）** 是一款围绕赛题 **「我爱你」** 打造的跨端 3D 记忆空间 Web 应用（适配桌面端与移动端，并支持打包 Android APK）。

这里的「你」拥有最温柔而广泛的含义：可以是爱人、家人、宠物、挚爱的偶像，也可以是好好爱着的自己。用户可以将承载记忆的实体物件拍照上传，通过自动抠图与非破坏性贴纸化/立牌化渲染，保留物件 100% 的真实样貌，将其摆放在专属的 3D 微缩小屋中，并附上文字、日期与语音记忆卡片，支持创建多个主题房间并一键公开分享。

## 核心特性

- **3D 微缩纪念小屋**：基于 Three.js / React Three Fiber，支持兼容 Blender 导出的高精度 `.glb` 房间模型与多主题换肤。
- **非破坏性实体贴纸化管线**：浏览器端 AI 自动抠图 + 白边模切描边 / 亚克力立牌 / 和纸胶带墙贴 / 自然投影，不经生成式 AI 重绘，完整保留实物细节。
- **物件记忆卡片**：点击房间中的每一件贴纸或立牌，查看背后的故事、日期与语音留言。
- **多房间与公开分享**：支持创建多间不同主题的「爱物集屋」，一键公开链接让朋友随时漫游。

## 技术栈

- **前端**：React + TypeScript + Vite + Tailwind CSS + Framer Motion + Three.js (`@react-three/fiber`, `@react-three/drei`)
- **3D 资产管线**：Blender → `.glb` → Three.js
- **图像处理**：`@imgly/background-removal` + HTML5 Canvas 贴纸化与 WebP 压缩
- **后端（规划中）**：Node.js (TypeScript) + SQLite/MySQL + OSS 对象存储 + 手机号账号体系

## 目录结构

```text
lovory/
├── frontend/     # React + Three.js 3D 网页端应用
├── backend/      # Node.js 后端 API（即将接入）
├── assets/       # Blender 源文件与导出 .glb 模型资产
└── scripts/      # 构建与服务器部署脚本
```
