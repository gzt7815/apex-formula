# GZone Track

[车库](https://gzt7815.github.io/gzone-track/) · [练习模式](https://gzt7815.github.io/gzone-track/?track=monza) · [排位赛](https://gzt7815.github.io/gzone-track/?rank=1) · [生涯模式](https://gzt7815.github.io/gzone-track/?race=1) · [发布和测试结果](https://github.com/gzt7815/gzone-track/actions/workflows/pages.yml)

在新标签页首次进入游戏时完整播放 4 秒片头。浏览器限制声音时先静音播放，可在片头点「开启原声」从头听。切到后台会暂停，回到前台继续。看完后在同一标签页刷新、返回车库或点击标志都不会重播。视频损坏或持续没有响应时显示静态字标，保证仍能进入游戏。

首页固定显示斯帕艾尔罗格弯的赛车定帧。左侧依次是 GARAGE（车库）、PRACTICE（练习）、QUALIFYING（排位赛）、CAREER（生涯）、ACADEMY（驾驶学院）和 SETTINGS（设置）。鼠标移入、方向键或手柄选中时文字亮起。右侧可查看通知、活动榜、车手精选或投稿录像。手机竖屏将入口放在赛道画面下方。

点「GARAGE」查看八辆车。GZone 27 可在「冰川银」和「电光蓝」之间切换。整车、正侧、前翼、后桥和俯视都有固定机位。左右拖动查看细节，松手停在当前位置，双击复位。选车图出现后即可换车，无需等待 3D 模型。在车库中选「调整参数」即可调校，返回首页后右上角会显示当前赛车。

首页先准备赛道主图和字体。图片长时间未返回时会使用内置缩略图。点击出发后，游戏等待这场驾驶用到的赛道、赛车、对手、已选幽灵车和声音初始化完成，提交完整赛道网格和起步阶段所需的贴图与着色器，确认第一帧绘制完成后才交出控制。首次没有个人最佳时跳过幽灵车模型。成绩榜网络请求、其他赛道和未选择的车型不会挡住出发。

暂停后点「返回主页」可回到当前模式，保留所选赛道和赛车。再次出发时复用已经载入的赛道数据。桌面端资源充足时，停留在赛事页面会自动准备当前赛道。可以直接出发，改选其他赛道会停止原来的准备工作。内存充足的桌面端会保留最近一站的贴图。返回赛事选单后，最多再保留 45 秒的路面、看台和护栏模型，方便立即重跑。打开赛道选择页会释放这些模型。短时间内换站，车型、车身参数与轮胎一致时还能沿用未受损的车身模型。每局独立初始化车况、对手与计时，并重置碰撞变形。遇到文件持续无响应时，可以继续等待或点「重新加载」，游戏会回到原来的赛事选单。

在内存充足的桌面端，生涯选单还会分批准备对手赛车，随时可以点击出发。同一赛道立即重开时，游戏可以复用对手车的零件和机械标记。车号、涂装、轮胎和位置按新阵容重新配置。赛道与双方车型合计最多保留 192 MiB 的模型和贴图数据。

「设置 → 画面与声音」显示本次打开游戏的耗时。「首字节」是浏览器等到网页开始返回的时间，「菜单可操作」从打开网页开始计算，已包含前一项。跑过一次再返回，还能看到上一次从出发到可驾驶的耗时。如果驾驶程序或赛道数据到得较晚，还会单独显示这部分等候时间。展开「出发耗时明细」，可以查看上次出发时的赛道、分辨率和各阶段耗时。生涯模式的对手车装配用时已计入「提交起跑画面」。分项从点击出发开始，提前准备的时间不计入，文件同时下载只算一次。所有读数只保留在当前页面。

手机和电脑各自显示适用的设置。手机可调体感转向，电脑可调键盘与手柄。两端都有驾驶辅助、画面与声音。在需要安静的场合可[静音进入](https://gzt7815.github.io/gzone-track/?mute=1)，主页和赛道都会保持静音，返回主页后也有效。静音链接不会改写已保存的声音偏好。

首次点击主页或按键后，原创器乐曲会轻轻淡入。按 M 或点击模式页右上角的音符可以开关音乐。在「SETTINGS → 画面与声音 → 主页音乐」可选关、轻柔、标准。切到后台时音乐暂停，进入赛道后音乐淡出。赛车声音有独立开关。以前在设置中关闭过赛车声音的玩家，主页音乐初始也会关闭。

在[画面与声音](https://gzt7815.github.io/gzone-track/?settings=display)里点「按键音效」可以切换关、轻柔、标准。选择轻柔或标准时会按新音量试听。移动选项时拨片轻响，确认时金属卡扣落位，返回时弹起。点出发或重新起跑时，会听到一辆高转自然吸气 V8 赛车从左向右飞驰而过。这段声音跟随按键音量，行驶时的方向、油门、刹车和换挡都不触发它。新玩家默认用标准档。旧存档若已关闭主页音乐或赛车声音，按键音效初始关闭。三项设置分别保存。

## 练习模式

先选赛道和赛车。默认关闭驾驶教程，点「驾驶教程」可以打开、切换或关闭。练某个弯或换挡动作时，点「专项教程」。

车库有八款独立车型。选择「更换赛车 → 车辆调校」可调整翼面、悬架、制动、差速器、散热、轮胎和燃油。每款车有六种通用预设，均从当前车型的原厂值出发。GZone 27 还保留了六张快捷调校表。

| 通用预设 | 适用情况 | 变化 |
| --- | --- | --- |
| 原厂 | 熟悉车辆或恢复默认 | 中性胎，24 kg 燃油 |
| 轻油软胎 | 排位冲刺 | 软胎，8 kg 燃油 |
| 长直道 | 需要更高尾速 | 减小两翼负载，增加收油差速锁止 |
| 连续弯 | 高速弯与连续变向 | 增加两翼负载和阻尼 |
| 稳入弯 | 带刹入弯时车尾不稳 | 制动力偏前，减小发动机制动，提高尾翼负载 |
| 过路肩 | 压路肩后容易弹跳 | 提高离地间隙，减小弹簧刚度和阻尼 |

左摇杆上下选择、左右调整，LB / RB 切换分类。点「应用并选车」后按车辆与赛道保存到当前浏览器。选择「原厂」再应用即可恢复。

MP4/4 的原厂调校针对弯中推头调整了前后翼、前轴侧向载荷转移占比及加速和收油差速锁止。所有数值都在现有调校范围内，属于游戏设定。每条赛道仍优先读取车手保存过的单项值，其余项目使用新的原厂值。想保留自选配置，请先记下当前设定再切换预设。

选择「顺滑」并开启防甩尾时，MP4/4 根据 2.875 米轴距、当前车速和预估侧向抓地力调整转向行程。减速时可用的转向行程会增加，若两只后轮的平均侧偏角接近轮胎峰值，系统会逐渐减小同向的大幅转向。发卡弯末段的转向行程渐缓，保留挪车满舵、反打和细微修正。选择「直接」或关闭防甩尾可沿用原来的输入方式。进弯速度过高或同时重刹和猛打方向时，轮胎仍会滑动。

车辆绕很小的半径行驶时，车身重心可能向弯内移动，后轮仍然正常滚动。仪表在判断这类车尾侧滑时会核对后轴中心的横向速度，实际后轮侧偏过大仍会触发警告。

### 2027 赛历与维修区

按 [FIA 公告](https://www.fia.com/news/2027-fia-formula-one-world-championship-calendar-announced)与 [F1 赛历](https://www.formula1.com/en/racing/2027)排列。点击赛道可直接选中该站练习。「进站」按行驶方向标注入口所在侧和游戏内限速。弯数、全程圈数和限速为游戏配置，实际比赛以该站赛会文件为准。经典 DRS 属于游戏辅助，不能当作 2027 主动空气动力学规则或官方开翼区。

分段以控制线为零点，发车位独立偏移，首圈跑程单独扣除。18 站的两条线都使用 [FIA 赛会图](https://www.fia.com/documents/circuit-maps)的累计米数。巴林、吉达、摩纳哥、波尔蒂芒和伊斯坦布尔用可查的历史弯位关系估计，摩纳哥依据 [FIA 赛道图](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_-_circuit_map_pit_lane_map_ers_battery_containment_area_red_zones.pdf#page=2)在 T5 前 60 米和 T13 前 67 米设分段线。隧道后的港湾减速弯保留左、右、回正三个动作，摩纳哥的本机最佳圈和幽灵车在这次改线后单独记录。中心线、维修通道、地标和分段的空间对齐仍有估差。

奥斯汀第一计时线取 1,658 米。[2026 赛会图](https://www.fia.com/system/files/decision-document/2026_united_states_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_and_emergency_exits_map.pdf#page=2)前两段合计 3,599 米，在模型中接近 T12 前的测速点。第二计时线按图上的 S2 标记与[上届赛会图](https://www.fia.com/system/files/decision-document/2025_united_states_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_map_red_zones_map.pdf#page=2)放在 T12 出弯后、T13 弯心前 65 米（约 3,925 米）。这是按弯位取得的模型站距。赛道标线、圈表和复盘共用这个位置。

[逐站车载与数据参照](ROUTES-LICENSE.md#onboard-references)列出了全部 24 站的车载片段、关键位置和圈序。地图与车载在相同里程上对照，进弯、弯心、出弯分别检查。模型中的护墙、地标、路肩和临时设施为近似还原。受轮胎、赛车和辅助驾驶差异影响，游戏弯速与实车会有差别。

[马德里赛道方](https://www.madring.com/en/press-releases/new-renders-madring)的 T12 横坡为 24%，与[吉达 T13](https://www.formula1.com/en/latest/article/new-pictures-reveal-jeddahs-sweeping-turn-13-as-construction-continues-ahead.5na8wGmMNk4DDYjMJ5QXV6)的 12° 单位不同。巴库按[赛会平面图](https://www.fia.com/system/files/decision-document/2026_azerbaijan_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2)给相向车道留出中央看台和独立护栏。墨西哥以 2250 m 标准大气压估算同温密度和风冷，其余站保留基准气压。

| 站 | 赛道 | 圈长 km | 弯数 | 全程圈数 | 进站 · km/h | 练习重点 |
| ---: | --- | ---: | ---: | ---: | --- | --- |
| 01 | [巴林国际赛车场](https://gzt7815.github.io/gzone-track/?track=bahrain) | 5.412 | 15 | 57 | 右 · 80 | 沙漠赛道与下坡重刹 |
| 02 | [吉达滨海赛道](https://gzt7815.github.io/gzone-track/?track=jeddah) | 6.175 | 27 | 50 | 左 · 80 | 红海沿岸高速街道 |
| 03 | [阿尔伯特公园赛道](https://gzt7815.github.io/gzone-track/?track=melbourne) | 5.278 | 14 | 58 | 右 · 60 | 湖畔高速左右变向 |
| 04 | [铃鹿赛道](https://gzt7815.github.io/gzone-track/?track=suzuka) | 5.807 | 18 | 53 | 右 · 80 | 八字交叉与连续 S 弯 |
| 05 | [上海国际赛车场](https://gzt7815.github.io/gzone-track/?track=shanghai) | 5.451 | 16 | 56 | 右 · 80 | 收紧的螺旋弯 |
| 06 | [迈阿密国际赛车场](https://gzt7815.github.io/gzone-track/?track=miami) | 5.412 | 19 | 57 | 右 · 80 | 体育场与立交桥减速弯 |
| 07 | [吉尔·维伦纽夫赛道](https://gzt7815.github.io/gzone-track/?track=montreal) | 4.361 | 14 | 70 | 左 · 80 | 发卡弯与冠军墙 |
| 08 | [摩纳哥街道赛道](https://gzt7815.github.io/gzone-track/?track=monaco) | 3.337 | 19 | 78 | 右 · 60 | 港湾隧道与大酒店发卡弯 |
| 09 | [阿尔加维国际赛车场](https://gzt7815.github.io/gzone-track/?track=portimao) | 4.653 | 15 | 66 | 右 · 80 | 盲坡和高速下坡弯 |
| 10 | [银石赛道](https://gzt7815.github.io/gzone-track/?track=silverstone) | 5.891 | 18 | 52 | 右 · 80 | 高速变向与机库直道 |
| 11 | [红牛环](https://gzt7815.github.io/gzone-track/?track=spielberg) | 4.326 | 10 | 71 | 右 · 80 | 上坡重刹与下坡弯 |
| 12 | [斯帕-弗朗科尔尚赛道](https://gzt7815.github.io/gzone-track/?track=spa) | 7.004 | 19 | 44 | 右 · 80 | 峡谷压缩、陡坡与高速扫弯 |
| 13 | [亨格罗林赛道](https://gzt7815.github.io/gzone-track/?track=hungary) | 4.381 | 14 | 70 | 右 · 80 | 盆地内的低速组合弯 |
| 14 | [蒙扎国家赛车场](https://gzt7815.github.io/gzone-track/?track=monza) | 5.793 | 11 | 53 | 右 · 80 | 极速直道与急减速 |
| 15 | [马德里城市赛道](https://gzt7815.github.io/gzone-track/?track=madrid) | 5.414 | 22 | 57 | 右 · 80 | 会展区与大倾角长弯 |
| 16 | [巴库城市赛道](https://gzt7815.github.io/gzone-track/?track=baku) | 6.003 | 20 | 51 | 左 · 80 | 城堡窄道与海滨长直道 |
| 17 | [伊斯坦布尔公园赛道](https://gzt7815.github.io/gzone-track/?track=istanbul) | 5.338 | 14 | 58 | 左 · 80 | 八号弯四个弯心 |
| 18 | [滨海湾街道赛道](https://gzt7815.github.io/gzone-track/?track=singapore) | 4.927 | 19 | 62 | 左 · 60 | 滨海街区的连续直角弯 |
| 19 | [美洲赛道](https://gzt7815.github.io/gzone-track/?track=austin) | 5.513 | 20 | 56 | 左 · 80 | 一号弯陡坡与连续变向 |
| 20 | [罗德里格斯兄弟赛道](https://gzt7815.github.io/gzone-track/?track=mexico) | 4.304 | 17 | 71 | 右 · 80 | 超长起步直道与棒球场 |
| 21 | [英特拉格斯赛道](https://gzt7815.github.io/gzone-track/?track=interlagos) | 4.309 | 15 | 71 | 左 · 80 | 反时针布局、塞纳 S 弯与上坡冲线 |
| 22 | [拉斯维加斯大道赛道](https://gzt7815.github.io/gzone-track/?track=vegas) | 6.201 | 17 | 50 | 左 · 80 | 球馆绕行与大道极速段 |
| 23 | [卢赛尔国际赛车场](https://gzt7815.github.io/gzone-track/?track=lusail) | 5.419 | 16 | 57 | 右 · 80 | 连续高速右弯 |
| 24 | [亚斯码头赛道](https://gzt7815.github.io/gzone-track/?track=abudhabi) | 5.281 | 16 | 58 | 右 · 80 | 游艇港与酒店穿行 |

练习、排位和生涯共用 24 条赛历赛道。自由练习默认从蒙扎开始，升挡、跟车、超车与赛车控制课使用蒙扎，高速弯和连续 S 弯分别在银石 Copse 和 Maggotts 练习。

真实赛道以 [bacinger/f1-circuits 的开放中心线](https://github.com/bacinger/f1-circuits/tree/fda4a2f74728fa033c81ba8d3b628966a4a095d2/circuits)为基础，投影、平滑、重采样后再按圈长标定。部分路宽参考 [TUM 赛道数据库](https://github.com/TUMFTM/racetrack-database)的卫星图估计。地形、横坡、路肩、护墙、维修区和建筑按公开资料近似建模，精度受来源和年份限制。连续同向弯有时共用一个操作提示。参见[几何数据说明与许可](ROUTES-LICENSE.md)。

### 跟着教练练一圈

在练习主页或暂停菜单中选择教程。想学一个陌生弯道，可以先看一遍，再分开练制动和方向。

1. **教练示范**。轻点 W 或 RT 启动。教练根据赛车线的方向、曲率和车辆偏差调整方向盘，控制油门、制动和换挡。教练驾驶时用自己的换挡和车辆辅助策略，转向、制动或拨片可随时接管并恢复玩家设置。
2. **循线辅助**。系统负责转向，油门由玩家控制。「入门辅助」可以按住油门练习观察制动和降挡。换到「标准驾驶」后自己踩刹车。拨片可接管换挡，打方向会转入自主练习。
3. **自主练习**。看弯前投影和路面红白横线，先摆直车身制动，车速下降后逐挡降挡，入弯逐渐松刹车。想练降挡可以按 G 切手动，留意教练提示的下一挡。过弯心后回正方向，逐渐加大油门。

电脑端「设置 → 画面与声音 → 赛道信息」默认为精简。左上保留圈数与计时，刹车距离、目标挡位和入门转向键共用一条窄提示，路面保留发光的制动标记。教练的直道加速提示在 1.15 秒后收起。电脑上车速超过约 50 km/h 后，右上角只留暂停键，鼠标移到这里或用 Tab 聚焦即可展开。横屏座舱优先使用方向盘仪表，方向盘大幅转动时会临时补充正向挡位和速度，教练的手柄移到右后视镜下方。选「完整」可恢复常驻工具、最佳圈、详细提示和连接路面标记的引线。触屏沿用紧凑布局，按键位置固定。

首页「设置 → 驾驶辅助 → 弯前投影」默认开启。接近制动点时，琥珀色数字是到刹车点的距离。红色表示进入制动区，青绿色提示松刹或稳住速度。投影右侧的大数字是弯道目标挡。手动换挡时，等到出现「Q 降至 5 挡」或「LB 降至 5 挡」再拨一次。等转速回落后看下一条指令，避免一次拨到目标挡。自由驾驶沿用动态赛车线的速度参考，教练示范与学院短课按各自的练习目标提示。关闭投影后，动态赛车线和驾驶辅助仍按原设置工作。

教练示范和循线辅助不计最佳圈。首圈从静止起步，后续飞驰圈的制动点可能更早。练习方法参考 [Scott Mansell 的过弯分解](https://driver61.com/uni/corner-phases/)与 [Jolyon Palmer 对学习赛道的说明](https://www.formula1.com/en/latest/article/jolyon-palmer-why-drivers-never-stop-learning-at-races-like-zandvoort.6oVzXSwxqJTnnDZhX6Jaoz)。制动点、挡位和弯速由干地模型估算。短课留出分步操作的时间，完整圈示范根据当前车辆、轮胎、赛车线、坡度和高速下压力调整节奏。

### 怎样核对斯帕的示范圈速

打开[斯帕教练示范](https://gzt7815.github.io/gzone-track/?track=spa&activity=demo)，选 GZone 27。原厂带 24 kg 燃油和中性胎。车库的「轻油软胎」预设从 8 kg 燃油和软胎开始。轻点油门观看。第一次过线会显示「示范起步圈」，第二次过线后看左上方短暂出现的「示范飞驰圈」。在「完整」布局中也可以随时读取「教练上圈」。比较杆位请用飞驰圈。

[F1 2025 年比利时站排位成绩](https://www.formula1.com/en/results/2025/races/1265/belgium/qualifying)中 Norris 的杆位为 1:40.562。[FIA 分段成绩](https://www.fia.com/sites/default/files/2025_13_bel_f1_q0_timing_qualifyingsessionsectoranalysis_v01.pdf)为 30.005、42.579、27.978 秒。游戏计时点和赛道几何基于公开资料，分段仅作近似比较。用 [OpenF1 的车速、挡位和转速采样](https://api.openf1.org/v1/car_data?session_key=9935&driver_number=4&date%3E=2025-07-26T14:50:56.500Z&date%3C=2025-07-26T14:52:38Z)估计 2–8 挡的传动比，并检查关键弯速。一挡、胎温、油量及气动为游戏标定。内燃机高转速输出参考 [F1 对前一代动力单元的说明](https://www.formula1.com/en/latest/article/fia-unveils-formula-1-regulations-for-2026-and-beyond-featuring-more-agile.75qJiYOHXgeJqsVQtDr2UB)。

每次发布后的 `pace` 任务用正式站的 240 Hz 物理引擎跑圈，记录每段耗时、速度、刹车输入、偏线、出界、碰撞、油耗和胎况。教练只能发出驾驶指令。现实圈速只用于核对，计时和车身位置由游戏自己算出。

### 计时和实时赛车状态

- 左上方的蓝色圈次旁显示当前圈时间。下方三格是分段进度，排位消息、驾驶提示与赛车状态依次排列。
- 在练习、排位赛、显示设置和暂停菜单选择「个人最佳」或「教练」。教练用当前车型和起步调校，在独立线程里以 240 Hz 跑起步圈和飞驰圈。第一圈对比起步圈，此后对比飞驰圈。教练只作参考，无碰撞、尾流或排行榜记录。重叠时自动淡出。
- 时间差按同一里程计算，负值代表领先，正值代表落后。下方的速度差为自己减去参照车，另显示参照挡位、离下一个制动点的距离和制动压力。暂停后「复盘」可以按计时段查看教练的实际操作。
- 选择教练时仍会记录个人最快有效圈。自动循线、示范、复位、进出站等无效圈不更新记录。旧轨迹可以继续播放，仅新轨迹包含踏板与速度。
- 轨迹只保留在本机浏览器，按赛道、车型、驾驶等级和模式分开。换浏览器或清除站点数据后需重新跑圈。关闭时暂停显示和记录，已保存的最佳圈保留。存储不可用时只在当前驾驶中保留。
- 幽灵车和玩家赛车由同一套车身零件生成。用半透明表面、独立的轮胎转动和前轮转向呈现，个人为冰蓝色，教练为暖金色。参照车身按需下载，文件不可用时从同一模型现场生成。
- 在首页设置或暂停菜单切换「幽灵车」和「赛车状态」。驾驶中用 **J / 十字键 ↓** 切换幽灵车，用 **V / 十字键 ↑** 切换状态。状态默认关闭，打开后图示从上至下为前后轮，数字分别为胎面温度（℃）和已磨耗百分比。下方显示引擎温度、剩余油量、损伤最重的部件与电量。

### 基本操作

**手机驾驶**　进入赛道，横握手机并把屏幕朝向自己，点「体感转向」。按浏览器提示允许访问方向，握稳后像转方向盘一样左右转动。行驶中点「回正」可用当前握姿重新校准，在暂停菜单可切回左右键。镜头会随手机反向补偿，按键位置保持固定。手机平放、未授权或信号中断时可用左右键。

在首页「手机版设置 → 手机转向」或赛道暂停菜单可单独调整体感灵敏度（50%～200%）和死区（左右各 0°～6°）。默认灵敏度 100%，左右各 2.5° 内不打方向，转到 18° 满舵。直线容易跑偏就调大死区，入弯要转太多就调高灵敏度。改动自动保存在当前浏览器，「恢复默认」只重置这两项，不影响手柄和镜头补偿。

左手刹车，右手按住油门。右拇指可从油门滑到 BOOST 持续释放电能，或滑到 DRS 开关尾翼，再滑回油门。也可以用另一根手指独立操作。触屏驾驶按车速自动升降挡，只有专项教程的「加速升挡」「重刹与降挡」保留手动按键。触屏自由驾驶收起地图、操作提示和大块仪表，声音开关移至暂停菜单。

**电脑驾驶**　按住 W 起步，S 或空格制动，A / D 左右转向。也可用方向键或标准手柄。C 或手柄 X 在追尾、车顶、座舱和高位追尾之间切换，F 在自主驾驶或排位中重开飞驰圈，R 修复并原地回到赛道中心，M 控制声音，Esc 暂停。X 开关 DRS，按住 Shift 部署超车能量。暂停菜单可重新起跑、在练习中切换教程和返回主页。

入门辅助提供制动和方向辅助。橙色提示出现时按住对应方向，绿色提示出现时松开。「练习」辅助等级保留部分制动辅助和完整牵引力控制。标准驾驶需要自己刹车和转向，保留防抱死和中等牵引力控制。进阶关闭防抱死，拟真进一步关闭牵引力控制。后两档默认手动换挡。入门档也可以轻推摇杆示意转向，沿赛车线调整，反打可以主动修正。练习及更高等级完全由玩家决定方向。

首页「电脑版设置 → 键盘与手柄」的左摇杆推荐值为 8% 死区和「细腻」中心响应。松手时，蓝色死区内的推量不会产生转向输入。白色刻度代表摇杆推量，绿色条代表送给驾驶辅助之前的转向输入。调节时可以先试轻推和回中。摇杆自行偏移就加大死区，轻推过猛就调柔中心响应。点击「恢复摇杆推荐值」只重置这两项。旧存档中 5% 加「均衡」的组合会采用新推荐值，其他自定义组合沿用原设置。此后手动选回旧组合也可以保存。

首页「电脑版设置 → 键盘与手柄 → 操控响应」默认选用「顺滑」。转向在物理时钟上逐步建立，高速下给摇杆中段更多余量，回正与反打更快。键盘和触屏给油也会渐进。选「直接」可去掉额外平滑。两档共用车辆转向上限、轮胎抓地、制动和换挡保护。扳机、摇杆与按键的可视化和复盘保留原始操作，示范不套用玩家输入滤波。

首页「设置 → 驾驶辅助」可以分别设置防甩尾与牵引力控制，各有「关、微、弱、中、强」五档。防甩尾在带刹入弯时依据后轮侧偏和滑移减小后轴制动与反拖，收小过大的转向，保留主动反打。代价是同样的踏板行程可能需要更长的制动距离。牵引力控制在给油时限制后轮扭矩。想练习控制轻微侧滑，可以选标准驾驶，把防甩尾调至弱，牵引力控制保持中。转向幅度默认 110%，另有 100% 和 120% 可选。

按 L 切换全程、仅弯道或关闭赛车线。绿色可加速，黄色准备收油，红色提示制动。先用外侧入弯、内侧弯心和外侧出弯确定初始走线，再按可用路宽和车身余量，迭代降低整圈曲率平方积分。连续弯共用衔接段。坡度、横坡、车辆翼面设定和前后弯的加减速距离共同决定建议速度。这是干地近似走线，尚未对每辆车、每种胎况求最短圈时。静止出发从首次给油计时，飞驰圈从首次正向过线计时。撞墙、复位或中途更改辅助会取消当圈成绩。

四条轮胎的接地范围都越过白线外沿才判出界。压白线仍有效，只剩路肩接触则无效。弯中还会核对轮胎方向和白线分段，红色提示消失后计时栏仍会保留原因。判定依据为 [FIA 体育规则 B1.8.6](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_b_sporting_-_iss_09_-_2026-10-01.pdf#page=13) 和 [驾驶标准指南 D 节](https://api.fia.com/sites/default/files/2026_f1_driving_standards_guidelines.pdf#page=2)。游戏用轮胎接地范围近似，未模拟干事对避险、被挤出赛道或下一圈获利的个案裁决。最佳圈按赛道、车辆、等级与辅助设置保存在浏览器中。

键盘按 Q 降挡、E 升挡，或用手柄拨片接管 8 挡变速箱。每按一次请求一挡，快速连按会依次执行。制动中若下一挡会超转，该请求最多保留 0.34 秒，仍不安全则拒绝。升挡或暂停会清空等待中的请求。按 G 或 View 可在本次驾驶中切回自动。仪表中央显示当前挡位，接近升挡点时变紫。右侧为车速和转速，左侧为 DRS 状态和电量，下方红绿条表示制动和油门。

标准映射手柄产生有效输入后，主页、驾驶提示和暂停菜单会切换按钮图例。以 Xbox 为例，左摇杆转向，RT / LT 加速和制动，LB / RB 降升挡，View 切换换挡模式，A 开翼，B 超车，X 切视角，Y 复位，十字键左右分别控制声音和赛车线。Menu 开始驾驶或暂停，菜单用左摇杆或十字键选择、A 确定、B 返回，LB / RB 切页。能识别的 PlayStation 手柄使用对应图标。按键盘或触屏可切回来。

蒙扎按[赛道方的弯道说明](https://www.monzanet.it/tracciato-pista-monza/)和 [FIA 赛道图](https://www.fia.com/system/files/documents/doc_3_-_2026_monza_event_-_circuit_map_-_monza_2026.pdf#page=2)将 Alboreto 出口到第一组右左减速弯之前的中心线拟合为连续直道，避免简化 GPS 路线的折点把静止起步的赛车引向草地。全程仍由相同物理模型控制。

地形横坡影响重力分量和轮胎法向载荷。仪表显示低侧方向与角度，弯外侧较低时标为反倾。镜头部分跟随地形，车载视角的倾斜感更明显，方向盘输入不会直接让画面侧倾。

发动机声由车辆状态实时合成。V6 每两转点火六次，左右气缸组交替产生排气脉冲。实际燃油发动机功率影响排气强弱，升挡会短暂断火，降挡有补油声，收油时能听见泄压和不均匀的回响。调音参考了[雷诺对涡轮 V6 的说明](https://motorsport.nextgen-auto.com/en/formula-1/Renault-also-releases-2014-F1-engine-audio-mp3-file,62464.html)、Geoff Bremner 的[单车驶过](https://freesound.org/people/Geoff-Bremner-Audio/sounds/751867/)和[两段](https://freesound.org/people/Geoff-Bremner-Audio/sounds/752118/)[赛道录音](https://freesound.org/people/Geoff-Bremner-Audio/sounds/752264/)的频谱，以及 [OpenF1](https://openf1.org/docs/#car-data) 的 2025 年蒙扎排位赛转速和挡位数据。录音来自赛道旁，仅用于对比，游戏没有嵌入这些音频。

**基础震动（默认）**　只有着地的车轮压到路肩或草地才会触发手柄震动，每个物理步检查一次接触，短暂压过也会给马达至少 64 毫秒的起振窗口。持续压上时续振，回到路面后不再续振。路肩震感偏重，草地偏细。柏油路、砂石区、加速、换挡、转弯、重刹、锁死和碰撞都不会单独触发震动。

在电脑版[设置 → 键盘与手柄](https://gzt7815.github.io/gzone-track/?settings=controls)按一下手柄按键，选择「测试震动」可按当前强度试震 0.44 秒。强度为 0 时不会驱动马达。游戏优先使用双马达，兼容只提供单通道脉冲的设备。浏览器回报完成只能确认指令执行情况，实际手感仍需握住手柄确认。

**PS5 DualSense 拟真反馈（可选）**　在支持 [WebHID](https://developer.mozilla.org/zh-CN/docs/Web/API/WebHID_API) 的桌面浏览器中，先用 USB 数据线或蓝牙连接手柄，在「键盘与手柄」里按一下手柄按键，再用鼠标点「连接 DualSense」，选中驾驶用的手柄。当前页会显示 USB 或蓝牙。未授权、输出失败或格式不支持时保留标准输入和基础震动。若有多只同型号手柄，请先只保留一只。刷新或断连后需要重新连接。

- **L2 刹车**　轻压后阻力逐渐增加。额外的受力点随前轮剩余抓地、刹车温度、制动分配和压力调校移动。防抱死实际介入时，按住的 L2 会脉动。
- **R2 油门**　前段保留弹簧回弹，后段轻微加力。牵引力控制实际限扭时，按住的 R2 会有更快的脉动。关掉辅助后，仍能从握把感到轮胎滑动。
- **握把**　前轮滑动偏细，后轮滑动偏重。路肩起伏、草地、砂石、换挡和底盘触地各有反馈。光滑柏油上平稳行驶时保持安静。

握把、L2、R2 三项可以分别测试和关闭，强度保存在当前浏览器。预览图按扳机行程从左到右显示十区基础阻力，白框跟随当前按压位置。每次扳机测试持续 2.5 秒，再点一次可提前结束。暂停、切到后台或返回车库时释放反馈。阻力曲线是游戏调校值，未用实车踏板力标定。手柄反馈只读取车辆状态，不修改驾驶输入或复盘记录。

新存档默认开启「自适应」，已有画质选择继续保留。可在[设置 → 画面与声音](https://gzt7815.github.io/gzone-track/?settings=display)切换。自适应以 60 FPS 为目标，起步最多绘制约 160 万像素，在连续慢帧时降低三维画面分辨率，稳定后再逐步回升。暂停可看当前分辨率和近期帧率。仪表、驾驶输入与 240 Hz 物理步长独立于三维画面分辨率。

「追尾距离」可选近景和远景。正常驾驶时，跟车距离和视野角度固定，加速、收油、制动、换挡和连续转向都不会让镜头推拉。进站换胎时仍有独立的维修镜头。

「动态模糊」可选标准、增强、关闭。系统请求减少动态效果时，未设置过这项的玩家默认关闭。超过 90 km/h 后，路面和护栏沿行驶方向拉出拖影，一直增强到 342 km/h。标准档覆盖近处 60 米，增强档延伸到 78 米。镜头不随加速变焦。转弯时内侧减弱，外侧保留速度感。中央视野、远景、车辆、刹车牌、仪表和提示保留清晰度。重刹、明显侧滑和进站时关闭。只处理当前画面，不叠加上一帧。性能检测沿用当前的动态模糊设置。

「流畅」开场从约 52 万像素的三维画面起步，连续稳定至少 6 秒后逐级提升，最高约 115 万像素。小窗口不额外放大。关闭多重采样以减少核显带宽占用，轮廓会有更多锯齿。后视镜共用 560 × 80 的实时画面，主视角和后视镜分别筛选可见车辆。远车提前切换到简化模型，周边动态模糊每侧的采样次数减半，仍保留车身、制动提示和前方视野。完成帧率持续偏低、分辨率控制器下调两级时，后视镜目标更新频率从约 16 次降至约 11 次每秒，距自己 6.8 米内的对手仍保留完整细节，其他车辆更早使用简化模型。帧率恢复稳定后会自动回升。流畅档减少车身曲面、座舱衬垫和旋钮的细分，胎肩断面不变，轮胎圆周从 64 段减为 48 段。复用车身和车阵时会核对画质，展厅仍使用完整细节。所有车继续按相同的规则参与比赛。主视角和后视镜分开检查成组的静态赛道网格，只裁掉完全在视野外的首尾区段。会随撞击移动的护墙不参与这一步。路面贴图的各向异性过滤上限为 4 倍，草地、树叶和看台观众为 2 倍。刹车距离牌沿用原有采样设置。现代方向盘和经典赛车仪表在进场时各自准备一张数字和文字贴图。车速、转速、挡位和换挡灯变化时只更新显示参数。

[蒙扎单人追尾起步检测](https://gzt7815.github.io/gzone-track/?benchmark=launch&track=monza&mute=1&blur=off)和[巴林 12 车座舱起步检测](https://gzt7815.github.io/gzone-track/?benchmark=launch&track=bahrain&size=12&camera=cockpit&mute=1&blur=off)会在同一场景中对比首次出发和重开，分别记录放行后前 5 秒和后 10 秒。也可选 [MP4/4 座舱](https://gzt7815.github.io/gzone-track/?benchmark=launch&car=mp44&track=bahrain&camera=cockpit&mute=1&blur=off)。请保持窗口位于前台。

「性能检测」用原厂 GZone 27 在斯帕重复起步和过 1 号弯，自适应、流畅、原生、超采样四档分别测追尾和座舱。每项预热 1.8 秒后统计约 8 秒，只计至少有一帧通过 WebGL 完成确认的刷新时刻，同一次刷新收到多个回执只记一次。最多允许三帧在途。显卡队列已满时继续接收输入和推进模拟，下一次提交会使用最新的驾驶状态。后台标签页重新采样，窗口大小变化后重新开始。FPS 反映画面完成速率，P95 是 95% 的帧间隔不超过的毫秒数，越低越稳定。自适应和流畅两行分别显示每个机位的末帧分辨率。鼠标悬停可查看帧数、末帧主画面绘制量、实际多重采样和超过 100 毫秒的帧间隔次数。切换抗锯齿时单独重建设备，准备时间不计入采样。以两种机位都能达到的档位给出建议。结果只显示在本页，需点击应用才更改画质。可直接打开[当前窗口检测](https://gzt7815.github.io/gzone-track/?benchmark=1)或[按屏幕像素检测](https://gzt7815.github.io/gzone-track/?benchmark=screen)，后者依旧在窗口中显示，受浏览器像素比和画质上限限制。检测结果不代表显示器实际扫描输出，也不代表所有赛道、车流和持续高负载的表现。

[斯帕 12 车座舱长测](https://gzt7815.github.io/gzone-track/?benchmark=stint&mute=1)只按需加载。原厂 GZone 27 从中游起步，使用流畅画质、当前动态模糊设置和自动驾驶，按屏幕像素预算连续采样约 10 分钟。每两分钟汇总 FPS、P95 和超过 100 毫秒的间隔，跨段的慢帧完整计入开始段。另外记录浏览器调度频率、主画面平均三角形数，以及模拟、仪表和提交画面的同步用时占比。提交画面包含驱动等待，不能直接当作显卡利用率。超过 100 毫秒的完成帧间隔会区分是否同时出现了超过 100 毫秒的浏览器回调间隔，两者同时发生不足以判定具体原因。请保持窗口可见且大小不变，切到后台或调整窗口后会重新开始。按 Esc 可提前退出。不会改动存档、圈速或画质。为分辨周边动态模糊的开销，可用[关闭动态模糊的同场长测](https://gzt7815.github.io/gzone-track/?benchmark=stint&mute=1&blur=off)做对照。短测也可在检测网址末尾加 `&blur=off`，只对这次检测生效。

座舱视角可以看到前轮、悬挂、碳纤维保护架、两侧实时后视镜、换挡灯和方向盘仪表。手套握在方向盘两侧，转向时手腕跟随握把，前臂向驾驶员一侧弯折。

自适应、原生和超采样请求多重采样抗锯齿，原生模式上限 840 万像素。首页「设置 → 画面与声音」可选「超采样」或「流畅」，也能设置默认视角。追尾默认采用近景，在同一处将「追尾距离」切到「远景」可恢复原有取景。每个车轮的立柱随轮心转向，轮胎独立滚动。干胎的红、黄、白标识分别对应软、中、硬配方。胎冠和侧壁共同形变，轮速、磨耗、起泡和刹车锁死角度影响胎面外观。磨痕位置由物理状态驱动，纹理是程序绘制的示意。草地和砂石分别降低轮胎抓地并在接地点施加阻力，单侧驶入会改变车身朝向。轮胎沾泥后需要一段距离才能恢复抓地。暂停菜单可回看最近一条操控提示。

赛道里程按水平投影计算。渲染和轮胎采样共用路肩及外侧铺装边界。发车直道的细小起伏横跨路宽，第三段保留独立颠簸区。护墙参考 [FIA 赛道附录 O 第 7.8 节](https://api.fia.com/system/files/documents/appendix_o_2026_published_23122025.pdf#page=21)和[防护设施分类](https://www.fia.com/circuit-safety)。发车直道用混凝土墙，沿线有钢护栏，弯外留出较宽缓冲区，并按位置放置捆扎轮胎或吸能模块。游戏按局部护墙法线和撞击速度近似计算回弹、擦碰和翼面损伤，软质护墙有短暂形变。系数为游戏调校值，未复现实车碰撞试验。

如果浏览器无法启用 WebGL 2，试车场会自动改用轻量俯视画面。按 C 可切换远近；车辆、路面抓地、辅助开关和单圈计时与三维模式共用同一套逻辑。试驾途中若三维画面中断，系统会暂停当前圈并切为轻量画面，点击「继续驾驶」可从原位接着跑；手柄回中并松开扳机后才重新接管。展厅仍需要 WebGL 2。

### 分站资料

真实分站参照不同年份的公开资料。公开高差和坡度极值用于约束高程曲线，参见 [F1 各赛道高程图](https://www.formula1.com/en/latest/article/highs-and-lows-which-f1-track-has-the-most-elevation-changes-.7I9JEcBw3R2AqXbnJ6hyvc)。纵坡和横坡参与重力分解与车身姿态，路肩分内外侧、宽度和高度，轮胎逐轮判断接地材质。中间高程点、各弯横坡、路肩断面、分段、开翼区、防护设施、建筑尺寸和位置均含估算。没有逐米测绘，不能视为特定赛季的精确复刻。

| 分站 | 标定依据 | 游戏内地形及参照物 |
| --- | --- | --- |
| 上海 | [赛道宽度](https://auto.sina.com.cn/news/2003-06-06/38463.shtml)、[FIA 纵坡](https://www.fia.com/sites/default/files/media_kit_-_chinese_gp.pdf#page=14)、[组合路肩](https://www.fia.com/system/files/decision-document/2025_chinese_grand_prix_-_race_directors_event_notes_v2.pdf#page=7) | 高差约 7.4 米，T2 坡顶、T12–13 逐渐变化的倾斜弯道、跨线廊桥、[灯笼式主看台与荷叶顶侧看台](https://english.jiading.gov.cn/2013-07/12/c_709347.htm) |
| 蒙扎 | [赛道宽度](https://www.monzanet.it/en/circuit/)、[赛道官方弯道介绍](https://www.monzanet.it/tracciato-pista-monza/) | 高差约 12.8 米，Lesmo 到 Ascari 之间的低点、旧高速环线下穿段、公园阔叶林、[悬挑领奖台和玻璃包厢](https://www.monzanet.it/en/evento/monza-circuit-experience-5-2/2025-12-13/)、[看台分布](https://www.monzanet.it/wp-content/uploads/2025/05/GP_F1_2025_LISTINO_PREZZI_05_12-1.pdf) |
| 红牛环 | [赛道官方坡度](https://www.redbullring.com/en/events-tickets/formula-1/formula-1-circuit/)、[FIA 赛道资料](https://api.fia.com/sites/default/files/spg2024_0060_f1_mediakit_2024_eng_a4_300dpi_240625_view_tisc_0.pdf#page=3) | 按 2025 年 4.326 公里标定，高差约 65 米，T3 前爬坡、T4 反向横坡、山坡针叶林、[钢牛和翼形屋顶](https://www.redbullring.com/en/history/) |
| 斯帕 | [耐力赛看台和山顶看台](https://www.spa-francorchamps.be/en/news/325_the-endurance-grandstand-and-terraces-are-open-to-the-public)、[三号弯铺装区](https://www.spa-francorchamps.be/en/news/248_workingprogress)、[比赛照片](https://www.raceteq.com/articles/2025/07/2025-belgian-f1-gp-gallery) | La Source 下坡段看台与维修区、Raidillon 山顶看台、红黄路肩和左侧沥青缓冲区。铺装区越线同样影响有效圈 |
| 银石 | [分站图](https://www.silverstone.co.uk/sites/default/files/pdf/British%20Grand%20Prix%202025%20Map.pdf)、[Wing 大楼](https://www.silverstone.co.uk/news/silverstones-75-year-journey-f1-1950-vs-2025)、[酒店连桥](https://www.silverstone.co.uk/news/silverstone-bridges-gap-connect-trackside-hotel-international-conference-and-exhibition-centre) | 主直道多折屋顶、80 米跨线廊桥和酒店、平缓的远景 |
| 英特拉格斯 | [赛事看台分区](https://f1saopaulo.com.br/en/stands/)、[旗帜](https://f1saopaulo.com.br/en/noticias/for-the-world-to-see-interlagos-raises-the-flags-of-sao-paulo-and-brazil-in-f1/) | 左侧车库、塞纳 S 弯和上坡段看台、城市轮廓 |

## 排位赛

首次进入时设置 1 至 16 字的公开车手名。首字用文字或数字，其余可用文字、数字、空格、点、短横线和下划线。不要使用真实姓名。可选随机起名或稍后设置。车手名保存在当前浏览器，沿用原排位昵称。点首页右上角头盔或「设置 → 修改车手名」可改名。浏览器禁止存储时只在当前页面有效。

打开[排位赛](https://gzt7815.github.io/gzone-track/?rank=1)就能看全服圈速排行。选择赛道和参赛车辆后可直接出发，未命名的访客会在出发前收到提示。选车时可以在「车辆调校」中换干胎。

点「飞驰圈」会从最后一弯前开始，赛车自动转向、制动、换挡和加速。可以提前按住油门，等绿色「现在接管」出现后自己开。起终点线前不启动圈表，也不记入分段和最佳圈。接管后恢复自己的辅助与换挡方式。需要重试时按 F 或暂停后点「重开飞驰圈」。普通出发和暂停菜单里的「静止起步」仍然保留。自由驾驶中也可使用，正赛和教学示范中不提供。

- 过线时自动提交有效圈。四轮出界、碰撞、复位、进站和出站等无效圈不能上榜。练习与生涯成绩独立。
- 点整圈、S1、S2、S3 可分别查看[最快单圈和三个计时段](https://www.formula1.com/en/latest/article/f1-glossary-p-t.GBhLQtpeu9b8LrK5VM0F1)的车手、车型、用胎、用时与差距。三段取自各站实际计时线，整圈较慢时也能刷新某一段。理论最佳是三个纪录之和，可能来自不同车手和不同圈。
- 默认全车型，每名车手在各榜只出现一次。「全部车型」可单独筛选。旧版六种调校归入 2025 规格，保留已有整圈记录，缺失的分段不推算。每项纪录单独保留当时的昵称、车型和轮胎。红色代表软胎，黄色代表中胎，白色代表硬胎，旧记录缺少轮胎资料时显示「未知」。
- 排行榜显示名次、昵称、轮胎、用时和相对首名的秒差。每页 50 条，页面可见时每 30 秒更新一次，也可手动刷新。
- 游戏由 GitHub Pages 提供，成绩由 [ChatGPT Sites 上的计时接口](timing/)存储。无需登录 GitHub。车手身份由当前浏览器生成，同名玩家可以分别上榜，换浏览器或清除站点数据会产生新身份。提交需要联网，失败时会提示。服务端会检查绑定车型的单次计时凭证、12 个等距检查点与赛道三段用时的一致性、总和及成绩范围，无法完全排除篡改客户端的行为。

<details>
<summary>排位赛天气与计时规则</summary>

每位车手可以在排位赛出发区选择「随机天气」「仅干地」或「仅雨战」，也可在「设置 → 驾驶辅助 → 排位赛天气」切换。两处共用当前浏览器的个人偏好，刷新和换站后仍然保留。默认使用随机天气。

确认排位出发、按 F、点「重开飞驰圈」或「静止起步」都会沿用个人选择。随机天气按各站概率重抽，仅干地始终使用干地调校，仅雨战每次重抽地湿、小雨或大雨。切换榜单、继续跑下一圈、进站或复位不会改变天气。练习、学院和生涯保留原有路况。

#### 24 站雨战概率

按 [2027 赛历](https://www.formula1.com/en/racing/2027)取当地大奖赛排位所在月份。迈阿密取 5 月，[匈牙利排位在 7 月 31 日](https://www.formula1.com/en/racing/2027/hungary)，取 7 月。每次出发的默认概率等于 **当月平均降水日数 ÷ 当月日数**，四舍五入到 0.1 个百分点。用日降水量至少 1 毫米的长期频率模拟游戏天气，无法据此预测排位那一小时是否下雨。

气候基准期为 1991–2020 年。18 站选用 [WMO 气候常年值](https://www.ncei.noaa.gov/products/wmo-climate-normals)中距赛道约 40 公里以内最近的可用站点，表中列出[原始数据表](https://www.ncei.noaa.gov/archive/accession/0253808/data/0-data/data-composite-primary-parameters-min24/wmo_normals_9120_DP01_min24.csv)的站号。另 4 站用各国气象部门发布的同口径站点资料。巴库和卢赛尔用 [Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api) 提供的 [Copernicus ERA5](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels?tab=overview) 格点再分析资料补齐。按赛道起点坐标和当地日期统计 30 年中降水量达标的天数，除以 30 得到月均天数。格点和邻站与赛道实况有差别。

| 赛道（历史天气） | 月份 | 气象站或格点 | 月均降水日 | 游戏默认 | 排位遇雨或湿地 / 场次（年份后两位） |
| --- | --- | --- | ---: | ---: | ---: |
| [巴林](https://f1weathers.com/en/circuit/bahrain) | 3 月 | 巴林国际机场 41150 | 2.5 | 8.1% | 0/9 |
| [吉达](https://f1weathers.com/en/circuit/jeddah) | 3 月 | 吉达国际机场 41024 | 0.4 | 1.3% | 0/5 |
| [墨尔本](https://f1weathers.com/en/circuit/albert_park) | 4 月 | 墨尔本奥林匹克公园 95936 | 7.0 | 23.3% | 0/7 |
| [铃鹿](https://f1weathers.com/en/circuit/suzuka) | 4 月 | 津市 47651 | 8.9 | 29.7% | 1/7（18） |
| [上海](https://f1weathers.com/en/circuit/shanghai) | 4 月 | 上海宝山 58362 | 8.0 | 26.7% | 0/5 |
| [迈阿密](https://f1weathers.com/en/circuit/miami) | 5 月 | 劳德代尔堡机场 74783 | 8.5 | 27.4% | 0/5 |
| [蒙特利尔](https://f1weathers.com/en/circuit/villeneuve) | 5 月 | [蒙特利尔特鲁多机场](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7025251&dispBack=0&searchMethod=contains&searchType=stnName_1991&txtStationName_1991=montreal) | 10.3 | 33.2% | 2/7（22、23） |
| [摩纳哥](https://f1weathers.com/en/circuit/monaco) | 6 月 | 尼斯 07690 | 3.8 | 12.7% | 0/8 |
| [波尔蒂芒](https://f1weathers.com/en/circuit/portimao) | 6 月 | [萨格里什，葡萄牙 IPMA](https://www.ipma.pt/opencms/bin/file.data/climate-normal/cn_91-20_SAGRES.pdf#page=2) | 0.7 | 2.3% | 0/2 |
| [银石](https://f1weathers.com/en/circuit/silverstone) | 7 月 | Church Lawford 03544 | 9.0 | 29.0% | 3/10（22、23、24） |
| [红牛环](https://f1weathers.com/en/circuit/red_bull_ring) | 7 月 | [Zeltweg，GeoSphere Austria](https://klimaportal.geosphere.at/klimamittelwerte_1991_2020.html) | 11.4 | 36.8% | 1/11（20） |
| [斯帕](https://f1weathers.com/en/circuit/spa) | 7 月 | Spa La Sauvenière 06490 | 12.4 | 40.0% | 4/9（18、21、23、24） |
| [亨格罗林](https://f1weathers.com/en/circuit/hungaroring) | 7 月 | 布达佩斯 Pestszentlőrinc 12843 | 7.6 | 24.5% | 2/9（18、24） |
| [蒙扎](https://f1weathers.com/en/circuit/monza) | 9 月 | 米兰利纳特 16080 | 5.3 | 17.7% | 0/9 |
| [马德里](https://f1weathers.com/en/circuit/madring) | 9 月 | 马德里巴拉哈斯 08221 | 2.9 | 9.7% | 0/1 |
| [巴库](https://f1weathers.com/en/circuit/baku) | 9 月 | ERA5 40.25°N 49.75°E | 95/30 | 10.6% | 1/8（25） |
| [伊斯坦布尔](https://f1weathers.com/en/circuit/istanbul) | 10 月 | Şile 17610 | 8.5 | 27.4% | 2/2（20、21） |
| [新加坡](https://f1weathers.com/en/circuit/marina_bay) | 10 月 | 樟宜机场 48698 | 12.0 | 38.7% | 1/7（22） |
| [奥斯汀](https://f1weathers.com/en/circuit/americas) | 10 月 | 奥斯汀伯格斯特龙机场 74745 | 5.2 | 16.8% | 0/8 |
| [墨西哥城](https://f1weathers.com/en/circuit/rodriguez) | 10 月 | Tacubaya 76680 | 8.5 | 27.4% | 0/8 |
| [圣保罗](https://f1weathers.com/en/circuit/interlagos) | 11 月 | [圣保罗 Mirante de Santana 83781](https://portal.inmet.gov.br/noticias/balan%C3%A7o-em-novembro-s%C3%A3o-paulo-registrou-chuvas-abaixo-da-m%C3%A9dia) | 11.0 | 36.7% | 4/8（18、22、24、26） |
| [拉斯维加斯](https://f1weathers.com/en/circuit/vegas) | 11 月 | 拉斯维加斯机场 72386 | 1.1 | 3.7% | 1/4（25） |
| [卢赛尔](https://f1weathers.com/en/circuit/losail) | 12 月 | ERA5 25.50°N 51.25°E | 58/30 | 6.2% | 0/5 |
| [阿布扎比](https://f1weathers.com/en/circuit/yas_marina) | 12 月 | 阿布扎比机场 41217 | 2.4 | 7.7% | 0/9 |

最后一列仅供对照，不参与抽签。按 2018–2026 年同一赛道实际举办的排位逐场统计，含同赛道双站，排除练习、冲刺排位和正赛。以 [F1 Weather](https://f1weathers.com/en/archive) 记录的连续降雨至少 10 分钟为准，另计多车使用半雨胎或全雨胎的湿地排位。用 [OpenF1 的用胎与天气数据](https://openf1.org/docs/) 核对 2023 年以后的记录并补齐 2026 年最后三站。补计的湿地场次包括 [2018 斯帕](https://www.formula1.com/en/latest/article/what-the-teams-said-qualifying-in-belgium-2018.4OptEdIzDaOkykYoKaOYAQ)、[2022 新加坡](https://www.formula1.com/en/latest/article/leclerc-claims-pole-position-by-0-022s-from-perez-in-stunning-wet-dry.1VYcL6oJ34e4vHUpdJtDca)、[2023 斯帕](https://www.formula1.com/en/latest/article/what-the-teams-said-qualifying-in-belgium-2023.7IR6HQs7hSvvhS8IRZUg0a)、[2023 银石](https://api.openf1.org/v1/stints?session_key=9122&compound=INTERMEDIATE) 和 [2024 银石](https://api.openf1.org/v1/stints?session_key=9554&compound=INTERMEDIATE)。短时阵雨可能不在统计内，例如 [2023 圣保罗 Q3](https://www.formula1.com/en/video/2023-sao-paulo-gp-qualifying-piastri-runs-off-track-at-turn-12-as-rain-hits-interlagos-in-q3.1781571569922792783)。

默认表和抽签算法见 [climate.js](timing/worker/climate.js)。触发后再独立抽取地湿 25%、小雨 50%、大雨 25%。地湿和小雨使用绿标半雨胎，大雨使用蓝标全雨胎，遵循 [倍耐力的用胎说明](https://www.pirelli.com/tyres/en-au/motorsport/car/formula-1)。

#### 更新气候

活动管理员可在[赛道气候](https://apex-formula-timing.gongzhentao7815.chatgpt.site/events/climate)调整各站的随机雨战概率。调整从下一次随机天气出发或重开生效，不影响选择仅干地或仅雨战的车手。

活动管理员可在[内测资格](https://apex-formula-timing.gongzhentao7815.chatgpt.site/lab/players)登记邮箱或生成独立内测码，再将[内测网页](https://gzt7815.github.io/gzone-track/beta/)分享给车手。邮箱方式只核对输入值与名单，知道该地址的人也能使用它。需要保密时请为每位车手发放单独的随机码。几位车手共用一枚码时，勾选「多人共用」。此时按浏览器区分成绩和车损，请各自在固定浏览器参赛。清除站点数据或换浏览器将获得新的车手身份。撤销后旧凭证失效，再次开通需要重新验证。两种资格都只允许游玩，不能管理名单、发布活动、调整气候或审核投稿。管理员仍可使用原有的 ChatGPT 登录。

可修改一站或多站后一起保存。概率允许 1%–99%，最多一位小数。留空或点击「恢复」再保存，即回到默认值。仅保存有差异的站点，更新默认表时未调整的站点自动跟随。

管理接口与页面同址。登录后用 `GET /events/climate` 携带 `Accept: application/json` 读取 `revision`、`baseline` 和 `overrides`。同源 `POST` 发送 JSON，格式如 `{"revision":3,"changes":{"interlagos":42.5,"spa":null}}`，版本号取刚读取的值。只改传入的赛道，`null` 清除调整。任一数据无效整批拒绝，版本冲突返回 409，请重读后编辑。调整不需要重新发布游戏。

#### 车辆、计时与排名

进入赛道后画面变灰，赛会提示「本场为雨战」。提示结束才开始接收驾驶输入。车辆基于各自底盘切换到固定的雨战调校，进站也只能换同类胎，DRS 和主动翼直道模式关闭。翼角、车高与制动平衡的方向参考 [McLaren 比利时站工程笔记](https://www.mclaren.com/racing/formula-1/2023/belgian-grand-prix/the-engineering-room/) 和 [车队技术手册](https://www.mclaren.com/racing/formula-1/playbook/)，具体数值由游戏标定。干地再出发会恢复已选调校。

第一次遇到雨战后，当前浏览器解锁雨战榜。总榜每位车手只占一席，也可单独看地湿、小雨和大雨，支持车型与分段筛选。个人幽灵车按路况保存。湿地成绩不写入干地榜或现有刷圈活动。在线雨战凭证绑定车手、赛道、车型和实际路况，重开时换发。若计时服务超时或断网，照常使用个人天气选择，本场不上传。随机天气优先沿用当前页面上一次收到的该站随机概率，尚未收到过则使用内置默认值。

</details>

## 生涯模式

分站人机比赛。可以从下一站继续，也可重跑指定分站。前十名依次获得 25、18、15、12、10、8、6、4、2、1 分。同分先比较胜场，再依次比较第二名、第三名等次数。每站只计算一次，重跑时只有玩家名次提高才替换整站排名。退赛不计分。生涯进度保存在当前浏览器。

[直接进入比赛设置](https://gzt7815.github.io/gzone-track/?race=1) · [斯帕短赛](https://gzt7815.github.io/gzone-track/?race=1&track=spa&distance=3&size=8&level=club) · [红牛环完整正赛](https://gzt7815.github.io/gzone-track/?race=1&track=spielberg&distance=100%25&size=12&level=sport)

选好赛道、车和起步配方，再选赛程、阵容、对手水平和发车位。可选 3、5、10 圈或分站全程的 25%、50%、100%，百分比向上取整。共 4、8 或 12 辆车，包含自己的赛车。入门、进阶、专家改变电脑车的节奏，首页的个人辅助设置继续生效。先在「换胎演示」里查看本车车位、千斤顶和四轮换胎动作。

| 时机 | 键盘 | 手柄 | 触屏 |
| --- | --- | --- | --- |
| 发车格，按住至五盏灯熄灭 | W | RT | 油门 |
| 预约或取消进站 | I | 按下右摇杆 R3 | 进站或取消 |
| 提前或推迟一圈 | [ / ] | 右摇杆左 / 右 | − / + |
| 切换下次要用的干胎 | T | 预约后右摇杆上 / 下 | 点轮胎名称 |
| 查看排名、圈数、进站次数和差距 | Esc | 菜单键 | 暂停 |

- 右下角显示当前胎种、四轮中最高的磨耗和剩余油量。换胎键显示下一套轮胎。短赛压缩磨耗周期，倍率显示在赛前说明中，长赛按行驶距离、轮胎负荷、滑移和温度计算。游戏允许自选停站策略，未模拟强制干胎配方规则或加油。
- 可提前预约，也可对准标有 PIT IN 的支路自行驶入。进入支路后系统接管减速和停车，按本站的 60 或 80 km/h 限速行驶。进站及出站圈均不计最佳圈。亚斯码头的出口会经过一号弯下方的通道。
- 停车换胎标定为 2.70 秒，进出站、减速和等待安全放行另算。每队 16 人，四个轮位各由风炮手、拆胎手与装胎手协作，另有前后千斤顶手和两名车身稳定员。换胎演示可放大、切换全景与前后轮特写、暂停和选择 1×、0.5×、0.25× 回放。四个轮位分别反馈拆轮、风炮与锁定状态，落车后还需等待安全放行。演示和实战共用换胎进度，分工参考[车队对轮胎组和前后千斤顶的介绍](https://www.mercedesamgf1.com/news/box-box-pitstop-explained)。
- 玩家沿用四轮物理模型。电脑对手按赛车线、抓地力、燃油、车距和空间选择目标速度与横向位置，采用简化动力学。被套圈时电脑车会找安全直道让行。玩家遇到蓝旗时看后视镜，在安全处留出路线。关闭辅助制动后，需要自己控制跟车距离。
- 完整排名留在暂停页和结算页。相邻车差按同一位置的通过时间估算。进出站圈不计最佳圈。领先车达到圈数后出示方格旗，被套圈者下一次过线完赛。按你冲线时的比赛状态结算。赛后可查看单圈遥测复盘，未记录整场三维录像。

### 正赛里程和维修区

发车格、计时线、维修区限速线与停车位各自独立。下表以六站为例，按 2025 年标称圈长乘以全程圈数，再减去公布的比赛里程，估算发车线到计时线的间隔。其中两站改用 2026 年赛会签证的直接数值，[红牛环为 119.7 米](https://www.fia.com/system/files/decision-document/2026_austrian_grand_prix_-_competition_visa.pdf#page=4)，[斯帕为 122 米](https://www.fia.com/system/files/decision-document/2026_belgian_grand_prix_-_competition_visa.pdf#page=4)。[红牛环赛会图](https://www.fia.com/system/files/decision-document/2026_austrian_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2)将第一段列为 1,215 米，第二段列为 1,697 米，所以第二计时线在 2,912 米。各车从自己的格位起步。维修区方向参考能取得的赛事图纸与公开地图。分流点、进出站曲线、通道宽度、车位和建筑退距按游戏坐标估算。各站均留出 12 个服务车位。

| 分站 | 圈数 | 2025 公布里程 | 游戏发车线间隔 | 维修区参照 |
| --- | ---: | ---: | ---: | --- |
| [上海](https://www.formula1.com/en/racing/2025/china) | 56 | 305.066 km | 190 m | [右侧](https://www.fia.com/system/files/decision-document/2025_chinese_grand_prix_-_race_directors_event_notes_v3.pdf) |
| [蒙扎](https://www.formula1.com/en/racing/2025/italy) | 53 | 306.720 km | 309 m | [右侧](https://www.fia.com/system/files/decision-document/2025_italian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_and_red_zones.pdf) |
| [红牛环](https://www.formula1.com/en/racing/2025/austria) | 71 | 307.018 km | 119.7 m | [右侧](https://www.fia.com/system/files/decision-document/2025_spielberg_event_-_circuit_map_-_spielberg_2025_0.pdf) |
| [斯帕](https://www.formula1.com/en/racing/2025/belgium) | 44 | 308.052 km | 122 m | [右侧](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf) |
| [银石](https://www.formula1.com/en/racing/2025/great-britain) | 52 | 306.198 km | 134 m | [右侧](https://www.fia.com/system/files/decision-document/2025_british_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones_.pdf) |
| [英特拉格斯](https://www.formula1.com/en/racing/2025/brazil) | 71 | 305.879 km | 60 m | [左侧](https://www.fia.com/system/files/decision-document/2025_sao_paulo_grand_prix_-_race_directors_event_notes_.pdf) |

### 各站周边环境

[24 站排位与正赛录像对照](ROUTES-LICENSE.md#onboard-references)记录了各站参考的弯位、年份和播放时间。实拍可用于判断转向顺序、路肩和地标位置，弯道半径、坡度和建筑尺寸仍有估算成分。

24 站的地形参考 [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 的 Skadi 高程网格。游戏将约 1 角秒间隔的采样与赛道边缘衔接，再用分方向的远处高程画出山脊。网格适合表现山谷与坡地，无法量出路肩和路面横坡。参见[地形数据说明与许可](TERRAIN-LICENSE.md)。

建筑轮廓、水域、林地、树列和河道参考 [© OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright) 的公开地图，参见[地物数据与 ODbL 许可](PLACES-LICENSE.md)。道路、缓冲区、车库和分站地标优先保留，冲突的地物会被裁减。用地图中已有的高度或层数估算立面，缺失时按用途和占地补齐。林地内的单棵树、建筑外观、天际线和观众由游戏生成，地图年份与比赛日布置也可能不同。

巴林、吉达、新加坡、拉斯维加斯和卢赛尔采用夜赛照明，亚斯码头采用黄昏光线，其他站为白天。场景采用固定光照气氛，未按未来开赛时刻模拟。各站旗帜图形源自 [flag-icons](https://github.com/lipis/flag-icons)。

发车格、车库和看台沿赛道分段落地。路面保留沿参考走线绘制的旧胎迹。旧胎迹只作视觉提示，当圈抓地力由物理系统另行计算。

- [FIA 蒙扎赛前资料](https://www.fia.com/sites/default/files/2017_italian_preview.pdf#page=1)记录了 4、8、11 号弯的吸能模块。
- [FIA 奥地利赛前资料](https://www.fia.com/sites/default/files/2017_austrian_preview.pdf#page=1)记录了 4、7、8 号弯的轮胎墙。按 [2024 年赛道调整说明](https://www.fia.com/news/f1-ringing-changes-how-fia-finding-limit-red-bull-ring-thanks-key-circuit-updates)，9、10 号弯出口左侧路肩后接 2.5 米砂石带，1、3、4、6 号弯也缩短了白线到砂石的距离。
- 卢赛尔的 T1–5、T12–15 出口按 [FIA 2024 年卡塔尔站说明](https://www.fia.com/sites/default/files/decision-document/2024%20Qatar%20Grand%20Prix%20-%20Race%20Director%27s%20Event%20Notes%20.pdf#page=6)铺设 2 米砂带。[2025 年修订](https://www.fia.com/system/files/decision-document/2025_qatar_grand_prix_-_race_directors_event_notes_v3.pdf#page=7)增加 T6、T10 右侧和 T16，T14 起点提前。新增带宽沿用 2 米估计，T14 提前量按车载估算。
- [FIA 中国站赛会说明](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_race_directors_competition_notes_.pdf#page=8)提及上海 7 号弯左侧的轮胎墙。
- 直道多留草地，弯外按位置安排砂石床或沥青缓冲区。铺装参考上海 [T2](https://www.fia.com/sites/default/files/2017_china_preview.pdf#page=1) 和 [T12](https://www.fia.com/sites/default/files/decision-document/2024%20Chinese%20Grand%20Prix%20-%20Race%20Director%27s%20Event%20Notes.pdf#page=5) 以及[蒙扎两组减速弯的逃生通道](https://www.fia.com/sites/default/files/decision-document/2024%20Monza%20Event%20-%20F2%20Event%20Notes.pdf#page=6)。仅近似铺装材质和范围，未完整重建绕桩通道。

## 练习模式中的专项教程

从「练习模式 → 专项教程」进入。单车练习依次是加速升挡、高速弯、重刹与降挡、连续 S 弯、完整飞驰圈。多车练习设置稳定跟车、直道尾流、抽头超车、一圈竞速。短关卡从固定位置滚动出发，界面只提示现在要做的动作。结算给出扣分原因，可回同一起点重试。通关标记保存在当前浏览器，和自由练习的最佳圈分开。通关后可以留在原关重试，也可以直接开下一关，不用回车库重新选车。飞驰圈完成后可一键进入四车竞速。教练示范、循线辅助、自主练习仍可在自由驾驶里选择。

- **经典弯角**覆盖全部 24 条赛道。学院共 35 关。选关时地图用金色高亮练习区段，教练示范和玩家使用相同起点与计分区。摩纳哥练隧道后制动与港口左右换向，马德里练大倾角三段右舵，伊斯坦布尔练八号弯四段持舵，铃鹿练连续四次换向。判定采用游戏中的方向、踏板、车速与有效行驶距离，建议速度仅供游戏练习。
- **赛车控制**：蒙扎 DRS 课切到手动尾翼，区外命令不会排队，灯亮才可以开翼，制动会收翼；电能课按真实电机出力检查部署与回收。键盘用 X 和 Shift，手柄用 A/B 或 ×/○，触屏用 DRS 和 BOOST。练的是经典后翼减阻和游戏内电能模型，并非 [F1 2026 年主动空气动力与比赛超车模式](https://corp.formula1.com/f1-2026-regulations-terminology-update/)。

首次进入每一关会先看教练操控；完整飞驰圈和四车竞速示范的是开局片段。示范可跳过或重看，不记成绩，交还控制时回到同一个练习起点。已经看过或跳过的关卡，再进时直接练习；结算页仍可重看。

对手车近处显示车手、头盔、座舱保护架、侧箱进气口、多层翼片、独立悬挂杆和可转向的滚动轮胎。远处简化细部，多车共享几何体和绘制批次。

练习车按固定策略行驶，会在弯前减速，也占用各自的车道；不是在线对手，也不假定有真人判断。前车间距和横向位置送入相同的尾流与脏空气模型。车身接触判本次不通过，不额外模拟两车碰撞后的回弹。练习内容是游戏控制训练；真实速度、最佳路线及手柄手感没有实车标定。关卡结构参考 [SCS Software 的 Driving Academy](https://blog.scssoft.com/2024/09/152-update-driving-academy.html) 的短场景及过程提示，场景和美术使用项目自己的内容。

### 训练判定与操作复盘

专项教程的每次尝试都记录操作时刻和位置。基础通关条件和星级分开，判定会指出制动、有效降挡、走线、油门、贴车距离等具体动作。可以先看「下一趟」建议，再进「操作复盘」。跳过示范仍可用相同车辆与设定生成参考。完整圈和竞速课程的开场片段之外只看本次输入。

自由练习按 Esc 或 Menu，选择「跑后复盘」。可切换当前圈和上一圈，从已完成的分段跳到操作位置。速度、制动压力、油门、转角与挡位按赛道距离对齐。制动起点按原始扳机记录，降挡区分按下、接合、排队与超转拒绝。自动操作、复位后的无效区段和没有示范的区域不判早晚。方法参考 [Driver61 的数据比较](https://driver61.com/uni/how-to-use-data-logging/)。

| 复盘操作 | 键盘 | 标准手柄 |
| --- | --- | --- |
| 上一条 / 下一条 | Q / E | LB / RB |
| 移动游标 | ← / → | 右摇杆 |
| 本次 / 示范输入 | X | X |
| 播放 / 暂停 | V | Y |
| 返回 | Esc | B |

只有教练正在开车示范时，右侧才显示半透明 GameSir 手柄。按 H 或十字键 ↑ 可临时切换。接管、跳过或结束示范时模型收起。自己开、循线辅助、专项教程仍会记录双摇杆、LT / RT 行程和按键，跑后在「操作复盘」中查看，可按 H 或选择「显示手柄」。键盘操作会映射到相应按钮。首页「电脑版设置 → 键盘与手柄 → 手柄模型」可选「示范与复盘」「仅复盘」或「隐藏」，设置页保留输入预览。浏览器验收使用标准映射模拟输入，实机表现取决于浏览器和连接模式。

## [赛车展厅](https://gzt7815.github.io/gzone-track/#showroom)

拖动旋转赛车，滚轮缩放。数字键 1–7 切换视角，V 换侧查看，空格控制自动旋转，L 切换灯光，R 复位，F 切换全屏。

点击右上角下载图标可以导出 GLB 文件。车身与四个车轮保留独立分组。侧面、正面、尾部和俯视采用正交投影，适合核对轮廓。主视角采用透视投影。

## 27 号赛车与历代车型

冰川银 GZone 27 依据 [SF-26 发布图](https://www.formula1.com/en/latest/article/gallery-check-out-every-angle-of-ferraris-2026-f1-car.7HdOPtJJwN5VHJ8XAWVtuS)重建，前后推杆，轴距按 3.40 米、车宽按 1.90 米标定。[FIA 2026 技术规则 C10.7.2](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=111)给出的前后轮圈安装宽分别为 315 / 401.3 毫米，轮圈参考全宽为 334 / 420.3 毫米。游戏使用 280 / 375 毫米标称胎面宽，充气后的整轮宽估算为 340 / 430 毫米。展厅、赛道、维修区共用车轮和悬挂定位尺寸。

另外七台车为 SF-25、RB19、RB9、MP4-27、BGP 001、F2004 和 MP4/4。可在车库的「技术档案」中对照公开参数与游戏标定，并查看相应的车队、规则及其他来源。各车采用独立重建的外形与 GZone Track 涂装。照片无法精确还原内部结构、机翼截面或完整空气动力数据，个别部件会因分站版本不同而有差异。

## 独立物理内核

### 降挡与入弯

降挡降低的是同一发动机转速下的车速。同一车速换入低挡，发动机转速会上升。收油时反拖通过后轮减速，接合时逐步建立扭矩。重刹会减小后轮垂直载荷，叠加方向后，后轮可能耗尽侧向抓地。建议先在直道制动，随车速逐挡降挡，开始转向时逐渐减轻制动。游戏会分别提示超转拒绝、换挡未完成、降挡后滑移和重刹入弯。可参考 [F1 对发动机制动的分析](https://www.formula1.com/en/latest/article/jolyon-palmer%27s-analysis-the-driving-techniques-hamilton-used-to-win-monaco.2Jf135qV9JGstnfU7kUfl8)。

### 标定范围

下列数值仅适用于 SF-25。以 [FIA 2025 技术规则](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf)为参照。轴距 3.58 米，基础质量 800 千克，原厂练习起步另带 24 千克燃油，后轮驱动，8 个前进挡，MGU-K 上限 120 kW、200 N·m。车速估算、齿比、动力曲线、离合器、差速器、空气动力与轮胎参数仍有简化。当前没有可用的倒挡，受困时请复位。辅助制动、ABS 和牵引力控制供练习使用。

驾驶模式通过 `DrivingSession` 接入物理内核，展厅单独运行。内核每秒计算 240 步，车身在平面上行驶。四轮独立计算载荷、滑移、侧偏和角速度，每条轮胎的转弯、加速、制动能力相互制约。垂向部分在准静态载荷转移上叠加四个轮心和车身升沉、俯仰、侧倾的运动。轮胎、悬挂、尾流和热管理系数为游戏调校值，尚未用车队遥测或实体手柄标定。

- 五种轮胎各有工作温度、排水能力和磨损速度。每轮分内肩、中部、外肩、胎体，计算压力、热衰退、起泡、锁死平斑和草砂附着。摩擦制动发热扣除后轴能量回收。换胎保留刹车温度及车身损伤。
- 路面按位置累积积水和橡胶。雨量及日照改变赛道温度，车流能排水和留下干线。区分路面磨蚀程度和垂向颠簸。路肩可引起回弹、短暂离地、底板触地和损伤。
- 直道尾流降低阻力，脏空气影响气动平衡和冷却。相对风、离地间隙、底板失速、前后翼设置、DRS 作动过程与损伤影响空气动力。
- 变速箱按年代分为六、七、八挡。混动车型按各自时代限制能量释放与回收。每圈分别记录电池至 MGU-K、MGU-K 至电池和排气回收，过线不补满电池。车重随燃油变化。发动机过热会限功率，持续极端高温会产生损坏。

参考 [EA 对 F1 25 操控的说明](https://www.ea.com/sports/news/f1-25-advancements-deep-dive)、[FIA 2025 技术规则第 5 条](https://api.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=53)及[运动规则第 22 条](https://www.fia.com/system/files/documents/fia_2025_formula_1_sporting_regulations_-_issue_4_-_2025-02-26.pdf#page=24)。模型使用可用容量 4 MJ、每圈电池到 K 最多 4 MJ、K 回电最多 2 MJ，电机功率上限 120 kW。省略 H 至 K 直接供电、完整电气网络和整车碰撞求解。

| 预设 | 弯前减速 | 防抱死 | 防甩尾 | 牵引力控制 | 换挡 |
| --- | --- | --- | --- | --- | --- |
| 入门 beginner（主页默认） | 强 | 开 | 强 | 强 | 自动 |
| 练习 training | 中 | 开 | 强 | 强 | 自动 |
| 标准 standard（内核默认） | 关 | 开 | 中 | 中 | 自动 |
| 进阶 advanced | 关 | 关 | 关 | 中 | 手动 |
| 拟真 manual | 关 | 关 | 关 | 关 | 手动 |

每项可单独修改。弯前减速另有中档，需要赛道提供前方弯道的剩余距离和半径。它只调踏板，不转方向。手柄用浏览器标准映射，左摇杆控制方向，左右扳机分别为刹车和油门，左右肩键分别降挡和升挡。浏览器自动测试用模拟手柄。以上功能通过内核接口调用，展厅内没有驾驶或难度菜单。

入门自动开翼和用电，标准只自动用电，进阶、手动均由玩家管理。可独立切换 `drs` 和 `ers`。标准手柄下方按键（A / ×）按一下开关尾翼，右侧按键（B / ○）按住超车。基础模式逐物理步采集 `SurfacePulse`，输入轮询时送入 `driver.feedback`。DualSense 模式改用 `PedalFeedback`，将握把和两侧扳机合在同一份 HID 输出报告中。两种模式都用 `driver.stopFeedback()` 停止。

### 开发接口

`src/index.js` 导出 FormulaCar、GamepadDriver、PhysicsClock、DT 和 PRESETS。`new FormulaCar({speed: 20, assists: 'standard'})` 创建一辆初速 20 m/s 的车。通过 `car.setAssists({braking: 'medium', abs: true, traction: 'off', gearbox: 'manual'})` 调整辅助。

- `car.step(input, road)` 只推进一步。`car.state` 是实时对象，记录历史时需复制。车体纵向正前、横向正左，角度为弧度，四轮顺序为左前、右前、左后、右后。
- `input` 包含 steer（左正右负，幅度上限 1）、throttle 和 brake（0 到 1）、upshift 与 downshift（按下瞬间为真）。
- `road.grip` 是标量或四轮系数。可传入 `road.corners = [{distance: 120, radius: 45}]`，单位米，进入弯道后距离保持为零，出弯后移除。没有预告时系统不会主动减速。
- `new PhysicsClock(car).advance(seconds, input, road)` 用于逐帧推进。input 可来自 `driver.poll()`，也可用按模拟步编号返回控制量的函数。road 可用读取车身状态的函数。超过 0.1 秒的单帧只补算 0.1 秒，超出时间计入 dropped。切回前台时应重置时钟缓存。

### 调校和场景

- 构造参数 `compound` 取 soft、medium、hard、inter、wet。可给出 tireTemp、brakeTemp、engineTemp（℃），pressure（psi），fuel（kg），wear、charge（0–1）。默认暖好中胎，10 kg 燃油和满电。`car.changeTires({compound:'wet'})` 仅允许停车时换胎。
- `setup` 的 rideFront、rideRear 为米，camberFront、camberRear 为负外倾角绝对值，toeFront、toeRear 为前束角，角度均用度。rollFront 为前轴侧倾刚度分配。其余为倍率，包含前后翼 frontWing、rearWing，spring、damping、brakePressure、engineBrake、diffPower、diffCoast、radiator。
- `car.impact(part, normalSpeed)` 接收外部碰撞系统给出的法向撞击速度（m/s）。part 为车轮编号 0–3 或 frontWing、rearWing、floor、engine、gearbox。可在构造时传 damage 指定部件的损坏量（0–1）。
- `input.ers` 取 off、medium、hotlap、overtake，或用 overtake 按住部署。drs 为开翼按钮。单车场景用 road.lap（首圈为 1），detection、gapSeconds、drsZone 表示检测点、车距秒数和开放区。显式 drsEligible 可提供赛会已判定的许可。yellow、safetyCar 或 drsEnabled 关闭时禁用。排位传 session 为 qualifying。
- road.leader 的 gap 与 offset 为前车纵向间距与横向偏移（米）。windX、windY 为车身坐标风速（m/s），grade、bank 为上坡和向左下倾弧度。airTemp、trackTemp 为℃，rain、water、rubber、roughness 为 0–1，abrasion 为倍率。height 为米，material 为 asphalt、kerb、grass 或 gravel。height、material、water、rubber、grip、abrasion 可单独传四轮数组。kerb 可设为 `{side:1,start:20,end:40,height:.04}`，沿当前里程 20 到 40 米的左轮将压过 4 厘米路肩。

### 多车共享赛道

以下示例每次推进 1/240 秒。RaceField 统一推进天气、比较同一时刻的车辆位置、记录检测点通过时间并计算跟车间距。它复用固定大小的车流记录。赛道的积水和橡胶按空间分区，每半秒更新一次天气，每个车轮经过时更新接触区。

```js
import { FormulaCar, TrackSurface, RaceField } from './src/index.js';
const cars = [new FormulaCar({speed:55}), new FormulaCar({speed:55})];
const surface = new TrackSurface({length:5000, trackTemp:35});
const field = new RaceField(cars, {
  surface, starts:[0,-18], zones:[{detection:250,start:350,end:980}]
});
field.step([{throttle:.9},{throttle:1}], [{offset:0},{offset:.3}], {rain:.2});
```

传入各车 road.distance 时使用沿赛道中心线累计的米数，跨圈不归零。offset 为横向米数。省略 distance 时以起点加里程估算，适合直线台架。这个接口供独立多车物理实验使用。网页人机竞赛由 `RaceSession` 驱动玩家车辆，`RaceTraffic` 负责对手、进站与计时。使用独立多车接口时不要再给同一辆车单独调用 step 或重复调用 surface.advance。


## 发布和验收

每次更新 main，GitHub Actions 将游戏和资源发布到同一个 GitHub Pages 地址。发布成功后，测试先核对页面提交号和线上模块，再检查驾驶、动力学、模拟手柄、桌面及手机视口、专项教程、排位赛、生涯模式与 GLB 模型。计时接口单独部署到 ChatGPT Sites，跨浏览器测试使用隔离榜单，测试成绩不会出现在公开排行。

### 每次更新都要做的检查

每次同步到 main 前，递增 `package.json` 和锁文件中的版本号，在提交标题中标出 `v主版本.功能版.修订版`。新增功能递增中间一位，修复或仅优化文件递增末位。主页、设置和线上验收都使用同一个版本号，部署仍按提交号精确核对。

每轮逐项复查目录职责、重复文件、首屏与驾驶的依赖、单站资源、临时对象释放和旧缓存复用。能合并的重复实现直接合并，低频功能按需加载。发布流程检查版本递增，列出首页、驾驶增量和最大单站文件的压缩体积，再用正式站检查冷启动与二次进入。首页解压后不超过 496 KiB，首次打开传输小于 350 KiB，进入驾驶累计小于 815 KiB，驾驶增量最多 4 个脚本，gzip 后合计不超过 430 KiB。超标时先定位新增依赖。

在 [车库公告](drive/community/notices.json) 的 `updates` 首位写本次版本、标题和玩家能感受到的改动。首页右上角的铃铛每个版本提醒一次，成功展示后才在该浏览器标为已读。计时活动从 [活动定义](timing/worker/duel.js) 载入。其他活动放在 `activities`，保留 `title` 和 `detail`。构想标 `idea: true`，确定后改为带时区的 ISO 时间 `start` 和 `end`，按北京时间显示。公告和独立展厅的界面均按需加载。当前版本和活动的公告模块限制为 4 KiB（gzip），构建时自动分离往期内容，首次展开「往期更新」才读取历史。

### 从哪里修改游戏

浏览器端的四个入口文件放在 [drive](drive) 顶层。页面结构和基础样式分别在 `index.html` 和 `style.css`，`entry.js` 管理选单和出发准备，`main.js` 管理从接管到退出的一局驾驶。物理与规则在 [src](src)，赛车零件在 [model](model)。

| 要改的功能 | 源文件 |
| --- | --- |
| 出发耗时明细和输入绑定 | [驾驶后统计](drive/startup/grid-breakdown.js) 和 [本局输入](drive/controls/driving-input.js) |
| 路肩、护栏和围网材质 | [赛道材质](drive/track/roadside-textures.js) |
| 音频资源打包 | [构建模块](tools/audio-assets.mjs) |
| 开场、下载、网络重试与赛道缓存 | [startup](drive/startup) |
| 主页、选车、调校、排位和生涯选单 | [garage](drive/garage) |
| 排位赛页面 | [出发与榜单](drive/index.html)、[布局](drive/garage/qualifying.css)、[成绩筛选和刷新](drive/garage/qualifying.js)、[正式站尺寸检查](tests/qualifying-layout.mjs) |
| 选站列表和赛道预览 | [首次打开才创建赛历](drive/garage/track-picker.js)，[列表布局](drive/garage/track-picker.css)，[预览加载与释放](drive/garage/track-preview.js)，[触屏与超宽屏验收](tests/circuit-picker.mjs) |
| 道路、看台、城市建筑与路面纹理 | [track](drive/track) |
| 摩纳哥街道 | [白线外侧间距](src/circuits/verge.js)、[护栏与撞击](src/circuits/barriers.js)、[沿街建筑和发卡弯](drive/track/monaco.js)、[港口与隧道](drive/track/landmarks.js)、[参考与估算范围](ROUTES-LICENSE.md#plan-geometry) |
| 镜头、座舱、赛车绘制与性能检测 | [view](drive/view) |
| 计时、进站提示、教练、幽灵车与圈后分析 | [hud](drive/hud) |
| 键盘、手柄、触控与体感转向 | [controls](drive/controls) |
| 按键音效、主页音乐、引擎声与音频设备 | [audio](drive/audio) |
| 公告、活动、手动录像、投稿与反馈 | [community](drive/community) |
| 私有审核箱、投稿接收与圈速接口 | [timing/worker](timing/worker) |
| 车型、车库、原厂与雨战调校 | [src/cars](src/cars) |
| 底盘、动力、轮胎、地面与物理时钟 | [src/physics](src/physics) |
| 赛道规则与线路、地形、建筑原始数据 | [src/circuits](src/circuits) 和 [data](src/circuits/data) |
| 驾驶会话、飞驰圈、辅助驾驶与幽灵车 | [src/driving](src/driving) |
| 单车与比赛共用的进站逻辑、对手和生涯 | [src/race](src/race) |
| 计时、分榜、活动与解锁状态 | [src/competition](src/competition) |
| 课程、示范、教练圈和复盘 | [src/academy](src/academy) |
| 输入设备、反馈和驾驶偏好 | [src/controls](src/controls) |
| 画质、帧时间、镜头和网格 | [src/graphics](src/graphics) |

[单元测试](tests/unit) 按上述职责归类。正式站浏览器验收和长距离测试放在 [tests](tests) 顶层。物理测试在当次 Actions 任务内只从正式站下载一次模块，核对页面提交号、版本和每份源码。隔离的测试进程读取这份临时快照，逐文件校验后执行。测试不跨工作流复用快照。

[构建输入](tools/art-keys.mjs) 按内容识别赛车和菜单素材。赛车包含实际用于绘制的编译代码、模型、编码器和 Chrome 版本。背景包含原图和裁切程序。只有派生的图片与幽灵车几何数据可以[复用](tools/art-cache.mjs)，读取时校验文件清单与每份数据，损坏时重新生成。每次发布都重新组装页面、程序、赛道和开场影片。

这些目录按功能组织源文件。发布时由 [打包脚本](tools/player.mjs) 根据实际依赖生成下载文件。[样式清单](tools/styles.mjs) 固定层叠顺序，`hud/` 下的样式随驾驶程序加载。车库入口意外引入赛道、仪表或三维渲染代码时，构建会报错。

### 刷圈活动与赛果

[蒙扎刷圈赛](https://gzt7815.github.io/gzone-track/?rank=1&track=monza&event=monza-20261223) 在 2026 年 12 月 27 日周日 24:00（北京时间，即 28 日 00:00）截止。所有车型同榜，换车后仍只保留这位车手最快的一圈及当圈车型。[决战巴林](https://gzt7815.github.io/gzone-track/?rank=1&track=bahrain&car=mp44&event=bahrain-20261222) 继续单独计时，限 MP4/4，12 月 22 日 12:00 至 29 日 12:00。

从通知、首页活动卡或排位赛打开活动榜，在上方切换场次。不限车型时保留当前赛车，限车型时自动选车。直接跑排位赛也可参加。有效圈的开始与提交均须在活动时段内，含起点、不含终点，以计时服务收到请求为准。每位车手只取最快整圈，同毫秒先提交者优先。计时与历史纪录分开，同一圈能计入所有符合条件的场次。

截止时活动榜成为最终排名。游戏根据服务器时间在通知中单独提示赛果，置顶 24 小时，显示前三名并可翻页查看完整榜单。无有效圈时不产生冠军。已读过开赛公告的车手也会收到新的赛果提示。通知和活动榜保留最近 20 场赛果，旧场次仍可用原参赛链接进入排位页后点活动榜查看。

在游戏通知中点「管理员发布活动」可打开[活动管理](https://apex-formula-timing.gongzhentao7815.chatgpt.site/events)，沿用投稿审核管理员的 ChatGPT 登录。可先填表预览，登录后确认发布。选择立即或指定时间开赛，按北京时间填写截止时间。已发布列表可复制参赛链接、再办一场、编辑或取消未开始的比赛。开赛后仅可改文案和延长截止时间。发布活动无需重新部署游戏，打开通知或活动榜会读取新赛程。管理页与计时共用已有服务和数据库，管理权限仅在服务端按已有审核账号核验。

### 录像、意见与审核

在驾驶时按 B，或在暂停菜单里选「开始录制」。再次按 B 或点红色计时器，会暂停并打开本机预览。按 Esc 暂停也会截停录像。游戏直接读取赛车画布和已开启的游戏声音，不录桌面、麦克风或网页叠加仪表。录制上限为 150 秒，也会在接近文件限制时提前结束。切回车库仍可查看同一页的片段，刷新前请保存到本机。

车库下方「录像与反馈」与暂停菜单共用投稿面板。支持本机录制、已有 MP4 或 WebM（最大 24 MiB）、HTTPS 分享地址和分类意见。确认发送前不会上传。录像必须署名，意见可以匿名。玩家可在回执页撤回本次提交。失败时保留预览和原内容，重试使用相同凭据。

[审核箱](https://apex-formula-timing.gongzhentao7815.chatgpt.site/inbox) 只接受托管平台确认的管理账号。使用平台保密配置 `REVIEWER_EMAIL` 指定该账号，不写入仓库。车手投稿与排位表分开，未审核内容没有公开读取接口，标为已看不会公开发布。投稿 30 天后不再展示，由下一次提交或查阅分批清理。每小时限制提交次数，暂存上限为 768 MiB 和 4000 份。

排位赛的「车手精选」随赛道切换，点开面板才取列表，选中署名才加载视频。投稿默认私密。仅新的视频文件可单独授权公开，游戏内录制自动带入实际赛道，其他上传由车手选择。审核箱「可选入」内确认内容与赛道相符后，展开「选入车手精选」，点击「审核通过并展示」。公开范围为原视频、赛道和署名，说明和附加信息只在后台显示。外部链接、意见与旧投稿始终私密。入选与排位成绩、活动资格无关。

「已展示」里可以下架。每次发布均生成新的播放地址，每次读取和拖动进度条都检查授权、审核和有效期。投稿者可以在回执页保存私密撤回码，以后在「录像与反馈」里凭码撤回，会同时移除投稿与文件。回执编号不能代替撤回码。下架或撤回无法收回已经下载的副本。

服务端沿用既有计时服务。更新服务时保留其私有签出中的 `private/` 接口，公开仓库仅含登录接入及隔离存储。使用现有服务签出打包，不将私有文件同步到公开仓库。数据库和文件存储分别使用 `DB` 和 `BUCKET`，按顺序追加迁移。同步主分支后，使用 [打包入口](timing/scripts/pack.mjs) 将同一套服务端源码打包到已有服务，发布工具包含数据库迁移。正式站的 `community` 检查实际视频帧、音轨释放、投稿、重试、回执、撤回和未登录访问，不读取管理账号的内容。

审核页使用 `Referrer-Policy: same-origin`，让浏览器原生表单向本站提交时带上正确的 `Origin`。外链保留 `noreferrer`。审核请求必须来自本站并通过管理员身份核对。线上检查从未登录的审核页提交无效编号和无效动作，确认 Chrome 表单能到达登录检查，来源为 `null` 或其他站点的请求仍被拦截。

### 首屏、出发和行驶分别加载什么

| 时机 | 入口与资源 | 释放或复用 |
| --- | --- | --- |
| 车库首页 | `tools/menu-art.mjs` 生成封面和缩略图，`tools/pages.mjs` 组装页面，`drive/entry.js` 处理选择 | 封面预载与实际显示共用同一套尺寸和缓存地址。浏览器按屏幕、裁切范围和像素密度选图。停留首页不下载驾驶引擎，不启动路面贴图线程 |
| 调校与车库工具 | `drive/garage/setup-store.js` 读取本机设定，调校控件随首页到达，进入调校台才创建界面并下载示意图，`tools/extras.mjs` 单独封装公告、活动榜、精选播放器、录制器和投稿表单 | 调校无需等待三维模型或示意图。关掉预览即释放播放地址，停录即拆除音频分支并释放捕获轨道 |
| 跑后复盘 | `drive/hud/review.js`、图表模板和操作分析独立加载 | 普通驾驶在暂停后点复盘才加载，学院提前请求，首次查看时才创建图表画布 |
| 选择赛事 | `drive/startup/driver-load.js` 导入驾驶模块和仪表样式，`drive/startup/survey-store.js` 按站下载资料 | 切换选择会取消旧场景的准备，已下载的赛道数据在本页内复用 |
| 构建赛道 | `drive/track/course-loading.js` 管理场景和图形上下文，`drive/track/course-batch.js` 组织网格 | 车道与碰撞位置保留原精度，顶点颜色和光照坐标用 16 位表示。符合条件时可短暂保留一站 |
| 单车出发与进站 | `src/race/circuit-session.js` 共用 `src/race/paddock.js` 的进站流程 | 仅比赛和多车性能检测加载对手决策、配速与冲线排序。排位重开无需构建车阵 |
| 排位天气 | `drive/startup/qualifying.js` 抽签与通知，`drive/view/weather.js` 调整光照 | 仅抽中湿地才下载反光与降水程序，特效下载失败仍保留本场路况、轮胎和计时分组 |
| 对手赛车 | `model/grid-geometry.js` 生成不同精度的网格，`model/opponents.js` 筛选车辆，`model/grid-instances.js` 提交姿态 | 同一部件的漆面和贴花共用姿态，只更新实际出镜的槽位。轮胎配方、车号或尾灯状态变化时再更新对应数据 |
| 幽灵车 | `tools/car-art.mjs` 对已量化的顶点和三角形索引做差分压缩，`src/graphics/ghost-mesh.js` 还原 | 生成时逐字节核对八款车的几何数据。浏览器仅在有参照圈时加载所选车型，缺少解压功能或文件损坏时用同一套零件生成 |
| 仪表与声音 | `drive/hud/hud.html` 和引擎声程序随驾驶包交付 | 出发时创建仪表，主音频线程和兼容模式共用一份音源代码。只有浏览器无法运行内嵌音频程序时才请求外部脚本 |
| 驾驶 | `drive/hud/driving-hud.js` 更新仪表，`drive/view/wheel-display.js` 绘制现代方向盘屏幕，`src/graphics/graphics.js` 定义分辨率与细节，`drive/view/render.js` 绘制 | 退出驾驶即释放图形上下文。只有进入性能检测才导入 `drive/view/graphics-check.js` |

`drive/startup/preload.js` 根据用户选择提前请求文件，`drive/startup/boot.js` 启动菜单或展厅。两段脚本在发布时写入首页，共用 `game-code` 模块清单。支持导入映射的浏览器直接使用页内菜单与共享模块。旧浏览器只需单独下载共享模块，禁用脚本 Blob 时回退到完整的外部入口。

页面内的 `game-assets` 清单提供当前版本的赛道、车图、幽灵车和后台线程地址。驾驶程序和车辆程序只引用共享代码，单独修改菜单不会迫使它们重新下载。教练圈采用本场的赛车线数据，缺失或不匹配时重新计算。

启动测试在 1440 × 900 的浏览器里从打开正式站计时。记录车库可以操作、点击出发、首帧渲染完成和仪表出现的时刻，再按 W 确认赛车能加速。10 Mbit/s、80 毫秒延迟下首次打开取三次中位数，另测 2 Mbit/s、320 毫秒延迟、重复打开、图片迟迟未返回、驾驶程序或赛道数据请求挂起的情况。Actions 使用软件渲染，结果随运行环境变化。

提交说明带 `[stint]` 时，Actions 在正式站跑完 10 分钟斯帕 12 车座舱检测，核对过线、画布数量、WebGL 上下文、五段报告和慢帧总数。日志中的 JS 堆与缓冲区读数仅作排查参考，不含完整显存。云端使用软件渲染，不用于预测个人电脑的帧率。其他提交仍检查长测起跑、加速和退出。

正式发布的提交说明带 `[onboard]` 或手动运行 Pages 工作流时，另做 24 条赛道实跑。Actions 在座舱视角用 W 油门与入门循线从静止跑到 LAP 02，核对分段、计时栏、过线提示和页面错误，同时从实际上传的场景网格抽查路肩是否被覆盖、行车空间有无遮挡。逐站截图与数据由 Actions 临时保留。

赛季检查逐站载入 24 条赛历赛道，从实际渲染网格检查维修区是否被地形或建筑物遮挡。竞赛检查还覆盖三圈进站、红牛环 71 圈两停和斯帕 11 圈中游发车一停。测试驾驶员提供方向、油门和刹车，圈数、油耗、磨耗与碰撞由游戏计算。测试失败时已发布的页面继续在线，修复后重新发布并全量复测。

Chrome 基准从正式站载入物理模块，预热并回收垃圾后，比较空车队和保留 256 辆车时的 JS 堆。计时单独测 20 辆车、每帧四次世界更新和 1200 帧。日志记录平均时间、p50、p95 及回收后的堆变化。该基准不含三维渲染、AI、完整浏览器进程内存和等待显示器刷新。

仓库仅维护当前源文件。构建产物、依赖目录和测试截图不另存为版本。项目约定见 [AGENTS.md](AGENTS.md)。
