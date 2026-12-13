# APEX Formula

[打开 SF-25 外形研究展厅](https://gzt7815.github.io/apex-formula/) · [查看发布和测试结果](https://github.com/gzt7815/apex-formula/actions/workflows/pages.yml)

拖动旋转赛车，滚轮缩放。数字键 1–5 切换视角，空格控制自动旋转，L 切换灯光，R 复位，F 切换全屏。

点击右上角下载图标可以导出 GLB 文件。车身与四个车轮保留独立分组。侧面、正面、尾部和俯视采用正交投影，适合核对轮廓。主视角采用透视投影。

## 27 号赛车

按 [2025 年 2 月 SF-25 发布图](https://www.circusf1.com/2025/02/presentazione-ferrari-sf-25-foto-e-video-dellevento-di-lancio-della-nuova-monoposto-di-hamilton-e-leclerc.php)重建车身，使用 APEX 原创橙黑涂装。前后拉杆和侧箱参考 [F1 技术分析](https://www.formula1.com/en/latest/article/tech-analysis-the-significant-changes-that-are-giving-ferrari-confidence-in.2XQT2NTtK70LNqMKCaEGZO.html)。模型以米为单位，按 3.58 米轴距和约 2 米宽度标定。轮心位置、机翼曲线、悬挂安装点和不可见结构含估算，当前没有车队工程图或扫描点云可用于精确比对。

## 独立物理内核

展厅不载入物理引擎。当前没有可驾驶赛道。车辆模块固定每秒计算 240 步，分别计算四轮载荷、纵向滑移、侧偏和车轮角速度。前后轮共用同一套轮胎受力模型，每个轮胎自身的加速、制动和转弯能力相互制约。车辆是平面刚体，含空气阻力、下压力、简化载荷转移、后轮限滑差速器和八个前进挡。尚未标定胎温、磨损、悬架行程或路肩冲击。

| 预设 | 弯前减速 | 防抱死 | 牵引力控制 | 换挡 |
| --- | --- | --- | --- | --- |
| 入门 beginner | 强 | 开 | 强 | 自动 |
| 标准 standard（默认） | 关 | 开 | 中 | 自动 |
| 进阶 advanced | 关 | 关 | 中 | 手动 |
| 手动 manual | 关 | 关 | 关 | 手动 |

每项可单独修改。弯前减速另有中档，需要赛道提供前方弯道的剩余距离和半径。它只调踏板，不转方向。手柄用浏览器标准映射，左摇杆控制方向，左右扳机分别为刹车和油门，左右肩键分别降挡和升挡。浏览器自动测试用模拟手柄。以上功能通过内核接口调用，展厅内没有驾驶或难度菜单。

### 开发接口

`src/index.js` 导出 FormulaCar、GamepadDriver、PhysicsClock、DT 和 PRESETS。`new FormulaCar({speed: 20, assists: 'standard'})` 创建一辆初速 20 m/s 的车。通过 `car.setAssists({braking: 'medium', abs: true, traction: 'off', gearbox: 'manual'})` 调整辅助。

- `car.step(input, road)` 只推进一步。`car.state` 是实时对象，记录历史时需复制。车体纵向正前、横向正左，角度为弧度，四轮顺序为左前、右前、左后、右后。
- `input` 包含 steer（左正右负，幅度上限 1）、throttle 和 brake（0 到 1）、upshift 与 downshift（按下瞬间为真）。
- `road.grip` 是标量或四轮系数。可传入 `road.corners = [{distance: 120, radius: 45}]`，单位米，进入弯道后距离保持为零，出弯后移除。没有预告时系统不会主动减速。
- `new PhysicsClock(car).advance(seconds, input, road)` 用于逐帧推进。input 可来自 `driver.poll()`，也可用按模拟步编号返回控制量的函数。road 可用读取车身状态的函数。超过 0.1 秒的单帧只补算 0.1 秒，超出时间计入 dropped。切回前台时应重置时钟缓存。


## 发布和验收

每次更新 main，GitHub Actions 将最新展厅和物理模块发布到同一个 GitHub Pages 地址。发布成功后，测试先核对页面提交号和线上模块内容，再检查车辆动力学、模拟手柄、桌面及手机视口交互和导出的 GLB 模型。测试失败会标红该次运行，已发布的页面会继续在线，修复后重新发布。

仓库仅维护当前源文件。构建产物、依赖目录和测试截图不另存为版本。项目约定见 [AGENTS.md](AGENTS.md)。
