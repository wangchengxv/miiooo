帮我把Vidu模型接入到：：：# Vidu 系列模型接入

## 概览

OneLinkAI 提供 Vidu 平台兼容接口，用于在 OneLinkAI 网关下调用 Vidu 相关能力。整体目标是尽可能兼容 Vidu 官方协议，方便已经接入 Vidu 官方接口的业务快速迁移或并行接入。

当前这组兼容接口的基本原则如下：


- 请求参数尽可能对标 Vidu 官方接口。
- 路径在官方接口基础上统一增加 `/vidu` 前缀。
- 创建类接口通常返回 `task_id`。
- 任务创建成功后，建议通过查询生成物接口获取结果。
- 具体兼容差异请以各接口文档中的请求示例、响应示例和字段定义为准。

## 接入规则

### 鉴权方式

调用 OneLinkAI 的 Vidu 平台兼容接口时，统一使用 Bearer Token 鉴权：

```http
Authorization: Bearer <ApiKey>
```

### 路径规则

在 OneLinkAI 中，Vidu 兼容接口统一挂载在 `/vidu` 前缀下。

示例：

- 官方路径：`/ent/v2/text2video`
- OneLinkAI 路径：`/vidu/ent/v2/text2video`

也就是说，如果你已经接入过 Vidu 官方接口，通常只需要：

1. 将请求地址替换为 OneLinkAI 对应兼容地址。
2. 将鉴权方式替换为 OneLinkAI 的 `Authorization: Bearer <ApiKey>`。
3. 保持原有请求体结构不变后进行联调。

### 通用调用方式

- 创建类接口通常返回任务标识 `task_id`。
- 创建成功后，建议优先使用查询生成物接口轮询结果。
- 如果创建接口直接返回错误，请优先检查请求参数、鉴权信息和上游返回报错。
- 如果任务创建成功但迟迟未完成，建议通过查询接口确认任务状态和结果。

## 能力清单

以下内容用于快速说明 OneLinkAI 对 Vidu 能力的当前支持范围。实际调用时请以当前目录下的接口文档为准。

### 创建视频任务

| 能力名称 | 是否支持 | 参考文档 |
| --- | --- | --- |
| [参考生视频](#参考生视频) | ✔️ |  |
| [文生视频](#文生视频) | ✔️ |  |
| [图生视频](#图生视频) | ✔️ |  |
| [首尾帧生视频](#首尾帧生视频) | ✔️ |  |
| [智能多帧](#智能多帧) | ✔️ |  |
| 场景特效模板 | ❌ |  |
| 模板成片 | ❌ |  |

### 创建图像任务

| 能力名称 | 是否支持 | 参考文档 |
| --- | --- | --- |
| [图片生成](#图片生成) | ✔️ |  |

### 创建音频任务

| 能力名称 | 是否支持 | 参考文档 |
| --- | --- | --- |
| 文生音频 | ❌ |  |
| 可控文生音效 | ❌ |  |
| 语音合成 | ❌ |  |
| 声音复刻 | ❌ |  |

### 创建其他任务

| 能力名称 | 是否支持 | 参考文档 |
| --- | --- | --- |
| 动作同步 | ❌ |  |
| 视频延长 | ❌ |  |
| 对口型 | ❌ |  |
| 数字人 | ❌ |  |
| 推荐提示词接口 | ❌ |  |
| 智能超清-尊享 | ❌ |  |

### 解决方案类能力

| 能力名称 | 是否支持 | 参考文档 |
| --- | --- | --- |
| 一键生成通用成片 | ❌ |  |
| 一键生成电商成片 | ❌ |  |
| 一键生成 Ai-Mv | ❌ |  |
| 一键生成视频复刻 | ❌ |  |

### 任务管理

| 能力名称 | 是否支持 | 参考文档 |
| --- | --- | --- |
| [查询生成物接口](#查询生成物接口) | ✔️ |  |
| 查询列表接口 | ❌ |  |
| 取消任务接口 | ❌ |  |
| 查询积分接口 | ❌ |  |
| 回调签名算法 | ❌ |  |
| 错误码清单 | ❌ |  |

## 接口详情

以下请求示例统一以 `https://api.onelinkai.cloud` 作为示例网关地址，实际调用时请替换为你的真实接入地址和有效的 `ApiKey`。

### 创建视频任务

#### 参考生视频

- 官方请求路径：`/ent/v2/reference2video`
- OneLinkAI 路径：`/vidu/ent/v2/reference2video`
- 参考文档：https://platform.vidu.cn/docs/reference-to-video
- 请求参数：整体对标 Vidu 官方文档
- 响应参数：通常返回 `task_id`

```bash
curl --location --request POST 'https://api.onelinkai.cloud/vidu/ent/v2/reference2video' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer <ApiKey>' \
  --data-raw '{
    "model": "viduq3-mix",
    "subjects": [
      {
        "name": "1",
        "images": [
          "https://prod-ss-images.s3.cn-northwest-1.amazonaws.com.cn/vidu-maas/template/reference2video-2.png"
        ]
      },
      {
        "name": "2",
        "images": [
          "https://prod-ss-images.s3.cn-northwest-1.amazonaws.com.cn/vidu-maas/template/reference2video-3.png"
        ]
      }
    ],
    "prompt": "[@1] 和 [@2] 在一起吃火锅。",
    "duration": 8
  }'
```

#### 文生视频

- 官方请求路径：`/ent/v2/text2video`
- OneLinkAI 路径：`/vidu/ent/v2/text2video`
- 参考文档：
- 请求参数：整体对标 Vidu 官方文档
- 响应参数：通常返回 `task_id`

```bash
curl --location --request POST '' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer <ApiKey>' \
  --data-raw '{
    "model": "viduq3-pro",
    "prompt": "蓝天白云，骏马奔腾，猎豹追逐"
  }'
```

#### 图生视频

- 官方请求路径：`/ent/v2/img2video`
- OneLinkAI 路径：`/vidu/ent/v2/img2video`
- 参考文档：
- 请求参数：整体对标 Vidu 官方文档
- 响应参数：通常返回 `task_id`

```bash
curl --location --request POST 'https://api.onelinkai.cloud/vidu/ent/v2/img2video' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer <ApiKey>' \
  --data-raw '{
    "model": "viduq3-pro",
    "images": [
      "https://prod-ss-images.s3.cn-northwest-1.amazonaws.com.cn/vidu-maas/template/image2video.png"
    ]
  }'
```

#### 首尾帧生视频

- 官方请求路径：`/ent/v2/start-end2video`
- OneLinkAI 路径：`/vidu/ent/v2/start-end2video`
- 参考文档：
- 请求参数：整体对标 Vidu 官方文档
- 响应参数：通常返回 `task_id`

```bash
curl --location --request POST '' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer <ApiKey>' \
  --data-raw '{
    "model": "viduq3-pro",
    "images": [
      "",
      ""
    ],
    "prompt": "The camera zooms in on the bird, which then flies to the right. With its flight being smooth and natural, the bird soars in the sky. with a red light effect following and surrounding it from behind."
  }'
```

#### 智能多帧

- 官方请求路径：`/ent/v2/multiframe`
- OneLinkAI 路径：`/vidu/ent/v2/multiframe`
- 参考文档：
- 请求参数：整体对标 Vidu 官方文档
- 响应参数：通常返回 `task_id`

```bash
curl --location --request POST 'https://api.onelinkai.cloud/vidu/ent/v2/multiframe' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer <ApiKey>' \
  --data-raw '{
    "model": "viduq2-turbo",
    "start_image": "https://image01.vidu.zone/vidu-maas/scene-template/Template_material/Funny/Funny/huanfa_upload.jpeg",
    "image_settings": [
      {
        "prompt": "飞起来",
        "key_image": "https://image01.vidu.zone/vidu-maas/scene-template/Template_material/Festival/Festival/jubeiqingzhu_upload.png",
        "duration": 5
      },
      {
        "prompt": "后空翻",
        "key_image": "https://image01.vidu.zone/vidu-maas/scene-template/Template_material/Templat_Substitute_home/dynamic/kuangxaio_uplaod.webp",
        "duration": 5
      }
    ],
    "resolution": "720p"
  }'
```

### 创建图像任务

#### 图片生成

- 官方请求路径：`/ent/v2/reference2image`
- OneLinkAI 路径：`/vidu/ent/v2/reference2image`
- 参考文档：
- 请求参数：整体对标 Vidu 官方文档
- 响应参数：通常返回 `task_id`

```bash
curl --location --request POST '' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer <ApiKey>' \
  --data-raw '{
    "model": "viduq2",
    "prompt": "生成一个打游戏的画面"
  }'
```

### 任务管理

#### 查询生成物接口

- 官方请求路径：`/ent/v2/tasks/{id}/creations`
- OneLinkAI 路径：`/vidu/ent/v2/tasks/{id}/creations`
- 参考文档：https://platform.vidu.cn/docs/search-task-api
- 请求参数：整体对标 Vidu 官方文档
- 响应参数：整体对标 Vidu 官方文档

```bash
curl --location --request GET 'https://api.onelinkai.cloud/vidu/ent/v2/tasks/<task_id>/creations' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer <ApiKey>'
```

## 使用建议

- 如果你已经接入过 Vidu 官方接口，推荐优先复用原有请求体结构和参数封装。
- 接入时先联调一个创建类接口，确认能成功返回 `task_id`。
- 再联调查询生成物接口，确认任务状态和结果解析正常。
- 具体字段定义、示例参数、返回结构和边界行为，请以对应接口文档为准。
- 如后续新增兼容能力或补齐更多接口，本文档会同步更新。