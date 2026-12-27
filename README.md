# Lovory · 爱物集屋

> 为所爱之人、所爱之物、所爱之事，珍藏一间温暖的 3D 记忆小屋。

- **在线体验**：[https://aw.rcc320.com](https://aw.rcc320.com)（支持电脑与手机浏览器，提供**游客 / 评委一键免登体验**）

## 项目简介

**Lovory（爱物集屋）** 是一款围绕赛题 **「我爱你」** 打造的跨端 3D 记忆空间 Web 应用。

这里的「你」拥有最温柔而广泛的含义：可以是爱人、家人、朋友、宠物、挚爱的偶像与虚拟角色，也可以是好好爱着的自己。用户可以将承载记忆的实体物件拍照上传，通过**浏览器端本地 AI 自动抠图**与非破坏性贴纸化/立牌化渲染，100% 保留实物细节，将其摆放在专属的 3D 微缩小屋中，并附上故事、音乐、祝福墙与通关奖励链接，邀请在意的人推门寻宝。

## 核心特性

- **沉浸式 3D 微缩纪念小屋**：基于 Three.js / React Three Fiber，内置多套场景模板与主题氛围（奶油暖阳屋、星光珍藏屋、午夜台灯屋），支持全局视角与第一视角漫游、昼夜切换与黑胶唱片机。
- **非破坏性实体贴纸化管线**：浏览器端 WebGPU/WASM 本地 AI 自动抠图 + 手动涂抹/擦除微调 + 白边贴纸 / 亚克力立牌 / 原图展示，不经生成式 AI 重绘，完整保留实物细节。
- **自由立体布置**：支持平面拖拽、靠墙自动吸附、自动分层防穿模，以及抬高与倾斜调节，家具与爱物均可自由组合。
- **分享寻宝与通关奖励闭环**：房主可为分享链接设置专属通关礼物（仅通过分享链接进屋可见，防剧透），访客免登录推门点击找齐全部爱物后解锁通关信笺、签到留名并生成可保存的专属兑奖凭证。
- **「世界」大厅与互动**：公开分享的小屋汇聚在「世界」大厅，支持分类筛选、搜索、点赞、访客祝福墙与时间胶囊。

## 技术栈

- **前端**：React + TypeScript + Vite + Tailwind CSS + Framer Motion + Three.js (`@react-three/fiber`, `@react-three/drei`)
- **端侧 AI 抠图与图像处理**：`@imgly/background-removal` (ONNX Runtime Web) + HTML5 Canvas 贴纸化与 WebP 压缩
- **3D 资产管线**：Blender → `.glb` → Three.js
- **后端与云服务**：Node.js (TypeScript / Express) + SQLite + 阿里云 OSS（私有 Bucket 预签名直传/加速下载）+ 阿里云短信验证码

## 目录结构

```text
lovory/
├── frontend/     # React + Three.js 3D 网页端应用
├── backend/      # Node.js + SQLite 后端 API 与云存储/短信集成
├── assets/       # Blender 源文件与导出 .glb 模型资产
└── scripts/      # 本地构建与服务器部署脚本
```

## 本地运行

```bash
# 1. 启动后端（复制 backend/.env.example 为 backend/.env 并按需填写）
cd backend && npm install && npm run dev

# 2. 启动前端
cd frontend && npm install && npm run dev
```
