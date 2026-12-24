import {
  DynamicObject,
  ObjectMaterialAlignmentEnum,
  ObjectMaterialTextSizeEnum,
  Player,
  TextDraw,
  Vehicle,
  VehicleModelInfoEnum,
} from "@infernus/core";

/** 速度表刻度颜色（移植自原 RST 项目） */
const REACHED_FAST = 0xffcc00c8; // 已到达（黄）
const REACHED_HIGH = 0xf20d0dc8; // 已到达红区（红）
const UNREACHED = 0xc0c0c0c8; // 未到达（灰）
const UNREACHED_HIGH = 0x9d4d4dff; // 未到达红区（半透明红）

/**
 * 创建 2d 速度表：22 个 TextDraw 仪表盘
 * td[0] = "KM/H" 标签, td[1] = 速度数字, td[2..21] = 20 格刻度
 * 整体 y 比原版上移 20px：给底部调试信息栏（y=440 起）让位，避免刻度被叠
 */
export function createSpeed2d(player: Player): TextDraw[] {
  const tds: TextDraw[] = [];

  tds.push(
    new TextDraw({ player, x: 517.0, y: 402.5, text: "KM/H" })
      .create()
      .setBackgroundColors(255)
      .setFont(1)
      .setLetterSize(0.2, 0.8)
      .setColor(0xfefbacff)
      .setOutline(1)
      .setProportional(true)
      .setShadow(1)
      .setSelectable(false),
  );

  tds.push(
    new TextDraw({ player, x: 516.0, y: 391.5, text: "-1" })
      .create()
      .setAlignment(3)
      .setBackgroundColors(255)
      .setFont(2)
      .setLetterSize(0.6, 2.4)
      .setColor(0xfffee6ff)
      .setOutline(1)
      .setProportional(true)
      .setShadow(1)
      .setSelectable(false),
  );

  // 20 格刻度（index 2..21）
  for (let i = 0; i < 20; i++) {
    tds.push(
      new TextDraw({ player, x: i * 4 + 455.0, y: 410.5, text: "/" })
        .create()
        .setBackgroundColors(255)
        .setFont(1)
        .setLetterSize(0.41, 1.3)
        .setColor(UNREACHED)
        .setOutline(0)
        .setProportional(true)
        .setShadow(1)
        .setSelectable(false),
    );
  }

  tds.forEach((t) => t.show(player));
  return tds;
}

/**
 * 刷新 2d 速度表文本与刻度颜色。
 * 刻度逻辑（每格 = 10km/h）：
 * - 前 17 格（0-170，j=0..16 阈值 10..170）：越过变黄 REACHED_FAST，未达灰色
 * - 后 3 格（180/190/200，j=17..19 阈值 180/190/200）：越过变红 REACHED_HIGH，
 *   未达半透明（红区从 180 起，170 是黄区末尾）
 * setColor 后必须重新 show 刻度：部分客户端/组件下 setColor 只改存储不重绘，
 * 颜色变化要 re-show 才生效——此前"GUI 去重"删掉了每 tick 的无条件 show，
 * 导致刻度颜色永远停在创建时的灰（数字 setString 不受影响）。本函数仅在
 * 分档变化/1s 兜底时执行，频率低，show 20 个刻度的开销可忽略。
 */
export function updateSpeed2d(player: Player, tds: TextDraw[], speed: number): void {
  const kmh = Math.floor(speed);
  // 数字与刻度在同一个函数里：若数字已失效（TD 被销毁/断线自动清理），setString
  // 抛异常会中断后面的 setColor 循环——刻度停在旧色。先校验整体有效性再刷
  if (!tds[0].isValid()) return;
  try {
    tds[1].setString(String(kmh).padStart(3, "0"));
  } catch {
    return; // 数字失效：本轮放弃（下一轮 speedoAt 1s 兜底重试）
  }
  for (let j = 0; j < 20; j++) {
    const passed = kmh >= (j + 1) * 10;
    tds[j + 2].setColor(
      j <= 16 ? (passed ? REACHED_FAST : UNREACHED) : passed ? REACHED_HIGH : UNREACHED_HIGH,
    );
    tds[j + 2].show(player); // setColor 后 re-show：颜色立即生效
  }
}

export function destroySpeed2d(tds: TextDraw[]): void {
  tds.forEach((t) => {
    if (t.isValid()) t.destroy();
  });
}

/**
 * 创建 3d 速度表：DynamicObject 贴图板，attach 到玩家所在车辆。
 * 仅在玩家处于车内时创建（参考原 RST 项目 modelId 19482 + setMaterialText）。
 */
export function createSpeed3d(player: Player, vehicle: Vehicle): DynamicObject | null {
  const obj = new DynamicObject({
    modelId: 19482,
    x: 0,
    y: 0,
    z: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    playerId: player.id,
    drawDistance: 200,
  }).create();

  let { x: vmSizeX } = Vehicle.getModelInfo(vehicle.getModel(), VehicleModelInfoEnum.SIZE);
  if (vmSizeX < 1.5) vmSizeX = 1.5;
  obj.attachToVehicle(vehicle, vmSizeX - 1.75, -1.0, -0.6, 0.0, 0.0, -110.0);
  return obj;
}

/** 刷新 3d 速度表贴图文字（原版格式：三位补零 + KMH） */
export function updateSpeed3d(player: Player, obj: DynamicObject, speed: number): void {
  obj.setMaterialText(
    player.outputCharset,
    0,
    `${String(Math.floor(speed)).padStart(3, "0")} KMH`,
    ObjectMaterialTextSizeEnum._512x256,
    "Arial",
    52,
    0,
    0xffffffff,
    0,
    ObjectMaterialAlignmentEnum.RIGHT,
  );
}

export function destroySpeed3d(obj: DynamicObject | null): void {
  if (obj && obj.isValid()) {
    obj.destroy();
  }
}
