# APEX Formula

[打开 AX-25 赛车展厅](https://gzt7815.github.io/apex-formula/) · [查看发布和测试结果](https://github.com/gzt7815/apex-formula/actions/workflows/pages.yml)

拖动旋转赛车，滚轮缩放。数字键 1–5 切换视角，空格控制自动旋转，L 切换灯光，R 复位，F 切换全屏。

当前网页展示 27 号赛车。车辆物理、轮胎、驾驶辅助与手柄输入由独立模块实现，尚未接入可驾驶赛道。

## 发布和验收

每次更新 main，GitHub Actions 将最新展厅和物理模块发布到同一个 GitHub Pages 地址。发布成功后，测试先核对页面提交号和线上模块内容，再检查车辆动力学、模拟手柄、桌面及手机视口交互。测试失败会标红该次运行，已发布的页面会继续在线，修复后重新发布。

仓库仅维护当前源文件。构建产物、依赖目录和测试截图不另存为版本。项目约定见 [AGENTS.md](AGENTS.md)。
