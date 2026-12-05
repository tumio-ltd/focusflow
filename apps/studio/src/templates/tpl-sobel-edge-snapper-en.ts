import type { FocusFlowDSL } from '@focusflow/dsl';

export const sobelEdgeSnapperEnTemplate: FocusFlowDSL = {
  "$schema": "https://focusflow.io/schema/v1.json",
  "meta": {
    "title": "Sobel Edge Snapper Computer Vision Architecture",
    "viewport": {
      "width": 2560,
      "height": 1560,
      "aspectRatio": "16:10"
    },
    "theme": {
      "mode": "dark",
      "accent": "#38bdf8"
    },
    "controls": {
      "showHUDButton": true,
      "autoplay": false,
      "interval": 4500,
      "showControls": true
    }
  },
  "asset": {
    "url": "/templates/sobel-edge-snapper-architecture-en.svg",
    "urlI18n": {
      "zh": "/templates/sobel-edge-snapper-architecture.svg",
      "en": "/templates/sobel-edge-snapper-architecture-en.svg"
    }
  },
  "audio": {
    "tracks": [
      {
        "id": "track-narration-en",
        "name": "English Architectural Narration (Samantha)",
        "url": "/audio/sobel-narration-en.mp3",
        "durationMs": 350800,
        "volume": 1,
        "muted": false,
        "isOfflineTTS": false,
        "type": "voiceover",
        "markers": [
          {
            "id": "marker-scene-0",
            "timeMs": 0,
            "label": "00 Panoramic Architecture Grand Opening",
            "sceneIndex": 0
          },
          {
            "id": "marker-scene-1",
            "timeMs": 49400,
            "label": "01 4-Layer Parallel Pipeline & Particle Flow",
            "sceneIndex": 1
          },
          {
            "id": "marker-scene-2",
            "timeMs": 87100,
            "label": "02 Layer 1: Zero-Copy Pixel Ingestion & Ring Pool",
            "sceneIndex": 2
          },
          {
            "id": "marker-scene-3",
            "timeMs": 129700,
            "label": "03 Layer 2: Separable Dual-Kernel Sobel Convolution",
            "sceneIndex": 3
          },
          {
            "id": "marker-scene-4",
            "timeMs": 166100,
            "label": "04 Fast Path: 64x64 Flat Tile Zero-Variance Bypass",
            "sceneIndex": 4
          },
          {
            "id": "marker-scene-5",
            "timeMs": 208000,
            "label": "05 Anisotropic Closing: Multi-Line Text Void Bridging",
            "sceneIndex": 5
          },
          {
            "id": "marker-scene-6",
            "timeMs": 239400,
            "label": "06 Layer 3: Subpixel Tracing & Quadratic Fitting",
            "sceneIndex": 6
          },
          {
            "id": "marker-scene-7",
            "timeMs": 276400,
            "label": "07 Layer 4: Deterministic SnappedBox Contract",
            "sceneIndex": 7
          },
          {
            "id": "marker-scene-8",
            "timeMs": 306900,
            "label": "08 Real-Time Hardware Benchmarks: 20/20 PASS",
            "sceneIndex": 8
          }
        ]
      }
    ]
  },
  "elements": {
    "boxes": [
      {
        "id": "box-header",
        "type": "rect",
        "x": 48,
        "y": 36,
        "width": 2464,
        "height": 108,
        "rx": 14,
        "style": {
          "stroke": "#06b6d4",
          "strokeWidth": 2,
          "glow": true
        }
      },
      {
        "id": "box-cockpit",
        "type": "rect",
        "x": 1668,
        "y": 56,
        "width": 808,
        "height": 68,
        "rx": 10,
        "style": {
          "stroke": "#38bdf8",
          "strokeWidth": 2,
          "glow": true
        }
      },
      {
        "id": "box-layer-1",
        "type": "rect",
        "x": 48,
        "y": 168,
        "width": 400,
        "height": 1340,
        "rx": 14,
        "style": {
          "stroke": "#06b6d4",
          "strokeWidth": 2,
          "glow": true
        }
      },
      {
        "id": "box-l1-c1",
        "type": "rect",
        "x": 68,
        "y": 252,
        "width": 360,
        "height": 236,
        "rx": 10,
        "style": {
          "stroke": "#06b6d4",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l1-c2",
        "type": "rect",
        "x": 68,
        "y": 504,
        "width": 360,
        "height": 210,
        "rx": 10,
        "style": {
          "stroke": "#06b6d4",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l1-c3",
        "type": "rect",
        "x": 68,
        "y": 730,
        "width": 360,
        "height": 236,
        "rx": 10,
        "style": {
          "stroke": "#06b6d4",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l1-c4",
        "type": "rect",
        "x": 68,
        "y": 982,
        "width": 360,
        "height": 496,
        "rx": 10,
        "style": {
          "stroke": "#06b6d4",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-layer-2",
        "type": "rect",
        "x": 508,
        "y": 168,
        "width": 780,
        "height": 1340,
        "rx": 14,
        "style": {
          "stroke": "#38bdf8",
          "strokeWidth": 2,
          "glow": true
        }
      },
      {
        "id": "box-l2-c1",
        "type": "rect",
        "x": 532,
        "y": 252,
        "width": 732,
        "height": 276,
        "rx": 10,
        "style": {
          "stroke": "#38bdf8",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l2-c2",
        "type": "rect",
        "x": 532,
        "y": 548,
        "width": 732,
        "height": 236,
        "rx": 10,
        "style": {
          "stroke": "#38bdf8",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l2-c3",
        "type": "rect",
        "x": 532,
        "y": 804,
        "width": 732,
        "height": 316,
        "rx": 10,
        "style": {
          "stroke": "#38bdf8",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l2-fastpath",
        "type": "rect",
        "x": 892,
        "y": 872,
        "width": 350,
        "height": 216,
        "rx": 10,
        "style": {
          "stroke": "#34d399",
          "strokeWidth": 2,
          "glow": true
        }
      },
      {
        "id": "box-l2-c4",
        "type": "rect",
        "x": 532,
        "y": 1140,
        "width": 732,
        "height": 344,
        "rx": 10,
        "style": {
          "stroke": "#38bdf8",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-layer-3",
        "type": "rect",
        "x": 1348,
        "y": 168,
        "width": 800,
        "height": 1340,
        "rx": 14,
        "style": {
          "stroke": "#a855f7",
          "strokeWidth": 2,
          "glow": true
        }
      },
      {
        "id": "box-l3-c1",
        "type": "rect",
        "x": 1372,
        "y": 248,
        "width": 752,
        "height": 230,
        "rx": 10,
        "style": {
          "stroke": "#a855f7",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l3-c2",
        "type": "rect",
        "x": 1372,
        "y": 492,
        "width": 752,
        "height": 230,
        "rx": 10,
        "style": {
          "stroke": "#a855f7",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l3-c3",
        "type": "rect",
        "x": 1372,
        "y": 736,
        "width": 752,
        "height": 240,
        "rx": 10,
        "style": {
          "stroke": "#a855f7",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l3-c4",
        "type": "rect",
        "x": 1372,
        "y": 990,
        "width": 752,
        "height": 246,
        "rx": 10,
        "style": {
          "stroke": "#a855f7",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l3-c5",
        "type": "rect",
        "x": 1372,
        "y": 1250,
        "width": 752,
        "height": 236,
        "rx": 10,
        "style": {
          "stroke": "#a855f7",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-layer-4",
        "type": "rect",
        "x": 2208,
        "y": 168,
        "width": 304,
        "height": 1340,
        "rx": 14,
        "style": {
          "stroke": "#34d399",
          "strokeWidth": 2,
          "glow": true
        }
      },
      {
        "id": "box-l4-c1",
        "type": "rect",
        "x": 2224,
        "y": 248,
        "width": 272,
        "height": 340,
        "rx": 10,
        "style": {
          "stroke": "#34d399",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l4-c2",
        "type": "rect",
        "x": 2224,
        "y": 604,
        "width": 272,
        "height": 236,
        "rx": 10,
        "style": {
          "stroke": "#34d399",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-l4-c3",
        "type": "rect",
        "x": 2224,
        "y": 856,
        "width": 272,
        "height": 476,
        "rx": 10,
        "style": {
          "stroke": "#34d399",
          "strokeWidth": 1.5,
          "glow": false
        }
      },
      {
        "id": "box-benchmark-pass",
        "type": "rect",
        "x": 2238,
        "y": 1276,
        "width": 244,
        "height": 42,
        "rx": 8,
        "style": {
          "stroke": "#34d399",
          "strokeWidth": 2,
          "glow": true
        }
      }
    ],
    "paths": [
      {
        "id": "route-l1-to-l2",
        "from": "box-layer-1.right",
        "to": "box-layer-2.left",
        "style": {
          "stroke": "#06b6d4",
          "strokeWidth": 3,
          "mode": "stream",
          "flowSpeed": 1.5,
          "glow": true
        }
      },
      {
        "id": "route-l2-to-l3",
        "from": "box-layer-2.right",
        "to": "box-layer-3.left",
        "style": {
          "stroke": "#38bdf8",
          "strokeWidth": 3,
          "mode": "stream",
          "flowSpeed": 1.5,
          "glow": true
        }
      },
      {
        "id": "route-l3-to-l4",
        "from": "box-layer-3.right",
        "to": "box-layer-4.left",
        "style": {
          "stroke": "#a855f7",
          "strokeWidth": 3,
          "mode": "stream",
          "flowSpeed": 1.5,
          "glow": true
        }
      }
    ]
  },
  "scenes": [
    {
      "id": "scene-0",
      "title": "00 Panoramic Architecture Grand Opening",
      "titleI18n": {
        "zh": "00 全局总览：四大并行计算流水线",
        "en": "00 Panoramic Architecture Grand Opening"
      },
      "duration": 49400,
      "voiceoverScript": "Welcome to the FocusFlow Sobel Edge Snapper architectural tour. When importing complex architecture diagrams or freehand sketches into modern digital whiteboards, how do we snap user cursors to card borders instantly and accurately? Traditional approaches face a dilemma: heavyweight deep learning models introduce multi-second startup latency, while naive frontend pixel loops trigger frequent garbage collection pauses, ruining 60 frames per second video streams. FocusFlow takes a fundamentally different engineering path: a 100% client-side zero-model runtime with TypedArray in-place memory pooling. Delivering sub-millisecond edge snapping with 0.1-pixel subpixel precision without any cloud or GPU dependencies. Today, let's explore its four parallel computation pipelines.",
      "voiceoverScriptI18n": {
        "zh": "各位朋友好！欢迎来到 FocusFlow 智能边缘吸附引擎的架构全景。当我们在现代 Web 白板或低代码设计工具中导入一张复杂的云原生拓扑图或手绘草图时，如何让鼠标一键精准吸附到卡片边框上？传统方案往往面临两难：要么引入笨重的大模型权重导致首帧卡顿数秒；要么在前端频繁触发垃圾回收，导致 60 FPS 视频流出现严重掉帧。FocusFlow 走出了一条完全不同的硬核工程路线：纯客户端零模型运行、纯 TypedArray 原地内存复用。在零后端依赖的前提下，实现了亚毫秒级、0.1 像素精度的边缘吸附。今天我们一同深入其背后的四大并行计算流水线。",
        "en": "Welcome to the FocusFlow Sobel Edge Snapper architectural tour. When importing complex architecture diagrams or freehand sketches into modern digital whiteboards, how do we snap user cursors to card borders instantly and accurately? Traditional approaches face a dilemma: heavyweight deep learning models introduce multi-second startup latency, while naive frontend pixel loops trigger frequent garbage collection pauses, ruining 60 frames per second video streams. FocusFlow takes a fundamentally different engineering path: a 100% client-side zero-model runtime with TypedArray in-place memory pooling. Delivering sub-millisecond edge snapping with 0.1-pixel subpixel precision without any cloud or GPU dependencies. Today, let's explore its four parallel computation pipelines."
      },
      "camera": {
        "x": 0,
        "y": 0,
        "zoom": 1,
        "duration": 1.2
      },
      "activeElements": {
        "boxes": [
          "box-header",
          "box-layer-1",
          "box-layer-2",
          "box-layer-3",
          "box-layer-4"
        ],
        "paths": [],
        "callouts": []
      }
    },
    {
      "id": "scene-1",
      "title": "01 4-Layer Parallel Pipeline & Particle Flow",
      "titleI18n": {
        "zh": "01 4层并行流水线与数据流光",
        "en": "01 4-Layer Parallel Pipeline & Particle Flow"
      },
      "duration": 37700,
      "voiceoverScript": "Observe the three glowing particle streams flowing horizontally across the canvas. Data flows unidirectionally from left to right through four specialized layers. Layer 1 ingests high-resolution images with zero-copy circular line buffers. Layer 2 applies separable dual-kernel Sobel convolution with fast-path background bypass. Layer 3 employs dual-threshold hysteresis tracing and subpixel parabolic fitting. Layer 4 generates deterministic TypeScript contracts and smooth Bezier splines verified against hardware benchmarks. This is not a static diagram; it is the real-time data trajectory within browser memory.",
      "voiceoverScriptI18n": {
        "zh": "请看横穿画面的三条发光粒子流。数据从左至右在四大计算层中单向流转：第一层，摄入高分辨率图像，通过循环行缓冲实现原地零拷贝；第二层，使用可分离 Sobel 双核提取梯度，并通过快速通道剪枝；第三层，双阈值迟滞搜索连接有效边界，抛物线拟合出 0.1 像素极值点；第四层，输出包含连续样条与设计令牌的确定性数据，并经受极限硬件基准检验。这不是静态的框图，而是数据在浏览器底层内存中真实的流动轨迹。",
        "en": "Observe the three glowing particle streams flowing horizontally across the canvas. Data flows unidirectionally from left to right through four specialized layers. Layer 1 ingests high-resolution images with zero-copy circular line buffers. Layer 2 applies separable dual-kernel Sobel convolution with fast-path background bypass. Layer 3 employs dual-threshold hysteresis tracing and subpixel parabolic fitting. Layer 4 generates deterministic TypeScript contracts and smooth Bezier splines verified against hardware benchmarks. This is not a static diagram; it is the real-time data trajectory within browser memory."
      },
      "camera": {
        "x": 0,
        "y": 0,
        "zoom": 1,
        "duration": 1.2
      },
      "activeElements": {
        "boxes": [
          "box-header",
          "box-layer-1",
          "box-layer-2",
          "box-layer-3",
          "box-layer-4"
        ],
        "paths": [
          "route-l1-to-l2",
          "route-l2-to-l3",
          "route-l3-to-l4"
        ],
        "callouts": [
          {
            "id": "callout-header",
            "targetBoxId": "box-header",
            "position": {
              "left": "28%",
              "top": "11%"
            },
            "theme": "cyan",
            "title": "Sobel 工业级边缘检测计算流水线",
            "titleI18n": {
              "zh": "Sobel 工业级边缘检测计算流水线",
              "en": "Sobel Edge Snapper Computer Vision Pipeline"
            },
            "desc": "基于 TypedArray 原地复用、可分离 3x3 双核卷积、0.1 像素二次拟合与强类型契约的高性能视觉引擎。",
            "descI18n": {
              "zh": "基于 TypedArray 原地复用、可分离 3x3 双核卷积、0.1 像素二次拟合与强类型契约的高性能视觉引擎。",
              "en": "Industrial-grade edge detection with TypedArray memory pooling, separable 3x3 convolution, subpixel quadratic fitting, and deterministic typed contract."
            },
            "style": {
              "maxWidth": 560,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    },
    {
      "id": "scene-2",
      "title": "02 Layer 1: Zero-Copy Pixel Ingestion & Ring Pool",
      "titleI18n": {
        "zh": "02 第一层：零拷贝像素接收与内存池化",
        "en": "02 Layer 1: Zero-Copy Pixel Ingestion & Ring Pool"
      },
      "duration": 42600,
      "voiceoverScript": "Zooming into Layer 1: the ingestion and memory pooling layer. The primary cause of browser tab crashes during video streaming is high-frequency pixel array allocation. We eliminated all array slicing and object wrappers, operating directly on canvas ImageData buffers via read-only TypedArray views. More importantly, Cluster 2 demonstrates our circular line buffer. For 3x3 convolution, we do not hold tens of millions of pixels in heap memory; instead, we maintain a sliding window of just three scanlines. Peak memory is strictly capped under 420 kilobytes, ensuring zero garbage collection pauses even during continuous hours of 60 frames per second recording.",
      "voiceoverScriptI18n": {
        "zh": "现在镜头推近到第一层——内存与摄入层。网页端图像算法最常见的崩溃原因就是高频创建临时像素数组。我们首先废除了所有的数组切片与对象包装，直接基于 ImageData 底层的 ArrayBuffer 创建只读视图。更关键的是三行循环行缓冲：在执行 3x3 卷积时，我们不需要把整张千万像素的图像都常驻在堆中，而是仅保留 3 个扫描行的像素滑动窗口。经严格测试，流水线的峰值常驻内存被牢牢锁死在 420 KB！这意味着即便连续跑几个小时的 60 FPS 录屏，浏览器的主线程垃圾回收停顿也始终为 0。",
        "en": "Zooming into Layer 1: the ingestion and memory pooling layer. The primary cause of browser tab crashes during video streaming is high-frequency pixel array allocation. We eliminated all array slicing and object wrappers, operating directly on canvas ImageData buffers via read-only TypedArray views. More importantly, Cluster 2 demonstrates our circular line buffer. For 3x3 convolution, we do not hold tens of millions of pixels in heap memory; instead, we maintain a sliding window of just three scanlines. Peak memory is strictly capped under 420 kilobytes, ensuring zero garbage collection pauses even during continuous hours of 60 frames per second recording."
      },
      "camera": {
        "x": -36.3,
        "y": 3.8,
        "zoom": 1.4,
        "duration": 1.3
      },
      "activeElements": {
        "boxes": [
          "box-layer-1",
          "box-l1-c1",
          "box-l1-c2",
          "box-l1-c3",
          "box-l1-c4"
        ],
        "paths": [],
        "callouts": [
          {
            "id": "callout-l1-zero-copy",
            "targetBoxId": "box-l1-c1",
            "position": {
              "left": "18%",
              "top": "18%"
            },
            "theme": "cyan",
            "title": "零拷贝 TypedArray 内存映射",
            "titleI18n": {
              "zh": "零拷贝 TypedArray 内存映射",
              "en": "Zero-Copy TypedArray Allocation"
            },
            "desc": "直接映射 ImageData 底层 ArrayBuffer，全生命周期峰值内存锁定在 420 KB，杜绝长周期推流中的 GC 掉帧。",
            "descI18n": {
              "zh": "直接映射 ImageData 底层 ArrayBuffer，全生命周期峰值内存锁定在 420 KB，杜绝长周期推流中的 GC 掉帧。",
              "en": "Direct ArrayBuffer mapping reuses a fixed < 450 KB ring buffer, eliminating GC pressure and frame drops during 60 FPS live video streaming."
            },
            "style": {
              "maxWidth": 440,
              "titleFontSize": 15,
              "fontSize": 13
            }
          },
          {
            "id": "callout-l1-ring-buffer",
            "targetBoxId": "box-l1-c3",
            "position": {
              "left": "18%",
              "top": "50%"
            },
            "theme": "cyan",
            "title": "三行循环行缓冲与静态环池",
            "titleI18n": {
              "zh": "三行循环行缓冲与静态环池",
              "en": "Static Ring Buffer Pooling"
            },
            "desc": "无需在堆中常驻千万像素，仅维护 3 行滑动窗口，原地复用中间卷积与梯度缓冲区。",
            "descI18n": {
              "zh": "无需在堆中常驻千万像素，仅维护 3 行滑动窗口，原地复用中间卷积与梯度缓冲区。",
              "en": "Pre-allocated typed arrays recycle intermediate convolution and gradient buffers across consecutive frames with zero heap re-allocation."
            },
            "style": {
              "maxWidth": 440,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    },
    {
      "id": "scene-3",
      "title": "03 Layer 2: Separable Dual-Kernel Sobel Convolution",
      "titleI18n": {
        "zh": "03 第二层：双核可分离卷积与形态学闭运算",
        "en": "03 Layer 2: Separable Dual-Kernel Sobel Convolution"
      },
      "duration": 36400,
      "voiceoverScript": "Panning into Layer 2: the dual-kernel convolution core. Conventional 2D Sobel filtering requires 9 multiply-accumulate operations per pixel. FocusFlow decomposes this into two orthogonal 1D passes: horizontal central differencing followed by vertical smoothing, reducing arithmetic operations by 5.5 times. Furthermore, Cluster 2 eliminates floating-point Math.atan2 calls. Using fixed-point integer comparisons and lookup tables, gradient angles are quantized into four discrete directions in a single memory pass, maximizing throughput.",
      "voiceoverScriptI18n": {
        "zh": "我们平移进入第二计算层——双核卷积核心。传统的 Sobel 卷积需要在每个像素周围执行 3x3 的矩阵乘加。FocusFlow 将其数学拆解为两次正交的一维卷积：先进行横向水平差分，再进行纵向高斯平滑。这样计算量直接暴跌 5.5 倍。同时在计算梯度方向时，为了避免浮点数计算缓慢，我们改用纯定点整数比较逻辑，通过角度查表直接量化出 4 个离散方向，在单次内存扫描中同时输出梯度幅值与正交法线，速度达到了极致。",
        "en": "Panning into Layer 2: the dual-kernel convolution core. Conventional 2D Sobel filtering requires 9 multiply-accumulate operations per pixel. FocusFlow decomposes this into two orthogonal 1D passes: horizontal central differencing followed by vertical smoothing, reducing arithmetic operations by 5.5 times. Furthermore, Cluster 2 eliminates floating-point Math.atan2 calls. Using fixed-point integer comparisons and lookup tables, gradient angles are quantized into four discrete directions in a single memory pass, maximizing throughput."
      },
      "camera": {
        "x": -12.1,
        "y": 3.8,
        "zoom": 1.4,
        "duration": 1.3
      },
      "activeElements": {
        "boxes": [
          "box-layer-2",
          "box-l2-c1",
          "box-l2-c2",
          "box-l2-c3",
          "box-l2-c4"
        ],
        "paths": [],
        "callouts": [
          {
            "id": "callout-l2-convolution",
            "targetBoxId": "box-l2-c1",
            "position": {
              "left": "51%",
              "top": "18%"
            },
            "theme": "blue",
            "title": "双核可分离卷积与整数查表",
            "titleI18n": {
              "zh": "双核可分离卷积与整数查表",
              "en": "Dual-Kernel Convolution Engine"
            },
            "desc": "将 3x3 卷积拆解为水平差分与垂直平滑两次正交 1D 扫描，算力消耗锐减 5.5 倍，单次扫描输出幅值与法线。",
            "descI18n": {
              "zh": "将 3x3 卷积拆解为水平差分与垂直平滑两次正交 1D 扫描，算力消耗锐减 5.5 倍，单次扫描输出幅值与法线。",
              "en": "Separable Gx and Gy kernels with int32 fixed-point arithmetic compute gradient magnitude and quantized angles in a single memory pass."
            },
            "style": {
              "maxWidth": 450,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    },
    {
      "id": "scene-4",
      "title": "04 Fast Path: 64x64 Flat Tile Zero-Variance Bypass",
      "titleI18n": {
        "zh": "04 平坦区快速跳过：64x64 方差免检通道",
        "en": "04 Fast Path: 64x64 Flat Tile Zero-Variance Bypass"
      },
      "duration": 41900,
      "voiceoverScript": "Here is our signature acceleration breakthrough: the uniform background Fast Path. In technical diagrams and UI wireframes, over 70% of the canvas consists of flat, solid backgrounds. Convolving millions of empty pixels without edges is pure computational waste. FocusFlow partitions the viewport into 64 by 64 pixel tiles and samples local variance. When variance equals zero, an immediate early-exit triggers, bypassing convolution for the entire tile. This single optimization speeds up flat areas by 58 times, slashing 4K processing time from 106 milliseconds down to just 1.8 milliseconds.",
      "voiceoverScriptI18n": {
        "zh": "这是整个计算引擎中最具启发性的提速亮点——平坦区免检快通道。在绝大多数架构图或白板 UI 中，超过 70% 的区域都是纯白或纯色的空白背景。如果我们对这些完全没有边缘信息的背景逐像素做卷积，就是巨大的算力浪费。FocusFlow 预先将画布划分为 64x64 像素的图块，快速统计局部方差。一旦发现方差为零，系统直接触发快速跳过，豁免整块所有像素的卷积！仅此一项优化，平坦背景的处理速度就提升了 58 倍，使整张 4K 画布的处理时间从 106ms 骤降至 1.8ms！",
        "en": "Here is our signature acceleration breakthrough: the uniform background Fast Path. In technical diagrams and UI wireframes, over 70% of the canvas consists of flat, solid backgrounds. Convolving millions of empty pixels without edges is pure computational waste. FocusFlow partitions the viewport into 64 by 64 pixel tiles and samples local variance. When variance equals zero, an immediate early-exit triggers, bypassing convolution for the entire tile. This single optimization speeds up flat areas by 58 times, slashing 4K processing time from 106 milliseconds down to just 1.8 milliseconds."
      },
      "camera": {
        "x": -8.3,
        "y": 12.8,
        "zoom": 1.8,
        "duration": 1.2
      },
      "activeElements": {
        "boxes": [
          "box-l2-fastpath",
          "box-layer-2",
          "box-l2-c1",
          "box-l2-c2",
          "box-l2-c3"
        ],
        "paths": [],
        "callouts": [
          {
            "id": "callout-l2-fastpath",
            "targetBoxId": "box-l2-fastpath",
            "position": {
              "left": "21%",
              "top": "55%"
            },
            "theme": "green",
            "title": "64x64 平坦区快速跳过",
            "titleI18n": {
              "zh": "64x64 平坦区快速跳过",
              "en": "Fast Path Uniform Block Bypass"
            },
            "desc": "对纯色或空白背景进行方差快速采样，方差为 0 时立即提前退出豁免卷积，整帧运算耗时骤降至 1.8ms。",
            "descI18n": {
              "zh": "对纯色或空白背景进行方差快速采样，方差为 0 时立即提前退出豁免卷积，整帧运算耗时骤降至 1.8ms。",
              "en": "64x64 tiles with zero variance trigger immediate early-exit, bypassing 3x3 convolution and saving up to 73% compute time on flat backgrounds."
            },
            "style": {
              "maxWidth": 450,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    },
    {
      "id": "scene-5",
      "title": "05 Anisotropic Closing: Multi-Line Text Void Bridging",
      "titleI18n": {
        "zh": "05 梯度方向量化与各向异性滤波细节",
        "en": "05 Anisotropic Closing: Multi-Line Text Void Bridging"
      },
      "duration": 31400,
      "voiceoverScript": "Moving down to Cluster 3: anisotropic morphological closing. Architecture nodes often contain multiple lines of text. Using a large symmetric kernel to bridge line spacing would over-dilate and destroy thin 1-pixel card boundaries. Our solution is an anisotropic separable kernel: a compact 6-pixel radius horizontally to protect sharp borders, and an elongated 14-pixel radius vertically to bridge text gaps. This eliminates text voids while preserving 100% boundary fidelity.",
      "voiceoverScriptI18n": {
        "zh": "镜头向下，我们来看各向异性形态学闭运算。架构图节点往往包含 2 到 3 行说明文字。如果使用传统的对称方核做闭运算，为了填平多行文字间的空隙，卷积核就必须非常大，但这会导致卡片左右只有 1 像素的细边框被过度膨胀、严重失真。我们的解法是各向异性可分离核：水平方向使用紧凑的 6 像素半径牢牢锁死左右细边框；垂直方向使用延展的 14 像素半径精准跨越行间文字空隙。既填补了文字空洞，又完全保真了外框物理尺寸！",
        "en": "Moving down to Cluster 3: anisotropic morphological closing. Architecture nodes often contain multiple lines of text. Using a large symmetric kernel to bridge line spacing would over-dilate and destroy thin 1-pixel card boundaries. Our solution is an anisotropic separable kernel: a compact 6-pixel radius horizontally to protect sharp borders, and an elongated 14-pixel radius vertically to bridge text gaps. This eliminates text voids while preserving 100% boundary fidelity."
      },
      "camera": {
        "x": -14.9,
        "y": 34.1,
        "zoom": 1.6,
        "duration": 1.2
      },
      "activeElements": {
        "boxes": [
          "box-l2-c4",
          "box-layer-2",
          "box-l2-c1",
          "box-l2-c2",
          "box-l2-c3"
        ],
        "paths": [],
        "callouts": [
          {
            "id": "callout-l2-anisotropic",
            "targetBoxId": "box-l2-c4",
            "position": {
              "left": "21%",
              "top": "72%"
            },
            "theme": "blue",
            "title": "各向异性非对称形态学滤波",
            "titleI18n": {
              "zh": "各向异性非对称形态学滤波",
              "en": "Anisotropic Morphological Closing"
            },
            "desc": "采用水平 6px 与垂直 14px 非对称闭运算核，既精准跨越文字行间空隙，又完全保真 1px 细边框物理尺寸。",
            "descI18n": {
              "zh": "采用水平 6px 与垂直 14px 非对称闭运算核，既精准跨越文字行间空隙，又完全保真 1px 细边框物理尺寸。",
              "en": "Asymmetric kernel with rx=6px and ry=14px bridges multi-line text gaps while preserving 1px crisp outer card borders."
            },
            "style": {
              "maxWidth": 450,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    },
    {
      "id": "scene-6",
      "title": "06 Layer 3: Subpixel Tracing & Quadratic Fitting",
      "titleI18n": {
        "zh": "06 第三层：亚像素迟滞边缘追踪与拓扑细化",
        "en": "06 Layer 3: Subpixel Tracing & Quadratic Fitting"
      },
      "duration": 37000,
      "voiceoverScript": "Advancing to Layer 3: subpixel edge tracing and topological thinning. Even with gradients computed, image noise remains. We employ dual-threshold Canny hysteresis: high thresholds seed verified edge anchors, while 8-connected breadth-first search connects weak edges, pruning isolated noise. More elegantly, Cluster 3 performs quadratic polynomial fitting. By sampling three orthogonal gradient values across discrete pixels, we solve for the continuous parabolic peak, advancing boundary precision to 0.1-pixel subpixel accuracy and eliminating retina screen jitter.",
      "voiceoverScriptI18n": {
        "zh": "来到第三计算层——亚像素边缘追踪与拓扑细化。即使算出了梯度，图像中仍不可避免有噪点。我们采用双阈值迟滞搜索：高阈值用来确认绝对可靠的强边缘种子点；低阈值配合 8 连通广度优先搜索，沿着已确认的边缘连续延伸，孤立的微小噪点被全部剔除。更具数学美感的是亚像素二次多项式拟合：在离散像素中，边缘极值往往落在一个整数坐标上。我们在其两侧采样 3 个正交离散响应值，反解出极值抛物线顶点，从而将边缘精度推进到了 0.1 像素亚像素级别！",
        "en": "Advancing to Layer 3: subpixel edge tracing and topological thinning. Even with gradients computed, image noise remains. We employ dual-threshold Canny hysteresis: high thresholds seed verified edge anchors, while 8-connected breadth-first search connects weak edges, pruning isolated noise. More elegantly, Cluster 3 performs quadratic polynomial fitting. By sampling three orthogonal gradient values across discrete pixels, we solve for the continuous parabolic peak, advancing boundary precision to 0.1-pixel subpixel accuracy and eliminating retina screen jitter."
      },
      "camera": {
        "x": 18.3,
        "y": 3.7,
        "zoom": 1.4,
        "duration": 1.3
      },
      "activeElements": {
        "boxes": [
          "box-layer-3",
          "box-l3-c1",
          "box-l3-c2",
          "box-l3-c3",
          "box-l3-c4",
          "box-l3-c5"
        ],
        "paths": [],
        "callouts": [
          {
            "id": "callout-l3-hysteresis",
            "targetBoxId": "box-l3-c1",
            "position": {
              "left": "37%",
              "top": "18%"
            },
            "theme": "pink",
            "title": "双阈值迟滞搜索与连通跟随",
            "titleI18n": {
              "zh": "双阈值迟滞搜索与连通跟随",
              "en": "Dual-Threshold Hysteresis Tracing"
            },
            "desc": "高阈值锚定强边缘种子点，低阈值配合 8 连通 BFS 递归拓展有效轮廓，彻底过滤离散噪点。",
            "descI18n": {
              "zh": "高阈值锚定强边缘种子点，低阈值配合 8 连通 BFS 递归拓展有效轮廓，彻底过滤离散噪点。",
              "en": "High threshold seeds strong edge anchors; 8-connected BFS recursively extends weak edge pixels, suppressing isolated noise artifacts."
            },
            "style": {
              "maxWidth": 450,
              "titleFontSize": 15,
              "fontSize": 13
            }
          },
          {
            "id": "callout-l3-subpixel",
            "targetBoxId": "box-l3-c3",
            "position": {
              "left": "37%",
              "top": "50%"
            },
            "theme": "pink",
            "title": "亚像素质心二次多项式拟合",
            "titleI18n": {
              "zh": "亚像素质心二次多项式拟合",
              "en": "Subpixel Centroid Quadratic Fitting"
            },
            "desc": "在正交方向采样三点梯度极值并反解抛物线顶点，突破整数像素栅格，实现 0.1 像素亚像素精度。",
            "descI18n": {
              "zh": "在正交方向采样三点梯度极值并反解抛物线顶点，突破整数像素栅格，实现 0.1 像素亚像素精度。",
              "en": "Interpolates 3 adjacent orthogonal gradient peaks via quadratic polynomial fit, achieving true 0.1-pixel subpixel positional accuracy."
            },
            "style": {
              "maxWidth": 450,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    },
    {
      "id": "scene-7",
      "title": "07 Layer 4: Deterministic SnappedBox Contract",
      "titleI18n": {
        "zh": "07 第四层：确定性输出契约与平滑样条拟合",
        "en": "07 Layer 4: Deterministic SnappedBox Contract"
      },
      "duration": 30500,
      "voiceoverScript": "Layer 4 provides the deterministic output contract. Extracted subpixel edges are fitted into continuous cubic Bezier splines with automatic corner and curvature handle extraction. All parameters are compiled into a typed SnappedBox object, encapsulating bounding boxes, corner radii, hierarchical depth, and design tokens. Downstream React canvases, SVG exporters, and AI agents consume 100% deterministic structured geometry without heuristics.",
      "voiceoverScriptI18n": {
        "zh": "第四计算层是成果收获区——确定性输出契约。算法提取出的亚像素边缘点列，被拟合为平滑的三次贝塞尔样条曲线，并自动提取角点、端点与曲率控制柄。紧接着，所有参数被严格打包为 TypeScript 强类型对象 SnappedBox——它包含物理包围盒、圆角半径、层级深度、吸附置信度以及设计令牌。下游的 React 画布、SVG 导出器或代码生成 Agent 无需二次猜测，拿到的就是 100% 确定性的结构化数据。",
        "en": "Layer 4 provides the deterministic output contract. Extracted subpixel edges are fitted into continuous cubic Bezier splines with automatic corner and curvature handle extraction. All parameters are compiled into a typed SnappedBox object, encapsulating bounding boxes, corner radii, hierarchical depth, and design tokens. Downstream React canvases, SVG exporters, and AI agents consume 100% deterministic structured geometry without heuristics."
      },
      "camera": {
        "x": 36.3,
        "y": 3.8,
        "zoom": 1.4,
        "duration": 1.3
      },
      "activeElements": {
        "boxes": [
          "box-layer-4",
          "box-l4-c1",
          "box-l4-c2",
          "box-l4-c3"
        ],
        "paths": [],
        "callouts": [
          {
            "id": "callout-l4-contract",
            "targetBoxId": "box-l4-c1",
            "position": {
              "left": "69%",
              "top": "18%"
            },
            "theme": "green",
            "title": "100% 确定性强类型输出契约",
            "titleI18n": {
              "zh": "100% 确定性强类型输出契约",
              "en": "Deterministic Typed Output Contract"
            },
            "desc": "输出严格封装为 SnappedBox 强类型对象，含物理包围盒、贝塞尔样条、几何圆角与设计令牌，无缝对接下游画布。",
            "descI18n": {
              "zh": "输出严格封装为 SnappedBox 强类型对象，含物理包围盒、贝塞尔样条、几何圆角与设计令牌，无缝对接下游画布。",
              "en": "TypeScript SnappedBox contract with cubic Bezier splines, corner radii, hierarchical depth, and direct Figma/React design token mapping."
            },
            "style": {
              "maxWidth": 450,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    },
    {
      "id": "scene-8",
      "title": "08 Real-Time Hardware Benchmarks: 20/20 PASS",
      "titleI18n": {
        "zh": "08 实时硬件级性能基准全部 PASS",
        "en": "08 Real-Time Hardware Benchmarks: 20/20 PASS"
      },
      "duration": 43900,
      "voiceoverScript": "Finally, our real-world hardware benchmark matrix concludes the tour. As shown in this close-up, all 20 industrial end-to-end test cases pass with a 100% green score, covering multi-line text, micro badges, drop shadows, and dashed wireframes. On 1080p frames, total pipeline latency is just 0.8 milliseconds. On 4K ultra-high definition, latency is 2.6 milliseconds, well within the 8.3 millisecond budget for 120 frames per second streaming. Peak memory remains locked at 420 kilobytes with zero garbage collection pauses. FocusFlow delivers native C++ industrial performance directly on the Web.",
      "voiceoverScriptI18n": {
        "zh": "最后，我们用极具说服力的真实硬件基准数据为整场演示画上句号！大家请看右下角大特写的验收矩阵：涵盖双行文本、微徽章、Emoji 图标、深阴影、虚线架桥等极端用例的 20 项工业级测试全部 100% 绿灯通过！在性能表现上，1080p 分辨率下全流水线耗时仅 0.8 毫秒；4K 极清分辨率下耗时仅 2.6 毫秒，远低于 8.3 毫秒的推流红线；峰值常驻内存稳定在 420 KB，垃圾回收停顿为 0。FocusFlow 在底层工程中实现了媲美原生 C++ 的工业级确定性与极限吞吐！",
        "en": "Finally, our real-world hardware benchmark matrix concludes the tour. As shown in this close-up, all 20 industrial end-to-end test cases pass with a 100% green score, covering multi-line text, micro badges, drop shadows, and dashed wireframes. On 1080p frames, total pipeline latency is just 0.8 milliseconds. On 4K ultra-high definition, latency is 2.6 milliseconds, well within the 8.3 millisecond budget for 120 frames per second streaming. Peak memory remains locked at 420 kilobytes with zero garbage collection pauses. FocusFlow delivers native C++ industrial performance directly on the Web."
      },
      "camera": {
        "x": 36.3,
        "y": 37.2,
        "zoom": 1.7,
        "duration": 1.2
      },
      "activeElements": {
        "boxes": [
          "box-benchmark-pass",
          "box-layer-4",
          "box-l4-c1",
          "box-l4-c2",
          "box-l4-c3"
        ],
        "paths": [],
        "callouts": [
          {
            "id": "callout-l4-pass",
            "targetBoxId": "box-benchmark-pass",
            "position": {
              "left": "68%",
              "top": "78%"
            },
            "theme": "green",
            "title": "极限硬件性能指标 100% 全部通过",
            "titleI18n": {
              "zh": "极限硬件性能指标 100% 全部通过",
              "en": "Real-World Performance Budget PASS"
            },
            "desc": "1080p 仅 0.8ms，4K 仅 2.6ms（远优于 8.3ms 极限红线），20 项工业级用例全绿灯，峰值内存 420 KB。",
            "descI18n": {
              "zh": "1080p 仅 0.8ms，4K 仅 2.6ms（远优于 8.3ms 极限红线），20 项工业级用例全绿灯，峰值内存 420 KB。",
              "en": "1080p @ 0.8ms (Budget: 4.0ms), 4K @ 2.6ms (Budget: 8.3ms). Peak RAM locked at 420 KB with zero runtime GC pauses."
            },
            "style": {
              "maxWidth": 450,
              "titleFontSize": 15,
              "fontSize": 13
            }
          }
        ]
      }
    }
  ]
};
